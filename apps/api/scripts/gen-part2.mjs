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

// CATALOG
w('catalog/catalog.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, isNull, lte, sql } from 'drizzle-orm';
import { brands, categories, createDatabase, productImages, productVariants, products, subcategories } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CatalogRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listCategories() { return this.db.select().from(categories).where(and(isNull(categories.deletedAt), eq(categories.isActive, true))).orderBy(asc(categories.sortOrder)); }
  findCategory(id: string) { return this.db.select().from(categories).where(and(eq(categories.id, id), isNull(categories.deletedAt))).limit(1); }
  findCategoryBySlug(slug: string) { return this.db.select().from(categories).where(and(eq(categories.slug, slug), isNull(categories.deletedAt))).limit(1); }
  createCategory(d: typeof categories.$inferInsert) { return this.db.insert(categories).values(d).returning(); }
  updateCategory(id: string, d: Partial<typeof categories.$inferInsert>) { return this.db.update(categories).set({ ...d, updatedAt: new Date() }).where(eq(categories.id, id)).returning(); }
  softDeleteCategory(id: string) { return this.db.update(categories).set({ deletedAt: new Date() }).where(eq(categories.id, id)); }

  listBrands() { return this.db.select().from(brands).where(and(isNull(brands.deletedAt), eq(brands.isActive, true))); }
  findBrand(id: string) { return this.db.select().from(brands).where(and(eq(brands.id, id), isNull(brands.deletedAt))).limit(1); }
  createBrand(d: typeof brands.$inferInsert) { return this.db.insert(brands).values(d).returning(); }
  updateBrand(id: string, d: Partial<typeof brands.$inferInsert>) { return this.db.update(brands).set({ ...d, updatedAt: new Date() }).where(eq(brands.id, id)).returning(); }
  softDeleteBrand(id: string) { return this.db.update(brands).set({ deletedAt: new Date() }).where(eq(brands.id, id)); }

  listProducts(filters: { categoryId?: string; brandId?: string; minPrice?: number; maxPrice?: number; q?: string; sort?: string; limit: number; offset: number }) {
    const conds = [isNull(products.deletedAt), eq(products.isActive, true)];
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.minPrice !== undefined) conds.push(gte(products.basePrice, String(filters.minPrice)));
    if (filters.maxPrice !== undefined) conds.push(lte(products.basePrice, String(filters.maxPrice)));
    if (filters.q) conds.push(ilike(products.name, \`%\${filters.q}%\`));
    const order = filters.sort === 'price_asc' ? asc(products.basePrice) : filters.sort === 'price_desc' ? desc(products.basePrice) : desc(products.createdAt);
    return this.db.select().from(products).where(and(...conds)).orderBy(order).limit(filters.limit).offset(filters.offset);
  }

  countProducts(filters: { categoryId?: string; brandId?: string; q?: string }) {
    const conds = [isNull(products.deletedAt), eq(products.isActive, true)];
    if (filters.categoryId) conds.push(eq(products.categoryId, filters.categoryId));
    if (filters.brandId) conds.push(eq(products.brandId, filters.brandId));
    if (filters.q) conds.push(ilike(products.name, \`%\${filters.q}%\`));
    return this.db.select({ count: sql<number>\`count(*)\` }).from(products).where(and(...conds));
  }

  findProduct(id: string) { return this.db.select().from(products).where(and(eq(products.id, id), isNull(products.deletedAt))).limit(1); }
  findProductBySlug(slug: string) { return this.db.select().from(products).where(and(eq(products.slug, slug), isNull(products.deletedAt))).limit(1); }
  createProduct(d: typeof products.$inferInsert) { return this.db.insert(products).values(d).returning(); }
  updateProduct(id: string, d: Partial<typeof products.$inferInsert>) { return this.db.update(products).set({ ...d, updatedAt: new Date() }).where(eq(products.id, id)).returning(); }
  softDeleteProduct(id: string) { return this.db.update(products).set({ deletedAt: new Date() }).where(eq(products.id, id)); }

  getVariants(productId: string) { return this.db.select().from(productVariants).where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt))); }
  getImages(productId: string) { return this.db.select().from(productImages).where(eq(productImages.productId, productId)).orderBy(asc(productImages.sortOrder)); }
  createVariant(d: typeof productVariants.$inferInsert) { return this.db.insert(productVariants).values(d).returning(); }
  createImage(d: typeof productImages.$inferInsert) { return this.db.insert(productImages).values(d).returning(); }
  incrementViewCount(id: string) { return this.db.update(products).set({ viewCount: sql\`\${products.viewCount} + 1\` }).where(eq(products.id, id)); }
}`);

w('catalog/catalog.service.ts', `import { Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { CatalogRepository } from './catalog.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL, QUEUE_NAMES } from '../../common/constants';
import { QueueService } from '../../queue/queue.module';

@Injectable()
export class CatalogService {
  constructor(private readonly repo: CatalogRepository, private readonly redis: RedisService, private readonly queue: QueueService) {}

  listCategories() { return this.repo.listCategories(); }
  async createCategory(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    const [c] = await this.repo.createCategory({ ...data, slug } as never);
    await this.redis.del('catalog:categories');
    return c;
  }
  async updateCategory(id: string, data: Record<string, unknown>) {
    const [c] = await this.repo.updateCategory(id, data as never);
    if (!c) throw new NotFoundException('Category not found');
    await this.redis.del('catalog:categories');
    return c;
  }
  async deleteCategory(id: string) { await this.repo.softDeleteCategory(id); return { message: 'Deleted' }; }

  listBrands() { return this.repo.listBrands(); }
  async createBrand(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    return (await this.repo.createBrand({ ...data, slug } as never))[0];
  }
  async updateBrand(id: string, data: Record<string, unknown>) {
    const [b] = await this.repo.updateBrand(id, data as never);
    if (!b) throw new NotFoundException('Brand not found');
    return b;
  }
  async deleteBrand(id: string) { await this.repo.softDeleteBrand(id); return { message: 'Deleted' }; }

  async listProducts(query: { category?: string; brand?: string; minPrice?: number; maxPrice?: number; q?: string; sort?: string; page?: number; limit?: number }) {
    const limit = query.limit ?? 20;
    const page = query.page ?? 1;
    const offset = (page - 1) * limit;
    let categoryId: string | undefined;
    let brandId: string | undefined;
    if (query.category) { const [c] = await this.repo.findCategoryBySlug(query.category); categoryId = c?.id; }
    if (query.brand) { const [b] = await this.repo.listBrands(); brandId = b.find((x) => x.slug === query.brand)?.id; }
    const items = await this.repo.listProducts({ categoryId, brandId, minPrice: query.minPrice, maxPrice: query.maxPrice, q: query.q, sort: query.sort, limit, offset });
    const [{ count }] = await this.repo.countProducts({ categoryId, brandId, q: query.q });
    return { data: items, meta: { page, limit, total: Number(count) } };
  }

  async getProduct(slugOrId: string) {
    let [product] = await this.repo.findProductBySlug(slugOrId);
    if (!product) [product] = await this.repo.findProduct(slugOrId);
    if (!product) throw new NotFoundException('Product not found');
    await this.repo.incrementViewCount(product.id);
    const variants = await this.repo.getVariants(product.id);
    const images = await this.repo.getImages(product.id);
    return { ...product, variants, images };
  }

  async createProduct(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    const [p] = await this.repo.createProduct({ ...data, slug } as never);
    await this.queue.addJob(QUEUE_NAMES.SEARCH_SYNC, 'product', { productId: p!.id, action: 'upsert' });
    return p;
  }
  async updateProduct(id: string, data: Record<string, unknown>) {
    const [p] = await this.repo.updateProduct(id, data as never);
    if (!p) throw new NotFoundException('Product not found');
    await this.queue.addJob(QUEUE_NAMES.SEARCH_SYNC, 'product', { productId: id, action: 'upsert' });
    return p;
  }
  async deleteProduct(id: string) {
    await this.repo.softDeleteProduct(id);
    await this.queue.addJob(QUEUE_NAMES.SEARCH_SYNC, 'product', { productId: id, action: 'delete' });
    return { message: 'Deleted' };
  }
}`);

w('catalog/catalog.controller.ts', `import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CatalogService } from './catalog.service';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() @Get('categories') listCategories() { return this.catalog.listCategories(); }
  @Public() @Get('brands') listBrands() { return this.catalog.listBrands(); }
  @Public() @Get('products') listProducts(@Query() q: PaginationQueryDto & { category?: string; brand?: string; minPrice?: number; maxPrice?: number; sort?: string }) {
    return this.catalog.listProducts(q);
  }
  @Public() @Get('products/:slugOrId') getProduct(@Param('slugOrId') slugOrId: string) { return this.catalog.getProduct(slugOrId); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/categories') createCategory(@Body() body: Record<string, unknown>) { return this.catalog.createCategory(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/categories/:id') updateCategory(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateCategory(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/categories/:id') deleteCategory(@Param('id') id: string) { return this.catalog.deleteCategory(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/brands') createBrand(@Body() body: Record<string, unknown>) { return this.catalog.createBrand(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/brands/:id') updateBrand(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateBrand(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/brands/:id') deleteBrand(@Param('id') id: string) { return this.catalog.deleteBrand(id); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Post('admin/products') createProduct(@Body() body: Record<string, unknown>) { return this.catalog.createProduct(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Patch('admin/products/:id') updateProduct(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.catalog.updateProduct(id, body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('catalog:write')
  @Delete('admin/products/:id') deleteProduct(@Param('id') id: string) { return this.catalog.deleteProduct(id); }
}`);

w('catalog/catalog.module.ts', `import { Module } from '@nestjs/common';
import { CatalogController } from './catalog.controller';
import { CatalogRepository } from './catalog.repository';
import { CatalogService } from './catalog.service';
@Module({ controllers: [CatalogController], providers: [CatalogService, CatalogRepository], exports: [CatalogService, CatalogRepository] })
export class CatalogModule {}`);

// INVENTORY
w('inventory/inventory.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { createDatabase, inventory, stockHistory } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class InventoryRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByVariant(variantId: string) { return this.db.select().from(inventory).where(eq(inventory.variantId, variantId)).limit(1); }
  listAll() { return this.db.select().from(inventory); }
  create(d: typeof inventory.$inferInsert) { return this.db.insert(inventory).values(d).returning(); }
  update(id: string, d: Partial<typeof inventory.$inferInsert>) { return this.db.update(inventory).set(d).where(eq(inventory.id, id)).returning(); }
  addHistory(d: typeof stockHistory.$inferInsert) { return this.db.insert(stockHistory).values(d).returning(); }
  getHistory(variantId: string, limit = 50) { return this.db.select().from(stockHistory).where(eq(stockHistory.variantId, variantId)).orderBy(desc(stockHistory.createdAt)).limit(limit); }
}`);

w('inventory/inventory.service.ts', `import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InventoryRepository } from './inventory.repository';

@Injectable()
export class InventoryService {
  constructor(private readonly repo: InventoryRepository) {}

  async getStock(variantId: string) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    return { ...row, available: row.quantity - row.reservedQuantity };
  }

  async adjustStock(variantId: string, change: number, changeType: string, notes?: string, createdBy?: string) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const before = row.quantity;
    const after = before + change;
    if (after < 0) throw new BadRequestException('Insufficient stock');
    await this.repo.update(row.id, { quantity: after, version: row.version + 1, updatedAt: new Date() });
    await this.repo.addHistory({ variantId, changeType, quantityChange: change, quantityBefore: before, quantityAfter: after, notes, createdBy });
    return { variantId, quantity: after, available: after - row.reservedQuantity };
  }

  async reserveStock(variantId: string, qty: number) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const available = row.quantity - row.reservedQuantity;
    if (available < qty) throw new BadRequestException('Insufficient stock');
    await this.repo.update(row.id, { reservedQuantity: row.reservedQuantity + qty, version: row.version + 1, updatedAt: new Date() });
    return true;
  }

  async releaseStock(variantId: string, qty: number) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) return;
    await this.repo.update(row.id, { reservedQuantity: Math.max(0, row.reservedQuantity - qty), version: row.version + 1, updatedAt: new Date() });
  }

  async commitStock(variantId: string, qty: number, referenceId?: string) {
    const [row] = await this.repo.findByVariant(variantId);
    if (!row) throw new NotFoundException('Inventory not found');
    const before = row.quantity;
    const after = before - qty;
    await this.repo.update(row.id, { quantity: after, reservedQuantity: Math.max(0, row.reservedQuantity - qty), version: row.version + 1, updatedAt: new Date() });
    await this.repo.addHistory({ variantId, changeType: 'sale', quantityChange: -qty, quantityBefore: before, quantityAfter: after, referenceType: 'order', referenceId });
  }

  listAll() { return this.repo.listAll(); }
  getHistory(variantId: string) { return this.repo.getHistory(variantId); }
}`);

w('inventory/inventory.controller.ts', `import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { InventoryService } from './inventory.service';
import { IsInt, IsOptional, IsString } from 'class-validator';

