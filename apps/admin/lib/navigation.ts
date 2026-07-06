import type { LucideIcon } from 'lucide-react';
import {
  BarChart3,
  Bell,
  Boxes,
  FileText,
  FolderTree,
  Gift,
  HelpCircle,
  Home,
  Image,
  LayoutDashboard,
  LayoutTemplate,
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
  Users,
  Warehouse,
} from 'lucide-react';

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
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
    label: 'Commerce',
    items: [
      { title: 'Orders', href: '/orders', icon: ShoppingCart },
      { title: 'Products', href: '/products', icon: Package },
      { title: 'Categories', href: '/categories', icon: FolderTree },
      { title: 'Brands', href: '/brands', icon: Store },
      { title: 'Collections', href: '/collections', icon: Boxes },
      { title: 'Coupons', href: '/coupons', icon: Ticket },
      { title: 'Inventory', href: '/inventory', icon: Warehouse },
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
      { title: 'Settings', href: '/settings', icon: Settings },
      { title: 'Roles', href: '/roles', icon: Shield },
      { title: 'Admins', href: '/admins', icon: Users },
      { title: 'Audit Logs', href: '/audit-logs', icon: FileText },
    ],
  },
];
