'use client';

import { useState, useCallback } from 'react';
import { Check, Copy, Info, Monitor, Smartphone, Sparkles } from 'lucide-react';
import { Button } from '@repo/ui/button';
import {
  getSectionSpec,
  generateAiPrompt,
  formatSpec,
  type DimensionSpec,
  type SectionImageSpec,
} from '@/lib/section-image-specs';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function useCopyButton(delayMs = 1500) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(async (text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), delayMs);
    }
  }, [delayMs]);
  return { copied, copy };
}

// ---------------------------------------------------------------------------
// SVG safe-area diagram
// Renders a simplified aspect-ratio box showing subject / text-safe zones.
// ---------------------------------------------------------------------------

interface DiagramProps {
  spec: DimensionSpec;
  /** Show text overlay zones (left panel / bottom bar) */
  showTextOverlay?: boolean;
  /** Portrait layout (editorial banner) */
  portrait?: boolean;
}

function SafeAreaDiagram({ spec, showTextOverlay, portrait }: DiagramProps) {
  // Normalise the aspect ratio so the SVG stays a reasonable height
  const [aw, ah] = spec.aspectRatio.split('/').map(Number);
  const svgW = 320;
  const svgH = Math.round((svgW * (ah || 1)) / (aw || 1));
  const clampedH = Math.min(svgH, 220); // cap height for very tall portraits

  // Zone percentages
  const textPanelW = showTextOverlay && !portrait ? svgW * 0.35 : 0;
  const bottomBarH = showTextOverlay ? clampedH * 0.25 : 0;

  return (
    <svg
      viewBox={`0 0 ${svgW} ${clampedH}`}
      className="w-full rounded-md border bg-muted/20"
      role="img"
      aria-label={`Safe-area diagram for ${spec.aspectLabel} image`}
    >
      {/* Background */}
      <rect x="0" y="0" width={svgW} height={clampedH} fill="#f8f9fa" rx="4" />

      {/* Image area (full) */}
      <rect x="0" y="0" width={svgW} height={clampedH} fill="#e2e8f0" rx="4" />

      {/* Subject safe-area (green) */}
      {portrait ? (
        // Portrait: subject occupies top 65 %, bottom 35 % for text
        <rect
          x={svgW * 0.1}
          y={clampedH * 0.05}
          width={svgW * 0.8}
          height={clampedH * 0.6}
          fill="#bbf7d0"
          fillOpacity="0.8"
          rx="3"
        />
      ) : (
        // Landscape: subject centred, avoiding text panel on left
        <rect
          x={textPanelW + svgW * 0.05}
          y={clampedH * 0.1}
          width={svgW - textPanelW - svgW * 0.1}
          height={clampedH * 0.7}
          fill="#bbf7d0"
          fillOpacity="0.8"
          rx="3"
        />
      )}

      {/* Text overlay panel (amber) */}
      {showTextOverlay && !portrait && textPanelW > 0 && (
        <rect x="0" y="0" width={textPanelW} height={clampedH} fill="#fef9c3" fillOpacity="0.85" rx="4" />
      )}

      {/* Bottom text bar (amber) */}
      {bottomBarH > 0 && (
        <rect
          x="0"
          y={clampedH - bottomBarH}
          width={svgW}
          height={bottomBarH}
          fill="#fef9c3"
          fillOpacity="0.85"
        />
      )}

      {/* Edge safe margin indicator */}
      <rect
        x="4"
        y="4"
        width={svgW - 8}
        height={clampedH - 8}
        fill="none"
        stroke="#94a3b8"
        strokeWidth="1"
        strokeDasharray="4 3"
        rx="3"
      />

      {/* Labels */}
      {portrait ? (
        <>
          <text x={svgW / 2} y={clampedH * 0.35} textAnchor="middle" fontSize="10" fill="#15803d" fontWeight="600">
            Subject
          </text>
          <text x={svgW / 2} y={clampedH * 0.46} textAnchor="middle" fontSize="9" fill="#166534">
            safe area
          </text>
          <text x={svgW / 2} y={clampedH * 0.83} textAnchor="middle" fontSize="9" fill="#92400e">
            Text overlay zone
          </text>
        </>
      ) : (
        <>
          {showTextOverlay && textPanelW > 0 && (
            <>
              <text x={textPanelW / 2} y={clampedH / 2 - 6} textAnchor="middle" fontSize="9" fill="#92400e" fontWeight="600">
                Text /
              </text>
              <text x={textPanelW / 2} y={clampedH / 2 + 6} textAnchor="middle" fontSize="9" fill="#92400e" fontWeight="600">
                CTA zone
              </text>
            </>
          )}
          <text
            x={textPanelW + (svgW - textPanelW) / 2}
            y={clampedH * 0.44}
            textAnchor="middle"
            fontSize="10"
            fill="#15803d"
            fontWeight="600"
          >
            Subject safe area
          </text>
        </>
      )}

      {/* Aspect label */}
      <text x={svgW - 6} y={clampedH - 6} textAnchor="end" fontSize="8" fill="#64748b">
        {spec.aspectLabel}
      </text>

      {/* Dimension label */}
      <text x="6" y="14" textAnchor="start" fontSize="8" fill="#64748b">
        {spec.width} × {spec.height} px
      </text>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Spec panel (dimensions + copy button)
// ---------------------------------------------------------------------------

function SpecPanel({ spec, label }: { spec: DimensionSpec; label: string }) {
  const specText = formatSpec(spec);
  const { copied, copy } = useCopyButton();

  return (
    <div className="space-y-3">
      <SafeAreaDiagram
        spec={spec}
        showTextOverlay
        portrait={Number(spec.aspectRatio.split('/')[1]) > Number(spec.aspectRatio.split('/')[0])}
      />

      <div className="rounded-lg border bg-muted/40 p-3 text-sm">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label} Spec
          </span>
          <button
            type="button"
            onClick={() => void copy(specText)}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Copy spec to clipboard"
          >
            {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied!' : 'Copy'}
          </button>
        </div>
        <p className="font-mono text-xs leading-relaxed text-foreground">{specText}</p>
      </div>

      <ul className="space-y-1 text-xs text-muted-foreground">
        <li>• <strong>Recommended:</strong> {spec.width} × {spec.height} px at {spec.aspectLabel}</li>
        <li>• <strong>Minimum:</strong> {spec.minWidth} × {spec.minHeight} px</li>
        <li>• <strong>Max file size:</strong> {spec.maxFileSizeMB} MB per image</li>
        <li>• <strong>Formats:</strong> {spec.formats.join(', ')}</li>
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AI prompt panel
// ---------------------------------------------------------------------------

function AiPromptPanel({
  prompt,
  sectionType,
}: {
  prompt: string;
  sectionType: string;
}) {
  const { copied, copy } = useCopyButton();

  return (
    <div className="space-y-2 rounded-lg border bg-gradient-to-br from-violet-50 to-indigo-50 p-3">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-violet-700">
        <Sparkles className="h-3.5 w-3.5" />
        AI Image Prompt
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Paste this into any AI image generator (Midjourney, DALL·E, Firefly, etc.). Edit the bracketed parts to match your campaign.
      </p>
      <div className="rounded-md bg-white/70 p-2.5 text-xs leading-relaxed text-foreground">
        {prompt}
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7 gap-1.5 text-xs"
        onClick={() => void copy(prompt)}
      >
        {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3" />}
        {copied ? 'Copied!' : 'Copy Prompt'}
      </Button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main ImageGuide component
// ---------------------------------------------------------------------------

export interface ImageGuideProps {
  /** Current section type (SECTION_TYPES value) */
  sectionType: string;
  /** Section name (from the name field) — used for AI prompt generation */
  sectionName?: string;
  /** Section display title — used for AI prompt generation */
  sectionTitle?: string;
  /** If true, renders in a compact style (for use inside item forms) */
  compact?: boolean;
}

export function ImageGuide({ sectionType, sectionName, sectionTitle, compact }: ImageGuideProps) {
  const [tab, setTab] = useState<'desktop' | 'mobile'>('desktop');
  const spec = getSectionSpec(sectionType);

  if (!spec) return null;

  const aiPrompt = generateAiPrompt(sectionType, sectionName ?? '', sectionTitle);

  // ── NOT REQUIRED ──────────────────────────────────────────────────────────
  if (spec.imageRequired === 'not_required') {
    return (
      <div className="flex items-start gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="space-y-0.5">
          <p className="font-medium text-foreground">No image needed for {spec.label}</p>
          <p className="text-xs text-muted-foreground">{spec.contentGuidance}</p>
        </div>
      </div>
    );
  }

  // ── REQUIRED / OPTIONAL ───────────────────────────────────────────────────
  const currentSpec = tab === 'mobile' && spec.mobile ? spec.mobile : spec.desktop;

  return (
    <div className={`rounded-xl border bg-card ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-base">{spec.icon}</span>
          <span className="text-sm font-semibold">{spec.label} — Image Guide</span>
        </div>
        <span
          className={`rounded border px-2 py-0.5 text-[11px] font-medium ${
            spec.imageRequired === 'required'
              ? 'border-orange-200 bg-orange-50 text-orange-700'
              : 'border-blue-200 bg-blue-50 text-blue-700'
          }`}
        >
          {spec.imageRequired === 'required' ? '🖼 Required' : '🖼 Optional'}
        </span>
      </div>

      {/* Content guidance */}
      {!compact && (
        <p className="text-xs leading-relaxed text-muted-foreground">{spec.contentGuidance}</p>
      )}

      {/* Desktop / Mobile tabs */}
      {spec.mobile && (
        <div className="flex gap-1 rounded-lg border bg-muted/30 p-1">
          <button
            type="button"
            onClick={() => setTab('desktop')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'desktop'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => setTab('mobile')}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === 'mobile'
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Mobile
          </button>
        </div>
      )}

      {/* Spec panel */}
      {currentSpec && (
        <SpecPanel spec={currentSpec} label={tab === 'mobile' ? 'Mobile' : 'Desktop'} />
      )}

      {/* Safe area note */}
      {!compact && spec.safeAreaNote && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-2.5 text-xs leading-relaxed text-amber-800">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span>{spec.safeAreaNote}</span>
        </div>
      )}

      {/* AI prompt */}
      {aiPrompt && (
        <AiPromptPanel prompt={aiPrompt} sectionType={sectionType} />
      )}
    </div>
  );
}
