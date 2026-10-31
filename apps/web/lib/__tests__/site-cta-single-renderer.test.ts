import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// The CMS site-chrome call to action ("Ready for your next adventure?") is
// shown by the footer on every page. ContentPageShell rendered a second copy
// above it, so all 25 help, company and policy pages showed the block twice,
// back to back. Exactly one component may render it.

const ROOT = join(__dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' || name.startsWith('.') ? [] : sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('site-wide call to action', () => {
  const files = ['app', 'components', 'lib'].flatMap((d) => sourceFiles(join(ROOT, d)));

  it('is rendered by FooterCta only', () => {
    const renderers = files
      .filter((f) => /\bctaTitle\b/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(ROOT, f).split(sep).join('/'));
    expect(renderers).toEqual(['components/layout/footer/FooterCta.tsx']);
  });

  it('is not added by the content page shell', () => {
    const shell = readFileSync(join(ROOT, 'components/content/page-kit/ContentPageShell.tsx'), 'utf8');
    // Imports and JSX only: the shell's comment explains why the band is absent.
    expect(shell).not.toMatch(/<ContentPageCta\b|<FooterCta\b|useSiteChrome\(|from '\.\/ContentPageCta'/);
  });

  it('appears once in the footer', () => {
    const footer = readFileSync(join(ROOT, 'components/layout/Footer.tsx'), 'utf8');
    expect(footer.match(/<FooterCta\b/g)).toHaveLength(1);
  });
});
