import { AccountSidebar } from '@/components/account/AccountSidebar';

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container mx-auto px-4 py-6 sm:py-8">
      <div className="grid gap-8 lg:grid-cols-4">
        <aside className="lg:col-span-1">
          <AccountSidebar />
        </aside>
        <div className="lg:col-span-3">{children}</div>
      </div>
    </div>
  );
}