class AdjustStockDto { @IsInt() change!: number; @IsString() changeType!: string; @IsOptional() @IsString() notes?: string; }

@ApiTags('inventory')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @RequirePermissions('inventory:read') @Get() list() { return this.inventory.listAll(); }
  @RequirePermissions('inventory:read') @Get(':variantId') get(@Param('variantId') variantId: string) { return this.inventory.getStock(variantId); }
  @RequirePermissions('inventory:read') @Get(':variantId/history') history(@Param('variantId') variantId: string) { return this.inventory.getHistory(variantId); }
  @RequirePermissions('inventory:write') @Patch(':variantId') adjust(@Param('variantId') variantId: string, @Body() dto: AdjustStockDto, @CurrentUser() user: JwtPayload) {
    return this.inventory.adjustStock(variantId, dto.change, dto.changeType, dto.notes, user.sub);
  }
}`);

w('inventory/inventory.module.ts', `import { Module } from '@nestjs/common';
import { InventoryController } from './inventory.controller';
import { InventoryRepository } from './inventory.repository';
import { InventoryService } from './inventory.service';
@Module({ controllers: [InventoryController], providers: [InventoryService, InventoryRepository], exports: [InventoryService] })
export class InventoryModule {}`);

console.log('Part2:', created.length, 'files');
