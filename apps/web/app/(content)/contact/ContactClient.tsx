'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { contactSchema, type ContactInput } from '@repo/types';
import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { cmsApi } from '@/lib/api';
import { COMPANY } from '@/lib/company';
import {
  ContentPageShell,
  SectionHeading,
  InfoRow,
  FeatureCard,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export function ContactClient() {
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactInput>({ resolver: zodResolver(contactSchema) });

  const onSubmit = async (data: ContactInput) => {
    setError(null);
    try {
      await cmsApi.submitContact(data);
      setSuccess(true);
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message');
    }
  };

  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Contact us"
      description="Questions, feedback, or a toy recommendation request — we are listening."
      breadcrumbLabel="Contact Us"
      accent="help"
      related={HELP_RELATED.filter((l) => l.href !== '/contact')}
    >
      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
          <SectionHeading title="Send a message" description="We typically reply within one business day." />
          {success ? (
            <p className="rounded-2xl bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
              Thank you! Your message is on its way to our care team.
            </p>
          ) : (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" {...register('name')} className="h-11 rounded-xl" />
                {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} className="h-11 rounded-xl" />
                {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="subject">Subject</Label>
                <Input id="subject" {...register('subject')} className="h-11 rounded-xl" />
                {errors.subject && <p className="text-sm text-destructive">{errors.subject.message}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="message">Message</Label>
                <textarea
                  id="message"
                  className="flex min-h-[140px] w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
                  {...register('message')}
                />
                {errors.message && <p className="text-sm text-destructive">{errors.message.message}</p>}
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button
                type="submit"
                className="h-11 rounded-full bg-[#0B1220] px-8 hover:bg-[#161f2e]"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Sending…' : 'Send message'}
              </Button>
            </form>
          )}
        </div>

        <div className="space-y-6">
          <div className="rounded-3xl border border-border/70 bg-white p-6 shadow-soft">
            <SectionHeading title="Station details" />
            <dl>
              <InfoRow label="Email" value={COMPANY.emailCare} />
              <InfoRow
                label="Phone"
                value={
                  <a href={`tel:${COMPANY.phoneTel}`} className="underline-offset-4 hover:underline">
                    {COMPANY.phoneDisplay}
                  </a>
                }
              />
              <InfoRow label="Business" value={COMPANY.legalEntity} />
              <InfoRow label="Brand" value={COMPANY.brandName} />
              <InfoRow label="GSTIN" value={COMPANY.gstin} />
              <InfoRow label="Registered office" value={COMPANY.addressLine} />
              <InfoRow label="Hours" value={COMPANY.hours} />
            </dl>
          </div>
          <FeatureCard
            title="Prefer self-serve?"
            description="Browse FAQs for instant answers on shipping, returns, and payments."
          />
          <Link href="/faq" className="text-sm font-semibold text-foreground underline-offset-4 hover:underline">
            Go to FAQs →
          </Link>
        </div>
      </div>
    </ContentPageShell>
  );
}
