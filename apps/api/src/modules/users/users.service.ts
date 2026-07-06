import { Injectable, NotFoundException } from '@nestjs/common';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(private readonly repo: UsersRepository) {}

  async getProfile(userId: string) {
    const [user] = await this.repo.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    const [role] = await this.repo.findRole(user.roleId);
    return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, phone: user.phone, avatarUrl: user.avatarUrl, emailVerifiedAt: user.emailVerifiedAt, role: role?.name ?? 'customer' };
  }

  async updateProfile(userId: string, data: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string }) {
    const [updated] = await this.repo.updateProfile(userId, data);
    return { id: updated!.id, firstName: updated!.firstName, lastName: updated!.lastName, phone: updated!.phone, avatarUrl: updated!.avatarUrl };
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

