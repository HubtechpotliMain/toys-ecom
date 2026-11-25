'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Hook for "clamp this text, offer a toggle only if it was actually cut".
 * Measured after mount, so the server HTML (always clamped by CSS, never a
 * toggle) and the first client render agree.
 */
function useClamp<T extends HTMLElement>(text: string) {
  const ref = useRef<T>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    measure();
    // The title clamps only below md, so a rotation or resize can change the
    // answer.
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [text]);

  return { ref, expanded, setExpanded, clamped };
}

/**
 * The product name — always the full, SEO-generated name in the H1.
 *
 * Product names are long keyword titles ("House Building Blocks for Kids –
 * Construction & Building Toy Set"; the longest is 118 characters). On a phone
 * they used to render at 21px bold and wrap to four heavy lines, pushing the
 * price off the first screen. Now: 18px semibold at a 1.35 line height, capped
 * at three lines below md. The cap is CSS only — every word stays in the DOM for
 * crawlers and screen readers — and a "Show full name" control appears only
 * when the cap actually cut something (about one product in ten).
 */
export function ProductTitle({ name }: { name: string }) {
  const { ref, expanded, setExpanded, clamped } = useClamp<HTMLHeadingElement>(name);

  return (
    <div>
      <h1
        ref={ref}
        className={cn(
          'text-lg font-semibold leading-[1.35] text-surface-ink md:text-heading-lg',
          !expanded && 'line-clamp-3 md:line-clamp-none',
        )}
      >
        <TitleText name={name} />
      </h1>
      {(clamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="-my-2 min-h-11 text-sm font-semibold text-trust-600 md:hidden"
        >
          {expanded ? 'Show less' : 'Show full name'}
        </button>
      )}
    </div>
  );
}

/**
 * 139 product names use " | " as a separator ("Classroom Corner Playset for
 * Girls | Teacher Doll & School Desk"). In the semibold title face the bar is
 * a cap-height stroke, indistinguishable from a capital I — it read as "Girls
 * I Teacher". The character is kept (the H1 text and what crawlers read are
 * unchanged); it is only drawn light and thin so it reads as a divider.
 */
function TitleText({ name }: { name: string }) {
  const parts = name.split(' | ');
  if (parts.length === 1) return <>{name}</>;
  // Parts stay plain text nodes; only the tiny separator is an element. When
  // each part was its own <span>, the web-font swap re-wrapped the second part
  // and Lighthouse counted that whole box as a layout shift (CLS 0.02).
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? <span className="font-light text-surface-ink/40"> | </span> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Short description, capped at three lines above the fold.
 *
 * On a phone an untruncated blurb pushed the trust signals and offers off the
 * first screen for no gain — the full text is one tap away and repeated in the
 * Overview section. The toggle only renders when the text is actually clamped,
 * so a one-line description carries no dangling "Read more".
 */
export function ShortDescription({ text }: { text: string }) {
  const { ref, expanded, setExpanded, clamped } = useClamp<HTMLParagraphElement>(text);

  return (
    <div className="space-y-1">
      <p
        ref={ref}
        className={cn('text-sm leading-relaxed text-surface-ink-muted', !expanded && 'line-clamp-3')}
      >
        {text}
      </p>
      {(clamped || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="-my-2 min-h-11 text-sm font-semibold text-surface-ink underline underline-offset-2"
        >
          {expanded ? 'Read less' : 'Read more'}
        </button>
      )}
    </div>
  );
}
