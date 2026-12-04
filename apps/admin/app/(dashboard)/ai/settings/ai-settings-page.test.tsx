/**
 * @vitest-environment jsdom
 *
 * AI Settings: shows both providers without any key, saves the primary
 * provider / fallback / per-task overrides with one PUT, runs Test connection,
 * and refreshes the cached selection after a save.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const aiProviderApi = { get: vi.fn(), save: vi.fn(), test: vi.fn(), effective: vi.fn() };
vi.mock('@/lib/api/ai-provider', async (orig) => ({ ...(await orig<typeof import('@/lib/api/ai-provider')>()), aiProviderApi }));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('sonner', () => ({ toast }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

const { default: AiSettingsPage } = await import('./page');

const TASKS = ['seo', 'alt_text', 'content_pack', 'product_complete', 'longform'] as const;

function view(over: { primary?: 'claude' | 'openai'; claudeUsable?: boolean; fallback?: boolean } = {}) {
  const primary = over.primary ?? 'claude';
  const claudeUsable = over.claudeUsable ?? true;
  return {
    selection: { primary, overrides: Object.fromEntries(TASKS.map((t) => [t, 'default'])), fallbackEnabled: over.fallback ?? true },
    providers: {
      claude: {
        keySet: true,
        configured: true,
        usable: claudeUsable,
        claudeEnabledFlag: true,
        models: { content: 'claude-opus-5-5' },
        lastError: claudeUsable ? null : { kind: 'billing', message: 'credit balance is too low' },
        breaker: claudeUsable ? null : { kind: 'billing', openUntil: '2026-12-04T12:00:00Z', message: 'credit' },
        reason: claudeUsable ? null : 'Claude credit exhausted — switch to OpenAI in AI Settings, or add credit and use Test connection.',
      },
      openai: { keySet: true, configured: true, usable: true, models: { seo: 'gpt-6.2-sol (low)' }, visionDetail: 'high', configProblems: [], lastError: null, breaker: null, reason: null },
    },
    effective: Object.fromEntries(TASKS.map((t) => [t, { selected: primary, provider: claudeUsable || primary === 'openai' ? primary : 'openai', ...(claudeUsable || primary === 'openai' ? {} : { fellBackFrom: 'claude' }) }])),
  };
}

let root: Root | undefined;
let qc: QueryClient;

const flush = async () => {
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
};
const button = (text: string | RegExp) =>
  [...document.querySelectorAll('button')].find((b) => (typeof text === 'string' ? b.textContent?.trim().startsWith(text) : text.test(b.textContent ?? ''))) as HTMLButtonElement | undefined;
const click = async (el: Element | undefined | null) => {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
  await flush();
};

async function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => {
    root!.render(
      <QueryClientProvider client={qc}>
        <AiSettingsPage />
      </QueryClientProvider>,
    );
  });
  await flush();
}

beforeEach(() => {
  vi.clearAllMocks();
  aiProviderApi.get.mockResolvedValue({ data: view() });
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = '';
});

describe('AI Settings page', () => {
  it('shows both providers, the primary choice and no API key', async () => {
    await mount();
    const text = document.body.textContent ?? '';
    expect(text).toContain('AI Settings');
    expect(text).toContain('Set on the server (ANTHROPIC_API_KEY)');
    expect(text).toContain('Set on the server (OPENAI_API_KEY)');
    expect(text).not.toMatch(/sk-[a-z0-9]/i);
    expect(document.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toContain('Claude');
    expect(button('Save')?.disabled).toBe(true);
  });

  it('saves the primary provider and fallback in one request and refreshes the cached selection', async () => {
    await mount();
    aiProviderApi.save.mockResolvedValue({ data: view({ primary: 'openai', fallback: false }) });
    const invalidate = vi.spyOn(qc, 'invalidateQueries');
    await click([...document.querySelectorAll('[role="radio"]')].find((r) => r.textContent?.includes('OpenAI')));
    await click(document.querySelector('[role="switch"]'));
    expect(button('Save')?.disabled).toBe(false);
    await click(button('Save'));
    expect(aiProviderApi.save).toHaveBeenCalledWith(expect.objectContaining({ primary: 'openai', fallbackEnabled: false }));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['ai', 'provider-selection'] });
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('OpenAI'));
  });

  it('saves a per-task override from Advanced', async () => {
    await mount();
    aiProviderApi.save.mockResolvedValue({ data: view() });
    await click(button('Show'));
    const select = document.querySelector('select[aria-label="Provider for Image alt text"]') as HTMLSelectElement;
    await act(async () => {
      select.value = 'openai';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();
    await click(button('Save'));
    expect(aiProviderApi.save.mock.calls[0]![0].overrides).toMatchObject({ alt_text: 'openai', seo: 'default' });
  });

  it('explains an exhausted provider and shows the fallback in use', async () => {
    aiProviderApi.get.mockResolvedValue({ data: view({ claudeUsable: false }) });
    await mount();
    const text = document.body.textContent ?? '';
    expect(text).toContain('Out of credit');
    expect(text).toMatch(/Claude credit exhausted — switch to OpenAI/);
    await click(button('Show'));
    expect(document.body.textContent).toMatch(/Claude unavailable — fallback/);
  });

  it('runs Test connection and reports the result', async () => {
    await mount();
    aiProviderApi.test.mockResolvedValue({ data: { ok: false, provider: 'openai', model: 'gpt-6.1-terra', latencyMs: 120, errorKind: 'billing', message: 'OpenAI credit exhausted' } });
    const testButtons = [...document.querySelectorAll('button')].filter((b) => b.textContent?.includes('Test connection'));
    await click(testButtons[1]);
    expect(aiProviderApi.test).toHaveBeenCalledWith('openai');
    expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('OpenAI credit exhausted'));
    expect(document.body.textContent).toContain('Failed: OpenAI credit exhausted');
  });
});
