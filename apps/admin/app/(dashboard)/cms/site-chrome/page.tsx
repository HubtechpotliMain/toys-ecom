'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Save } from 'lucide-react';
import { DEFAULT_SITE_CHROME, type SiteChromeConfig, type SiteChromeDestinationType } from '@repo/types';
import { InternalLinkPicker } from '@/components/cms/internal-link-picker';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type Tab = 'brand' | 'newsletter' | 'columns' | 'brands' | 'payments' | 'social' | 'contact';

const TABS: { id: Tab; label: string }[] = [
  { id: 'brand', label: 'Brand & CTA' },
  { id: 'newsletter', label: 'Newsletter' },
  { id: 'columns', label: 'Footer Columns' },
  { id: 'brands', label: 'Popular Brands' },
  { id: 'payments', label: 'Payments' },
  { id: 'social', label: 'Social' },
  { id: 'contact', label: 'Contact & Legal' },
];

export default function SiteChromeAdminPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('brand');
  const [form, setForm] = useState<SiteChromeConfig>(DEFAULT_SITE_CHROME);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.cms.siteChrome,
    queryFn: async () => {
      const res = await cmsExperienceApi.getSiteChrome();
      return (res.data ?? DEFAULT_SITE_CHROME) as SiteChromeConfig;
    },
  });

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  const save = useMutation({
    mutationFn: async () => {
      const res = await cmsExperienceApi.updateSiteChrome(form);
      return res.data as SiteChromeConfig;
    },
    onSuccess: (updated) => {
      setForm(updated);
      void qc.invalidateQueries({ queryKey: queryKeys.cms.siteChrome });
      setSavedMsg('Saved — storefront footer will refresh on next load.');
      setTimeout(() => setSavedMsg(null), 4000);
    },
  });

  const patch = <K extends keyof SiteChromeConfig>(key: K, value: SiteChromeConfig[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Footer & Site Chrome"
        description="Edit the premium footer, newsletter, brands, payments, social links, and contact details used across Khilona Junction."
        actions={
          <Button onClick={() => save.mutate()} disabled={save.isPending || isLoading}>
            <Save className="mr-2 h-4 w-4" />
            {save.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        }
      />

      {savedMsg ? (
        <p className="mb-4 rounded-md border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          {savedMsg}
        </p>
      ) : null}
      {save.isError ? (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Could not save. Check permissions and try again.
        </p>
      ) : null}

      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Button
            key={t.id}
            type="button"
            size="sm"
            variant={tab === t.id ? 'default' : 'outline'}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <div className="h-64 animate-pulse rounded-lg bg-muted" />
      ) : (
        <div className="space-y-6">
          {tab === 'brand' && (
            <Card>
              <CardHeader>
                <CardTitle>Brand masthead & adventure CTA</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <Field label="Brand tagline" value={form.brandTagline} onChange={(v) => patch('brandTagline', v)} />
                <Field label="CTA title" value={form.ctaTitle} onChange={(v) => patch('ctaTitle', v)} />
                <Field label="CTA subtitle" value={form.ctaSubtitle} onChange={(v) => patch('ctaSubtitle', v)} className="md:col-span-2" />
                <Field label="CTA button label" value={form.ctaButtonLabel} onChange={(v) => patch('ctaButtonLabel', v)} />
                <Field label="CTA button href" value={form.ctaButtonHref} onChange={(v) => patch('ctaButtonHref', v)} />
              </CardContent>
            </Card>
          )}

          {tab === 'newsletter' && (
            <Card>
              <CardHeader>
                <CardTitle>Newsletter block</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <Field label="Title" value={form.newsletterTitle} onChange={(v) => patch('newsletterTitle', v)} />
                <Field label="Subtitle" value={form.newsletterSubtitle} onChange={(v) => patch('newsletterSubtitle', v)} />
                <Field label="Placeholder" value={form.newsletterPlaceholder} onChange={(v) => patch('newsletterPlaceholder', v)} />
                <Field label="Button label" value={form.newsletterButtonLabel} onChange={(v) => patch('newsletterButtonLabel', v)} />
                <Field
                  label="Success message"
                  value={form.newsletterSuccessMessage}
                  onChange={(v) => patch('newsletterSuccessMessage', v)}
                  className="md:col-span-2"
                />
                <div className="md:col-span-2">
                  <Label>Benefits (one per line)</Label>
                  <textarea
                    className="mt-1.5 min-h-[100px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                    value={form.newsletterBenefits.join('\n')}
                    onChange={(e) =>
                      patch(
                        'newsletterBenefits',
                        e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      )
                    }
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {tab === 'columns' && (
            <div className="space-y-4">
              {form.columns.map((col, colIdx) => (
                <Card key={`${col.title}-${colIdx}`}>
                  <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="text-base">Column {colIdx + 1}</CardTitle>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        patch(
                          'columns',
                          form.columns.filter((_, i) => i !== colIdx),
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Field
                      label="Column title"
                      value={col.title}
                      onChange={(v) => {
                        const next = [...form.columns];
                        next[colIdx] = { ...col, title: v };
                        patch('columns', next);
                      }}
                    />
                    {col.links.map((link, linkIdx) => (
                      <div key={`${link.label}-${linkIdx}`} className="rounded-md border p-3">
                        <InternalLinkPicker
                          value={{
                            label: link.label,
                            destinationType: (link.destinationType ?? 'external') as SiteChromeDestinationType,
                            resourceId: link.resourceId,
                            href: link.href,
                          }}
                          onChange={(next) => {
                            const nextColumns = [...form.columns];
                            const links = [...col.links];
                            links[linkIdx] = {
                              label: next.label,
                              destinationType: next.destinationType,
                              resourceId: next.resourceId,
                              href: next.href,
                            };
                            nextColumns[colIdx] = { ...col, links };
                            patch('columns', nextColumns);
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="mt-2"
                          onClick={() => {
                            const next = [...form.columns];
                            next[colIdx] = {
                              ...col,
                              links: col.links.filter((_, i) => i !== linkIdx),
                            };
                            patch('columns', next);
                          }}
                        >
                          <Trash2 className="mr-1 h-4 w-4" /> Remove link
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const next = [...form.columns];
                        next[colIdx] = {
                          ...col,
                          links: [
                            ...col.links,
                            { label: 'New link', destinationType: 'external', href: '/' },
                          ],
                        };
                        patch('columns', next);
                      }}
                    >
                      <Plus className="mr-1 h-4 w-4" /> Add link
                    </Button>
                  </CardContent>
                </Card>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  patch('columns', [...form.columns, { title: 'New column', links: [] }])
                }
              >
                <Plus className="mr-1 h-4 w-4" /> Add column
              </Button>
            </div>
          )}

          {tab === 'brands' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Popular brands</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    patch('brands', [...form.brands, { name: 'New brand', href: '/brands', enabled: true }])
                  }
                >
                  <Plus className="mr-1 h-4 w-4" /> Add
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {form.brands.map((brand, idx) => (
                  <div key={`${brand.name}-${idx}`} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1fr_1fr_auto_auto]">
                    <Input
                      value={brand.name}
                      onChange={(e) => {
                        const next = [...form.brands];
                        next[idx] = { ...brand, name: e.target.value };
                        patch('brands', next);
                      }}
                    />
                    <Input
                      value={brand.href}
                      onChange={(e) => {
                        const next = [...form.brands];
                        next[idx] = { ...brand, href: e.target.value };
                        patch('brands', next);
                      }}
                    />
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={brand.enabled}
                        onChange={(e) => {
                          const next = [...form.brands];
                          next[idx] = { ...brand, enabled: e.target.checked };
                          patch('brands', next);
                        }}
                      />
                      Enabled
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => patch('brands', form.brands.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {tab === 'payments' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Payment methods</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    patch('payments', [...form.payments, { label: 'New method', enabled: true }])
                  }
                >
                  <Plus className="mr-1 h-4 w-4" /> Add
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {form.payments.map((p, idx) => (
                  <div key={`${p.label}-${idx}`} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1fr_auto_auto]">
                    <Input
                      value={p.label}
                      onChange={(e) => {
                        const next = [...form.payments];
                        next[idx] = { ...p, label: e.target.value };
                        patch('payments', next);
                      }}
                    />
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={p.enabled}
                        onChange={(e) => {
                          const next = [...form.payments];
                          next[idx] = { ...p, enabled: e.target.checked };
                          patch('payments', next);
                        }}
                      />
                      Enabled
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => patch('payments', form.payments.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {tab === 'social' && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Social links</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    patch('social', [
                      ...form.social,
                      { label: 'New', href: 'https://', icon: 'instagram', enabled: true },
                    ])
                  }
                >
                  <Plus className="mr-1 h-4 w-4" /> Add
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {form.social.map((s, idx) => (
                  <div key={`${s.label}-${idx}`} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1fr_1fr_1fr_auto_auto]">
                    <Input
                      placeholder="Label"
                      value={s.label}
                      onChange={(e) => {
                        const next = [...form.social];
                        next[idx] = { ...s, label: e.target.value };
                        patch('social', next);
                      }}
                    />
                    <Input
                      placeholder="URL"
                      value={s.href}
                      onChange={(e) => {
                        const next = [...form.social];
                        next[idx] = { ...s, href: e.target.value };
                        patch('social', next);
                      }}
                    />
                    <Input
                      placeholder="icon (instagram, facebook…)"
                      value={s.icon}
                      onChange={(e) => {
                        const next = [...form.social];
                        next[idx] = { ...s, icon: e.target.value };
                        patch('social', next);
                      }}
                    />
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={s.enabled}
                        onChange={(e) => {
                          const next = [...form.social];
                          next[idx] = { ...s, enabled: e.target.checked };
                          patch('social', next);
                        }}
                      />
                      On
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => patch('social', form.social.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {tab === 'contact' && (
            <Card>
              <CardHeader>
                <CardTitle>Contact & footer bar</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2">
                <Field label="Support email" value={form.contactEmail} onChange={(v) => patch('contactEmail', v)} />
                <Field label="Phone" value={form.contactPhone} onChange={(v) => patch('contactPhone', v)} />
                <Field label="Address" value={form.contactAddress} onChange={(v) => patch('contactAddress', v)} className="md:col-span-2" />
                <Field label="GSTIN" value={form.contactGstin} onChange={(v) => patch('contactGstin', v)} />
                <Field label="Business hours" value={form.businessHours} onChange={(v) => patch('businessHours', v)} />
                <Field label="Copyright text" value={form.copyrightText} onChange={(v) => patch('copyrightText', v)} />
                <Field
                  label="Legal entity line (footer)"
                  value={form.legalEntityText}
                  onChange={(v) => patch('legalEntityText', v)}
                  className="md:col-span-2"
                />
                <Field label="Made in text" value={form.madeInText} onChange={(v) => patch('madeInText', v)} />
                <Field label="Version text" value={form.versionText} onChange={(v) => patch('versionText', v)} />
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      <Input className="mt-1.5" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
