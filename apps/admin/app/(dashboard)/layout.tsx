import { Sidebar } from '@/components/sidebar';
import { Topbar } from '@/components/topbar';
import { AuthHealthBoundary } from '@/components/auth/AuthHealthBoundary';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthHealthBoundary>
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar />
          <main className="flex-1 overflow-y-auto">
            <div className="container mx-auto max-w-7xl p-6 lg:p-8">{children}</div>
          </main>
        </div>
      </div>
    </AuthHealthBoundary>
  );
}
