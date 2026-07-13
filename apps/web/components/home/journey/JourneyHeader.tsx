interface JourneyHeaderProps {
  titleId?: string;
}

export function JourneyHeader({ titleId = 'choose-your-journey-heading' }: JourneyHeaderProps) {
  return (
    <header className="mx-auto flex w-full max-w-3xl flex-col items-center text-center">
      <h2
        id={titleId}
        className="font-display text-[clamp(1.875rem,4.5vw,2.75rem)] font-bold leading-[1.15] tracking-[-0.02em] text-surface-ink"
      >
        Choose Your Journey
      </h2>
      <p className="mt-4 max-w-[42rem] text-pretty text-body-lg leading-relaxed text-surface-ink-muted sm:mt-5">
        Every platform leads to a different world of play.
        <br />
        Find the adventure that&apos;s waiting for you.
      </p>
    </header>
  );
}
