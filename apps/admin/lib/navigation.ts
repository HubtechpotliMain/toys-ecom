import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  Bell,
  Boxes,
  FileUp,
  FileDown,
  GitBranch,
  FileText,
  Flag,
  FolderTree,
  Gift,
  HelpCircle,
  Home,
  Image,
  LayoutDashboard,
  LayoutTemplate,
  ListOrdered,
  Lock,
  MessageSquare,
  Package,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Star,
  Store,
  Tag,
  Ticket,
  User,
  Users,
  Warehouse,
  Sparkles,
} from 'lucide-react';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Permission required (super_admin bypasses) */
  permission?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { title: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
      { title: 'Reports', href: '/reports', icon: BarChart3 },
    ],
  },
  {
    label: 'Inventory & WMS',
    items: [
      { title: 'Inventory', href: '/inventory', icon: Warehouse, permission: 'inventory:read' },
      { title: 'Warehouses', href: '/warehouses', icon: Store, permission: 'warehouse:read' },
      { title: 'Fulfillment', href: '/fulfillment', icon: Package, permission: 'orders:ship' },
      { title: 'Returns', href: '/returns', icon: FileDown, permission: 'orders:return' },
      { title: 'OMS Analytics', href: '/oms', icon: Activity, permission: 'orders:read' },
    ],
  },
  {
    label: 'Commerce',
    items: [
      { title: 'Product Dashboard', href: '/product-dashboard', icon: LayoutDashboard },
      { title: 'Product Analytics', href: '/product-analytics', icon: BarChart3, permission: 'analytics:read' },
      { title: 'Validation', href: '/validation-dashboard', icon: Shield, permission: 'plm:read' },
      { title: 'Relationships', href: '/product-relationships', icon: GitBranch, permission: 'plm:write' },
      { title: 'Import Products', href: '/import-products', icon: FileUp, permission: 'plm:bulk' },
      { title: 'Export Products', href: '/export-products', icon: FileDown, permission: 'plm:bulk' },
      { title: 'Approval Queue', href: '/approval-queue', icon: Shield, permission: 'plm:approve' },
      { title: 'Publishing', href: '/publishing', icon: Package, permission: 'plm:publish' },
      { title: 'Bulk Operations', href: '/bulk-operations', icon: Boxes, permission: 'plm:bulk' },
      { title: 'Orders', href: '/orders', icon: ShoppingCart, permission: 'orders:read' },
      { title: 'Products', href: '/products', icon: Package },
      { title: 'Categories', href: '/categories', icon: FolderTree },
      { title: 'Brands', href: '/brands', icon: Store },
      { title: 'Collections', href: '/collections', icon: Boxes },
      { title: 'Discovery', href: '/discovery', icon: Gift },
      { title: 'Coupons', href: '/coupons', icon: Ticket },
    ],
  },
  {
    label: 'Customers',
    items: [
      { title: 'Customers', href: '/customers', icon: Users },
      { title: 'Reviews', href: '/reviews', icon: Star },
    ],
  },
  {
    label: 'Content',
    items: [
      { title: 'Homepage', href: '/homepage', icon: Home },
      { title: 'Banners', href: '/banners', icon: Image },
      { title: 'Blogs', href: '/blogs', icon: FileText },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { title: 'SEO', href: '/seo', icon: Search },
      { title: 'Notifications', href: '/notifications', icon: Bell },
    ],
  },
  {
    label: 'Support',
    items: [{ title: 'Support Tickets', href: '/support', icon: HelpCircle }],
  },
  {
    label: 'System',
    items: [
      { title: 'Media Library', href: '/media', icon: LayoutTemplate },
      { title: 'AI Platform', href: '/ai', icon: Sparkles, permission: 'ai:read' },
      { title: 'Prompt Library', href: '/ai/prompts', icon: FileText, permission: 'ai:prompt' },
      { title: 'AI Jobs', href: '/ai/jobs', icon: ListOrdered, permission: 'ai:read' },
      { title: 'AI Services', href: '/ai/services', icon: Sparkles, permission: 'ai:write' },
      { title: 'AI Analytics', href: '/ai/analytics', icon: BarChart3, permission: 'ai:analytics' },
      { title: 'Settings', href: '/settings', icon: Settings },
      { title: 'Profile', href: '/settings/profile', icon: User },
      { title: 'Security', href: '/settings/security', icon: Lock },
      { title: 'Roles', href: '/roles', icon: Shield, permission: 'rbac:read' },
      { title: 'Admins', href: '/admins', icon: Users, permission: 'admins:read' },
      {
        title: 'Feature Flags',
        href: '/settings/feature-flags',
        icon: Flag,
        permission: 'system:write',
      },
      { title: 'Audit Logs', href: '/audit-logs', icon: FileText },
    ],
  },
];

export function canAccessNavItem(
  item: NavItem,
  permissions: string[],
  role?: string,
): boolean {
  if (!item.permission) return true;
  if (role === 'super_admin') return true;
  return permissions.includes(item.permission);
}
