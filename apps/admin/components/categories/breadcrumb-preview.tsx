'use client';

interface BreadcrumbPreviewProps {
  parentName?: string | null;
  name?: string;
}

export function BreadcrumbPreview({ parentName, name }: BreadcrumbPreviewProps) {
  const parts = ['Home', parentName?.trim() || null, name?.trim() || 'Category'].filter(
    Boolean,
  ) as string[];

  return (
    <div className="rounded-md border bg-muted/30 px-3 py-2">
      <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Breadcrumb preview
      </p>
      <p className="text-sm text-foreground">
        {parts.map((part, index) => (
          <span key={`${part}-${index}`}>
            {index > 0 && <span className="mx-1.5 text-muted-foreground">/</span>}
            <span className={index === parts.length - 1 ? 'font-medium' : undefined}>{part}</span>
          </span>
        ))}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">/categories/{slugifyPreview(name)}</p>
    </div>
  );
}

function slugifyPreview(name?: string) {
  if (!name?.trim()) return 'your-slug';
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
