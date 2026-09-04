'use client';

import { CouponsManager } from '@/components/marketing/coupons-manager';
import { couponsApi } from '@/lib/api';
import { useAdminPermissions } from '@/lib/permissions';
import { queryKeys } from '@/lib/query-keys';

/**
 * /coupons — the original coupon route. Same UI, same coupon table and same
 * validation as /marketing/coupons; this route calls /admin/coupons, which is
 * gated by the pricing:read / pricing:write permissions.
 */
export default function CouponsPage() {
  const { can } = useAdminPermissions();
  return (
    <CouponsManager
      api={{
        list: (params) => couponsApi.list(params),
        create: (data) => couponsApi.create(data),
        update: (id, data) => couponsApi.update(id, data),
        delete: (id) => couponsApi.delete(id),
      }}
      queryKey={queryKeys.coupons.all}
      canWrite={can('pricing:write')}
    />
  );
}
