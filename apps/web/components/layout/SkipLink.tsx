/**
 * "Skip to main content" for keyboard and switch users (WCAG 2.4.1).
 *
 * Hidden until it is reached with the keyboard. It reacts to `:focus-visible`,
 * not `:focus`: the earlier version also appeared whenever the browser moved
 * focus onto it after a tap or click, which is how shoppers came to see it on
 * screen.
 */
export function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus-visible:not-sr-only focus-visible:fixed focus-visible:left-4 focus-visible:top-4 focus-visible:z-tooltip focus-visible:rounded-button focus-visible:bg-primary focus-visible:px-4 focus-visible:py-2 focus-visible:text-sm focus-visible:font-semibold focus-visible:text-primary-foreground focus-visible:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      Skip to main content
    </a>
  );
}
