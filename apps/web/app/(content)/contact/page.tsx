import type { Metadata } from 'next';
import { buildContentMetadata } from '@/components/content/page-kit';
import { ContactClient } from './ContactClient';

export const metadata: Metadata = buildContentMetadata({
  title: 'Contact Us',
  description:
    'Contact Khilona Junction — email, phone, office address, and a secure message form for order and product support.',
  path: '/contact',
});

export default function ContactPage() {
  return <ContactClient />;
}
