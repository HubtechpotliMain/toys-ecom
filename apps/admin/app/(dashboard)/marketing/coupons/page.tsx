'use client';

import { CouponsManager } from '@/components/marketing/coupons-manager';
import { marketingApi } from '@/lib/api';
import { useAdminPermissions } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';

/**
 * /marketing/coupons — same coupon system as /coupons (one table, one set of
 * validation rules); this route calls /admin/marketing/coupons, gated by the
 * marketing:read / marketing:write permissions.
 */
export default function MarketingCouponsPage() {
  const { can } = useAdminPermissions();
  return (
    <CouponsManager
      api={{
        list: (params) => marketingApi.listCoupons(params),
        create: (data) => marketingApi.createCoupon(data),
        update: (id, data) => marketingApi.updateCoupon(id, data),
        delete: (id) => marketingApi.deleteCoupon(id),
      }}
      queryKey={queryKeys.marketing.coupons.all}
      canWrite={can('marketing:write')}
      description="Manage discount codes with rules, applicability and stacking. Every rule is validated server-side at checkout."
    />
  );
}
