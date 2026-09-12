import { Injectable, NotFoundException } from '@nestjs/common';
import type { AccountDashboard, CustomerPreferences } from '@repo/types';
import { UsersRepository } from './users.repository';
import { OrdersRepository } from '../orders/orders.repository';
import { WishlistRepository } from '../wishlist/wishlist.repository';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { ReturnsRepository } from '../returns/returns.repository';
import { SupportService } from '../support/support.service';

@Injectable()
export class UsersService {
  constructor(
    private readonly repo: UsersRepository,
    private readonly orders: OrdersRepository,
    private readonly wishlist: WishlistRepository,
    private readonly loyalty: LoyaltyService,
    private readonly returns: ReturnsRepository,
    private readonly support: SupportService,
  ) {}

  async getProfile(userId: string) {
    const [user] = await this.repo.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    const [role] = await this.repo.findRole(user.roleId);
    return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, phone: user.phone, avatarUrl: user.avatarUrl, emailVerifiedAt: user.emailVerifiedAt, role: role?.name ?? 'customer' };
  }

  async listCustomers(opts: { q?: string; limit?: number; offset?: number } = {}) {
    // Rows and total in one round trip — the admin table needs the total to
    // page at all, and the two queries share no data.
    const [rows, total] = await Promise.all([
      this.repo.listCustomers(opts),
      this.repo.countCustomers(opts.q),
    ]);
    const items = rows.map((r) => ({
      id: r.id,
      email: r.email,
      firstName: r.firstName ?? '',
      lastName: r.lastName ?? '',
      phone: r.phone,
      orderCount: Number(r.orderCount ?? 0),
      totalSpent: String(r.totalSpent ?? '0'),
      createdAt: r.createdAt.toISOString(),
    }));
    const limit = Math.min(opts.limit ?? 50, 100);
    return {
      items,
      meta: {
        total,
        page: Math.floor((opts.offset ?? 0) / limit) + 1,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async updateProfile(userId: string, data: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string }) {
    const [updated] = await this.repo.updateProfile(userId, data);
    return { id: updated!.id, firstName: updated!.firstName, lastName: updated!.lastName, phone: updated!.phone, avatarUrl: updated!.avatarUrl };
  }

  computeAccountCompletion(user: { firstName: string | null; lastName: string | null; phone: string | null; avatarUrl: string | null }, hasAddress: boolean) {
    const fields = [
      !!user.firstName,
      !!user.lastName,
      !!user.phone,
      !!user.avatarUrl,
      hasAddress,
    ];
    return Math.round((fields.filter(Boolean).length / fields.length) * 100);
  }

  async getDashboard(userId: string): Promise<AccountDashboard> {
    const [user] = await this.repo.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const [orderCountRow] = await this.orders.countByUser(userId);
    const [pendingRow] = await this.orders.countByUser(userId, 'pending');
    const [confirmedRow] = await this.orders.countByUser(userId, 'confirmed');
    const recentOrderRows = await this.orders.listByUser(userId, 5, 0);
    const addresses = await this.repo.listAddresses(userId);
    const [unreadRow] = await this.repo.countUnreadNotifications(userId);
    const notifRows = await this.repo.recentNotifications(userId, 5);
    const loyalty = await this.loyalty.getBalance(userId);
    const [returnCountRow] = await this.returns.countByUser(userId);

    const [wl] = await this.wishlist.findByUser(userId);
    let wishlistCount = 0;
    if (wl) {
      const items = await this.wishlist.getItems(wl.id);
      wishlistCount = items.length;
    }

    return {
      profile: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        avatarUrl: user.avatarUrl,
      },
      stats: {
        orderCount: orderCountRow?.count ?? 0,
        pendingOrders: (pendingRow?.count ?? 0) + (confirmedRow?.count ?? 0),
        wishlistCount,
        unreadNotifications: unreadRow?.count ?? 0,
        loyaltyPoints: loyalty.balance,
        loyaltyTier: loyalty.tier,
        returnCount: returnCountRow?.count ?? 0,
      },
      recentOrders: await this.attachOrderPreviews(recentOrderRows),
      recentNotifications: notifRows.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        isRead: n.isRead,
        createdAt: n.createdAt.toISOString(),
        linkUrl: n.linkUrl,
      })),
      accountCompletion: this.computeAccountCompletion(user, addresses.length > 0),
    };
  }

  /** Same product-preview enrichment as OrdersService.listOrders, for the
   * dashboard's "Recent orders" widget — the widget previously showed only
   * order number/date/total, with no way to tell orders apart at a glance. */
  private async attachOrderPreviews(
    orderRows: Array<{ id: string; orderNumber: string; status: string; totalAmount: string; createdAt: Date }>,
  ) {
    const items = await this.orders.getItemsForOrders(orderRows.map((o) => o.id));
    const itemsByOrder = new Map<string, typeof items>();
    for (const item of items) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrder.set(item.orderId, list);
    }
    return orderRows.map((o) => {
      const orderItems = itemsByOrder.get(o.id) ?? [];
      return {
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        totalAmount: o.totalAmount,
        createdAt: o.createdAt.toISOString(),
        items: orderItems.slice(0, 3).map((i) => ({
          productName: i.productName,
          imageUrl: i.imageUrl,
          productSlug: i.productSlug,
          quantity: i.quantity,
        })),
      };
    });
  }

  async getPreferences(userId: string): Promise<CustomerPreferences> {
    let [prefs] = await this.repo.findPreferences(userId);
    if (!prefs) {
      [prefs] = await this.repo.createPreferences({ userId });
    }
    return {
      notificationEmail: prefs!.notificationEmail,
      notificationSms: prefs!.notificationSms,
      notificationPush: prefs!.notificationPush,
      language: prefs!.language,
      marketingEmail: prefs!.marketingEmail,
      marketingPush: prefs!.marketingPush,
    };
  }

  async updatePreferences(userId: string, data: Partial<CustomerPreferences>) {
    const existing = await this.getPreferences(userId);
    const [updated] = await this.repo.updatePreferences(userId, {
      notificationEmail: data.notificationEmail ?? existing.notificationEmail,
      notificationSms: data.notificationSms ?? existing.notificationSms,
      notificationPush: data.notificationPush ?? existing.notificationPush,
      language: data.language ?? existing.language,
      marketingEmail: data.marketingEmail ?? existing.marketingEmail,
      marketingPush: data.marketingPush ?? existing.marketingPush ?? false,
    });
    return {
      notificationEmail: updated!.notificationEmail,
      notificationSms: updated!.notificationSms,
      notificationPush: updated!.notificationPush,
      language: updated!.language,
      marketingEmail: updated!.marketingEmail,
      marketingPush: updated!.marketingPush,
    };
  }

  async deactivate(userId: string) {
    await this.repo.updateProfile(userId, { status: 'deactivated' });
    return { message: 'Account deactivated' };
  }

  async requestDelete(userId: string) {
    const profile = await this.getProfile(userId);
    await this.support.createTicket({
      userId,
      email: profile.email ?? undefined,
      subject: 'Account deletion request',
      message: `User ${profile.email ?? profile.phone ?? userId} (${userId}) requested account deletion.`,
    });
    const meta = { deleteRequestedAt: new Date().toISOString() };
    await this.repo.updateProfile(userId, { metadata: meta } as never);
    return { message: 'Deletion request submitted' };
  }

  async listAddresses(userId: string) {
    return this.repo.listAddresses(userId);
  }

  async createAddress(userId: string, data: { fullName: string; phone: string; line1: string; line2?: string; city: string; state: string; postalCode: string; country?: string; isDefault?: boolean }) {
    if (data.isDefault) await this.repo.clearDefaultAddresses(userId);
    const [addr] = await this.repo.createAddress({ ...data, userId } as never);
    return addr;
  }

  async updateAddress(userId: string, id: string, data: { fullName?: string; phone?: string; line1?: string; line2?: string; city?: string; state?: string; postalCode?: string; country?: string; isDefault?: boolean }) {
    if (data.isDefault) await this.repo.clearDefaultAddresses(userId);
    const [addr] = await this.repo.updateAddress(id, userId, data as never);
    if (!addr) throw new NotFoundException('Address not found');
    return addr;
  }

  async deleteAddress(userId: string, id: string) {
    await this.repo.deleteAddress(id, userId);
    return { message: 'Address deleted' };
  }
}
