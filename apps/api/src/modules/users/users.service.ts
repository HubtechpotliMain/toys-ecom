import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AccountDashboard, CustomerPreferences } from '@repo/types';
import { isUniqueViolation } from '@repo/database';
import { UsersRepository } from './users.repository';
import { toIndianE164 } from '../auth/helpers/phone-normalizer';
import { OrdersRepository } from '../orders/orders.repository';
import { WishlistRepository } from '../wishlist/wishlist.repository';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { ReturnsRepository } from '../returns/returns.repository';
import { SupportService } from '../support/support.service';

const PHONE_IN_USE = { code: 'PHONE_IN_USE', message: 'This mobile number is already linked to another account.' };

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
    let updated;
    try {
      [updated] = await this.repo.updateProfile(userId, await this.withNormalisedPhone(userId, data));
    } catch (err) {
      // Another request took the same number between the check and the write.
      if (isUniqueViolation(err)) throw new ConflictException(PHONE_IN_USE);
      throw err;
    }
    return { id: updated!.id, firstName: updated!.firstName, lastName: updated!.lastName, phone: updated!.phone, avatarUrl: updated!.avatarUrl };
  }

  /**
   * The phone half of PATCH /users/me. The web and app forms send whatever was
   * typed, and this path used to store it verbatim — it is where every
   * `9876543210`, `09876543210` and `+91 98765 43210` in `users.phone` came
   * from. Stores E.164 or nothing, and refuses a number another live account
   * already holds in any spelling.
   */
  private async withNormalisedPhone(userId: string, data: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string }) {
    if (data.phone === undefined) return data;
    const { phone, ...rest } = data;
    const [current] = await this.repo.findById(userId);
    if (!current) throw new NotFoundException('User not found');

    if (!phone.trim()) {
      // The web form submits '' for an account with no phone; that used to be
      // stored as '', which the unique index lets exactly one account hold.
      if (!current.phone) return rest;
      if (!current.email) {
        throw new BadRequestException({ code: 'PHONE_REQUIRED', message: 'Your mobile number is how you sign in, so it cannot be removed.' });
      }
      return { ...rest, phone: null, phoneVerifiedAt: null };
    }

    const e164 = toIndianE164(phone);
    if (!e164) {
      throw new BadRequestException({ code: 'PHONE_INVALID', message: 'Please enter a valid 10-digit Indian mobile number.' });
    }
    // Same number, perhaps stored in a legacy spelling. Leave the stored value
    // alone: rewriting it could collide with a duplicate account that holds
    // the E.164 spelling, and those are the owner's to resolve.
    if (toIndianE164(current.phone) === e164) return rest;

    const holders = await this.repo.findLiveUsersByPhone(e164);
    if (holders.some((u) => u.id !== userId)) throw new ConflictException(PHONE_IN_USE);
    // A number typed into a profile has not been verified by OTP.
    return { ...rest, phone: e164, phoneVerifiedAt: null };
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
