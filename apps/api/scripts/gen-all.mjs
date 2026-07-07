import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const modules = path.join(root, 'modules');
const created = [];

function w(rel, content) {
  const f = path.join(modules, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, content.replace(/^\n/, '') + '\n');
  created.push(`src/modules/${rel.replace(/\\/g, '/')}`);
}

// ============ ADMIN AUTH ============
w('admin-auth/admin-auth.repository.ts', `
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, isNull } from 'drizzle-orm';
import { adminRoles, adminSessions, adminUsers, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AdminAuthRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByEmail(email: string) {
    return this.db.select().from(adminUsers).where(and(eq(adminUsers.email, email.toLowerCase()), isNull(adminUsers.deletedAt))).limit(1);
  }

  findById(id: string) {
    return this.db.select().from(adminUsers).where(and(eq(adminUsers.id, id), isNull(adminUsers.deletedAt))).limit(1);
  }

  findRole(id: string) {
    return this.db.select().from(adminRoles).where(eq(adminRoles.id, id)).limit(1);
  }

  createSession(data: typeof adminSessions.$inferInsert) {
    return this.db.insert(adminSessions).values(data).returning();
  }

  findSessionByHash(hash: string) {
    return this.db.select().from(adminSessions).where(and(eq(adminSessions.tokenHash, hash), isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, new Date()))).limit(1);
  }

  revokeSession(id: string) {
    return this.db.update(adminSessions).set({ revokedAt: new Date() }).where(eq(adminSessions.id, id));
  }

  revokeAllSessions(adminUserId: string) {
    return this.db.update(adminSessions).set({ revokedAt: new Date() }).where(and(eq(adminSessions.adminUserId, adminUserId), isNull(adminSessions.revokedAt)));
  }

  listSessions(adminUserId: string) {
    return this.db.select().from(adminSessions).where(and(eq(adminSessions.adminUserId, adminUserId), isNull(adminSessions.revokedAt), gt(adminSessions.expiresAt, new Date()))).orderBy(desc(adminSessions.createdAt));
  }

  updateLastLogin(id: string) {
    return this.db.update(adminUsers).set({ lastLoginAt: new Date(), updatedAt: new Date() }).where(eq(adminUsers.id, id));
  }
}
`);

w('admin-auth/admin-auth.service.ts', `
import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { hashToken, generateSecureToken } from '@repo/utils';
import { AdminAuthRepository } from './admin-auth.repository';
import { TokenService } from '../auth/auth.helpers';
import { RbacService } from '../rbac/rbac.service';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly repo: AdminAuthRepository,
    private readonly tokens: TokenService,
    private readonly rbac: RbacService,
  ) {}

  async login(email: string, password: string, meta: { ip?: string; userAgent?: string }) {
    const [admin] = await this.repo.findByEmail(email);
    if (!admin?.isActive) throw new UnauthorizedException('Invalid credentials');
    const valid = await bcrypt.compare(password, admin.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    const [role] = await this.repo.findRole(admin.roleId);
    const permissions = await this.rbac.getAdminPermissions(admin.id);
    const issued = await this.tokens.issueAdminToken({ id: admin.id, email: admin.email, role: role?.name ?? 'admin' });
    const sessionToken = generateSecureToken(48);
    const expiresAt = new Date(Date.now() + 8 * 3600000);
    await this.repo.createSession({ adminUserId: admin.id, tokenHash: hashToken(sessionToken), ipAddress: meta.ip, userAgent: meta.userAgent, expiresAt });
    await this.repo.updateLastLogin(admin.id);

    return {
      admin: { id: admin.id, email: admin.email, firstName: admin.firstName, lastName: admin.lastName, permissions },
      tokens: { accessToken: issued.accessToken, sessionToken, expiresIn: issued.expiresIn },
    };
  }

  async logout(adminId: string, sessionToken?: string) {
    if (sessionToken) {
      const [s] = await this.repo.findSessionByHash(hashToken(sessionToken));
      if (s) await this.repo.revokeSession(s.id);
    } else {
      await this.repo.revokeAllSessions(adminId);
    }
    return { message: 'Logged out' };
  }

  async listSessions(adminId: string) {
    const sessions = await this.repo.listSessions(adminId);
    return sessions.map((s) => ({ id: s.id, ipAddress: s.ipAddress, userAgent: s.userAgent, expiresAt: s.expiresAt, createdAt: s.createdAt }));
  }
}
`);

