import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';

const LINKS = [
  { href: '/catalog/product-types', title: 'Product Types', desc: 'Toy Cars, STEM, Soft Toys… drive attribute sets' },
  { href: '/catalog/attribute-groups', title: 'Attribute Groups', desc: 'General, Battery, Learning, Safety, Compliance' },
  { href: '/catalog/attributes', title: 'Attributes', desc: 'Typed fields with select options — never hardcoded columns' },
  { href: '/catalog/attribute-sets', title: 'Attribute Sets', desc: 'Type + brand-aware field bundles for dynamic forms' },
  { href: '/catalog/templates', title: 'Templates', desc: 'One-click product starters for the catalog team' },
  { href: '/catalog/rules', title: 'Catalog Rules', desc: 'Required fields by category / type / brand — no UI logic' },
  { href: '/brands', title: 'Brands', desc: 'Brand defaults: sets, templates, SEO, trust badges' },
  { href: '/categories', title: 'Categories', desc: 'Assign default product type per category' },
];

export default function CatalogHubPage() {
  return (
    <>
      <PageHeader
        title="Enterprise Catalog Management"
        description="Configure types, attributes, sets, templates, and rules before uploading products. The wizard stays configuration-driven."
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className="block">
            <Card className="h-full transition-colors hover:border-primary/40">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{l.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{l.desc}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
