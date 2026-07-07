import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const modules = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'modules');
const created = [];
function w(rel, c) {
  const f = path.join(modules, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, c.trimStart() + '\n');
  created.push(`src/modules/${rel}`);
}

// CMS
w('cms/cms.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { banners, blogs, contacts, createDatabase, faqs, heroSections, homepageSections } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CmsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listBanners() { return this.db.select().from(banners).where(and(isNull(banners.deletedAt), eq(banners.isActive, true))).orderBy(asc(banners.sortOrder)); }
  createBanner(d: typeof banners.$inferInsert) { return this.db.insert(banners).values(d).returning(); }
  updateBanner(id: string, d: Partial<typeof banners.$inferInsert>) { return this.db.update(banners).set({ ...d, updatedAt: new Date() }).where(eq(banners.id, id)).returning(); }

  listHero() { return this.db.select().from(heroSections).where(and(isNull(heroSections.deletedAt), eq(heroSections.isActive, true))).orderBy(asc(heroSections.sortOrder)); }
  createHero(d: typeof heroSections.$inferInsert) { return this.db.insert(heroSections).values(d).returning(); }
  updateHero(id: string, d: Partial<typeof heroSections.$inferInsert>) { return this.db.update(heroSections).set({ ...d, updatedAt: new Date() }).where(eq(heroSections.id, id)).returning(); }

  listHomepage() { return this.db.select().from(homepageSections).where(and(isNull(homepageSections.deletedAt), eq(homepageSections.isActive, true))).orderBy(asc(homepageSections.sortOrder)); }
  createHomepage(d: typeof homepageSections.$inferInsert) { return this.db.insert(homepageSections).values(d).returning(); }
  updateHomepage(id: string, d: Partial<typeof homepageSections.$inferInsert>) { return this.db.update(homepageSections).set({ ...d, updatedAt: new Date() }).where(eq(homepageSections.id, id)).returning(); }

  listBlogs(publishedOnly = true) {
    const conds = [isNull(blogs.deletedAt)];
    if (publishedOnly) conds.push(eq(blogs.isPublished, true));
    return this.db.select().from(blogs).where(and(...conds)).orderBy(desc(blogs.publishedAt));
  }
  findBlog(slug: string) { return this.db.select().from(blogs).where(and(eq(blogs.slug, slug), isNull(blogs.deletedAt))).limit(1); }
  createBlog(d: typeof blogs.$inferInsert) { return this.db.insert(blogs).values(d).returning(); }
  updateBlog(id: string, d: Partial<typeof blogs.$inferInsert>) { return this.db.update(blogs).set({ ...d, updatedAt: new Date() }).where(eq(blogs.id, id)).returning(); }

  listFaqs() { return this.db.select().from(faqs).where(and(isNull(faqs.deletedAt), eq(faqs.isActive, true))).orderBy(asc(faqs.sortOrder)); }
  createFaq(d: typeof faqs.$inferInsert) { return this.db.insert(faqs).values(d).returning(); }
  updateFaq(id: string, d: Partial<typeof faqs.$inferInsert>) { return this.db.update(faqs).set({ ...d, updatedAt: new Date() }).where(eq(faqs.id, id)).returning(); }

  createContact(d: typeof contacts.$inferInsert) { return this.db.insert(contacts).values(d).returning(); }
  listContacts() { return this.db.select().from(contacts).orderBy(desc(contacts.createdAt)); }
}`);

w('cms/cms.service.ts', `import { Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { CmsRepository } from './cms.repository';

@Injectable()
export class CmsService {
  constructor(private readonly repo: CmsRepository) {}

  getHomepage() {
    return Promise.all([this.repo.listBanners(), this.repo.listHero(), this.repo.listHomepage()]);
  }

  async getHomepageData() {
    const [banners, hero, sections] = await this.getHomepage();
    return { banners, hero, sections };
  }

  listBlogs() { return this.repo.listBlogs(); }
  async getBlog(slug: string) {
    const [b] = await this.repo.findBlog(slug);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }
  async createBlog(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.title as string);
    const [b] = await this.repo.createBlog({ ...data, slug, publishedAt: data.isPublished ? new Date() : null } as never);
    return b;
  }
  async updateBlog(id: string, data: Record<string, unknown>) {
    const [b] = await this.repo.updateBlog(id, { ...data, publishedAt: data.isPublished ? new Date() : undefined } as never);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }

  listFaqs() { return this.repo.listFaqs(); }
  createBanner(d: Record<string, unknown>) { return this.repo.createBanner(d as never); }
  updateBanner(id: string, d: Record<string, unknown>) { return this.repo.updateBanner(id, d as never); }
  createHero(d: Record<string, unknown>) { return this.repo.createHero(d as never); }
  createFaq(d: Record<string, unknown>) { return this.repo.createFaq(d as never); }
  submitContact(d: Record<string, unknown>) { return this.repo.createContact(d as never); }
  listContacts() { return this.repo.listContacts(); }
}`);

w('cms/cms.controller.ts', `import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CmsService } from './cms.service';

