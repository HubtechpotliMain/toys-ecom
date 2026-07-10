interface SearchSectionProps {
  title: string;
  children: React.ReactNode;
}

export function SearchSection({ title, children }: SearchSectionProps) {
  return (
    <section className="space-y-3">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}
