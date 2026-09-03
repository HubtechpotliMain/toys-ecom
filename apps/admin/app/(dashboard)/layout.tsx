import { Sidebar } from '@/components/sidebar';
import { Topbar } from '@/components/topbar';
import { AuthHealthBoundary } from '@/components/auth/AuthHealthBoundary';
import { DashboardMain } from '@/components/dashboard-main';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthHealthBoundary>
      <div className="flex h-screen overflow-hidden bg-background">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar />
          <main className="flex-1 overflow-y-auto overflow-x-hidden">
            <DashboardMain>{children}</DashboardMain>
          </main>
        </div>
      </div>
    </AuthHealthBoundary>
  );
}
