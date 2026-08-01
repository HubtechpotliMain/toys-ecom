import { redirect } from 'next/navigation';

/** Legacy stub — catalog attributes live under Catalog Management. */
export default function AttributesRedirectPage() {
  redirect('/catalog/attributes');
}