@ApiTags('cms')
@Controller()
export class CmsController {
  constructor(private readonly cms: CmsService) {}

  @Public() @Get('homepage') homepage() { return this.cms.getHomepageData(); }
  @Public() @Get('blogs') blogs() { return this.cms.listBlogs(); }
  @Public() @Get('blogs/:slug') blog(@Param('slug') slug: string) { return this.cms.getBlog(slug); }
  @Public() @Get('faqs') faqs() { return this.cms.listFaqs(); }
  @Public() @Post('contact') contact(@Body() body: Record<string, unknown>) { return this.cms.submitContact(body); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Post('admin/banners') createBanner(@Body() body: Record<string, unknown>) { return this.cms.createBanner(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Patch('admin/banners/:id') updateBanner(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.cms.updateBanner(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Post('admin/blogs') createBlog(@Body() body: Record<string, unknown>) { return this.cms.createBlog(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:write') @Patch('admin/blogs/:id') updateBlog(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.cms.updateBlog(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('cms:read') @Get('admin/contacts') contacts() { return this.cms.listContacts(); }
}`);

w('cms/cms.module.ts', `import { Module } from '@nestjs/common';
import { CmsController } from './cms.controller';
import { CmsRepository } from './cms.repository';
import { CmsService } from './cms.service';
@Module({ controllers: [CmsController], providers: [CmsService, CmsRepository] })
export class CmsModule {}`);

// NOTIFICATIONS
w('notifications/notifications.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { createDatabase, notifications, userNotifications } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class NotificationsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listForUser(userId: string, limit = 50) { return this.db.select().from(userNotifications).where(eq(userNotifications.userId, userId)).orderBy(desc(userNotifications.createdAt)).limit(limit); }
  createForUser(d: typeof userNotifications.$inferInsert) { return this.db.insert(userNotifications).values(d).returning(); }
  markRead(id: string, userId: string) { return this.db.update(userNotifications).set({ isRead: true, readAt: new Date() }).where(and(eq(userNotifications.id, id), eq(userNotifications.userId, userId))); }
  createBroadcast(d: typeof notifications.$inferInsert) { return this.db.insert(notifications).values(d).returning(); }
}`);

w('notifications/notifications.service.ts', `import { Injectable } from '@nestjs/common';
import { NotificationsRepository } from './notifications.repository';

@Injectable()
export class NotificationsService {
  constructor(private readonly repo: NotificationsRepository) {}

  list(userId: string) { return this.repo.listForUser(userId); }
  async markRead(userId: string, id: string) { await this.repo.markRead(id, userId); return { message: 'Marked as read' }; }
  async send(userId: string, data: { title: string; message: string; type: string; linkUrl?: string }) {
    return this.repo.createForUser({ userId, ...data });
  }
  async broadcast(data: { title: string; message: string; type: string; linkUrl?: string }) {
    return this.repo.createBroadcast(data);
  }
}`);

w('notifications/notifications.controller.ts', `import { Controller, Get, Param, Patch, Post, Body } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get() list(@CurrentUser() user: JwtPayload) { return this.notifications.list(user.sub); }
  @Patch(':id/read') markRead(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.notifications.markRead(user.sub, id); }

  @AdminOnly() @RequirePermissions('notifications:write') @Post('admin/broadcast')
  broadcast(@Body() body: { title: string; message: string; type: string; linkUrl?: string }) { return this.notifications.broadcast(body); }
}`);

w('notifications/notifications.module.ts', `import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
@Module({ controllers: [NotificationsController], providers: [NotificationsService, NotificationsRepository], exports: [NotificationsService] })
export class NotificationsModule {}`);

// SUPPORT
w('support/support.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { createDatabase, supportTickets, ticketMessages } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SupportRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  createTicket(d: typeof supportTickets.$inferInsert) { return this.db.insert(supportTickets).values(d).returning(); }
  findTicket(id: string) { return this.db.select().from(supportTickets).where(eq(supportTickets.id, id)).limit(1); }
  listByUser(userId: string) { return this.db.select().from(supportTickets).where(eq(supportTickets.userId, userId)).orderBy(desc(supportTickets.createdAt)); }
  listAll() { return this.db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)); }
  updateTicket(id: string, d: Partial<typeof supportTickets.$inferInsert>) { return this.db.update(supportTickets).set({ ...d, updatedAt: new Date() }).where(eq(supportTickets.id, id)).returning(); }
  addMessage(d: typeof ticketMessages.$inferInsert) { return this.db.insert(ticketMessages).values(d).returning(); }
  getMessages(ticketId: string) { return this.db.select().from(ticketMessages).where(eq(ticketMessages.ticketId, ticketId)).orderBy(ticketMessages.createdAt); }
}`);

w('support/support.service.ts', `import { Injectable, NotFoundException } from '@nestjs/common';
import { SupportRepository } from './support.repository';

@Injectable()
export class SupportService {
  constructor(private readonly repo: SupportRepository) {}

  async createTicket(data: { userId?: string; email: string; subject: string; message: string }) {
    const ticketNumber = \`TKT-\${Date.now()}\`;
    const [ticket] = await this.repo.createTicket({ ticketNumber, userId: data.userId, email: data.email, subject: data.subject });
    await this.repo.addMessage({ ticketId: ticket!.id, senderType: data.userId ? 'user' : 'guest', senderId: data.userId, message: data.message });
    return ticket;
  }

  listUserTickets(userId: string) { return this.repo.listByUser(userId); }
  listAll() { return this.repo.listAll(); }

  async getTicket(id: string) {
    const [t] = await this.repo.findTicket(id);
    if (!t) throw new NotFoundException('Ticket not found');
    const messages = await this.repo.getMessages(id);
    return { ...t, messages };
  }

  async reply(ticketId: string, senderType: string, senderId: string | undefined, message: string) {
    return this.repo.addMessage({ ticketId, senderType, senderId, message });
  }

  async updateStatus(id: string, status: string) {
    const [t] = await this.repo.updateTicket(id, { status });
    if (!t) throw new NotFoundException('Ticket not found');
    return t;
  }
}`);

w('support/support.controller.ts', `import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { SupportService } from './support.service';
import { IsEmail, IsString } from 'class-validator';

class CreateTicketDto { @IsEmail() email!: string; @IsString() subject!: string; @IsString() message!: string; }

@ApiTags('support')
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Public() @Post('tickets') create(@Body() dto: CreateTicketDto, @CurrentUser() user?: JwtPayload) {
    return this.support.createTicket({ ...dto, userId: user?.sub });
  }

  @ApiBearerAuth() @Get('tickets') myTickets(@CurrentUser() user: JwtPayload) { return this.support.listUserTickets(user.sub); }
  @ApiBearerAuth() @Get('tickets/:id') get(@Param('id') id: string) { return this.support.getTicket(id); }
  @ApiBearerAuth() @Post('tickets/:id/messages') reply(@Param('id') id: string, @CurrentUser() user: JwtPayload, @Body() body: { message: string }) {
    return this.support.reply(id, 'user', user.sub, body.message);
  }

  @AdminOnly() @RequirePermissions('support:read') @Get('admin/tickets') listAll() { return this.support.listAll(); }
  @AdminOnly() @RequirePermissions('support:write') @Patch('admin/tickets/:id') update(@Param('id') id: string, @Body() body: { status: string }) { return this.support.updateStatus(id, body.status); }
}`);

w('support/support.module.ts', `import { Module } from '@nestjs/common';
import { SupportController } from './support.controller';
import { SupportRepository } from './support.repository';
import { SupportService } from './support.service';
@Module({ controllers: [SupportController], providers: [SupportService, SupportRepository] })
export class SupportModule {}`);

console.log('Part7:', created.length);