w('admin-auth/admin-auth.controller.ts', `
import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public } from '../../common/decorators';
import { ClientIp, CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { AdminAuthService } from './admin-auth.service';
import { IsEmail, IsString } from 'class-validator';

class AdminLoginDto { @IsEmail() email!: string; @IsString() password!: string; }

@ApiTags('admin-auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuth: AdminAuthService) {}

  @Public()
  @AdminOnly()
  @Post('login')
  login(@Body() dto: AdminLoginDto, @ClientIp() ip: string) {
    return this.adminAuth.login(dto.email, dto.password, { ip });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Post('logout')
  logout(@CurrentUser() user: JwtPayload, @Body() body: { sessionToken?: string }) {
    return this.adminAuth.logout(user.sub, body.sessionToken);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Get('sessions')
  sessions(@CurrentUser() user: JwtPayload) {
    return this.adminAuth.listSessions(user.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Delete('sessions/:id')
  revoke(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.adminAuth.logout(user.sub);
  }
}
`);

w('admin-auth/admin-auth.module.ts', `
import { Module } from '@nestjs/common';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminAuthService } from './admin-auth.service';
import { AuthModule } from '../auth/auth.module';

@Module({ imports: [AuthModule], controllers: [AdminAuthController], providers: [AdminAuthService, AdminAuthRepository] })
export class AdminAuthModule {}
`);

// ============ USERS ============
w('users/users.repository.ts', `
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { addresses, createDatabase, roles, users } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findById(id: string) {
    return this.db.select().from(users).where(and(eq(users.id, id), isNull(users.deletedAt))).limit(1);
  }

  findRole(id: string) {
    return this.db.select().from(roles).where(eq(roles.id, id)).limit(1);
  }

  updateProfile(id: string, data: Partial<typeof users.$inferInsert>) {
    return this.db.update(users).set({ ...data, updatedAt: new Date() }).where(eq(users.id, id)).returning();
  }

  listAddresses(userId: string) {
    return this.db.select().from(addresses).where(and(eq(addresses.userId, userId), isNull(addresses.deletedAt)));
  }

  createAddress(data: typeof addresses.$inferInsert) {
    return this.db.insert(addresses).values(data).returning();
  }

  updateAddress(id: string, userId: string, data: Partial<typeof addresses.$inferInsert>) {
    return this.db.update(addresses).set({ ...data, updatedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, userId))).returning();
  }

  deleteAddress(id: string, userId: string) {
    return this.db.update(addresses).set({ deletedAt: new Date() }).where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
  }

  clearDefaultAddresses(userId: string) {
    return this.db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, userId));
  }
}
`);

w('users/users.service.ts', `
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

  async createAddress(userId: string, data: Record<string, unknown>) {
    if (data.isDefault) await this.repo.clearDefaultAddresses(userId);
    const [addr] = await this.repo.createAddress({ ...data, userId } as never);
    return addr;
  }

  async updateAddress(userId: string, id: string, data: Record<string, unknown>) {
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
`);

w('users/users.controller.ts', `
import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

class UpdateProfileDto { @IsOptional() @IsString() firstName?: string; @IsOptional() @IsString() lastName?: string; @IsOptional() @IsString() phone?: string; @IsOptional() @IsString() avatarUrl?: string; }
class AddressDto {
  @IsString() fullName!: string; @IsString() phone!: string; @IsString() line1!: string;
  @IsOptional() @IsString() line2?: string; @IsString() city!: string; @IsString() state!: string;
  @IsString() postalCode!: string; @IsOptional() @IsString() country?: string; @IsOptional() @IsBoolean() isDefault?: boolean;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  me(@CurrentUser() user: JwtPayload) { return this.users.getProfile(user.sub); }

  @Patch('me')
  update(@CurrentUser() user: JwtPayload, @Body() dto: UpdateProfileDto) { return this.users.updateProfile(user.sub, dto); }

  @Get('me/addresses')
  addresses(@CurrentUser() user: JwtPayload) { return this.users.listAddresses(user.sub); }

  @Post('me/addresses')
  createAddress(@CurrentUser() user: JwtPayload, @Body() dto: AddressDto) { return this.users.createAddress(user.sub, dto); }

  @Patch('me/addresses/:id')
  updateAddress(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() dto: AddressDto) { return this.users.updateAddress(user.sub, id, dto); }

  @Delete('me/addresses/:id')
  deleteAddress(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.users.deleteAddress(user.sub, id); }
}
`);

w('users/users.module.ts', `
import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

@Module({ controllers: [UsersController], providers: [UsersService, UsersRepository], exports: [UsersService, UsersRepository] })
export class UsersModule {}
`);

console.log('Created', created.length, 'files');
console.log(created.join('\n'));
