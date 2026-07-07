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

// CART
w('cart/cart.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { cartItems, carts, createDatabase, productImages, productVariants, products } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CartRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByUser(userId: string) { return this.db.select().from(carts).where(eq(carts.userId, userId)).limit(1); }
  findByGuest(guestId: string) { return this.db.select().from(carts).where(eq(carts.guestId, guestId)).limit(1); }
  create(d: typeof carts.$inferInsert) { return this.db.insert(carts).values(d).returning(); }
  updateCart(id: string, d: Partial<typeof carts.$inferInsert>) { return this.db.update(carts).set({ ...d, updatedAt: new Date() }).where(eq(carts.id, id)); }

  getItems(cartId: string) {
    return this.db.select({ item: cartItems, variant: productVariants, product: products })
      .from(cartItems).innerJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id)).where(eq(cartItems.cartId, cartId));
  }

  findItem(cartId: string, variantId: string) { return this.db.select().from(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.variantId, variantId))).limit(1); }
  addItem(d: typeof cartItems.$inferInsert) { return this.db.insert(cartItems).values(d).returning(); }
  updateItem(id: string, qty: number) { return this.db.update(cartItems).set({ quantity: qty, updatedAt: new Date() }).where(eq(cartItems.id, id)); }
  removeItem(id: string) { return this.db.delete(cartItems).where(eq(cartItems.id, id)); }
  getProductImage(productId: string) { return this.db.select().from(productImages).where(eq(productImages.productId, productId)).limit(1); }
}`);

w('cart/cart.service.ts', `import { Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney } from '@repo/utils';
import { CartRepository } from './cart.repository';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class CartService {
  constructor(private readonly repo: CartRepository, private readonly inventory: InventoryService) {}

  private async resolveCart(userId?: string, guestId?: string) {
    if (userId) { const [c] = await this.repo.findByUser(userId); if (c) return c; const [n] = await this.repo.create({ userId }); return n!; }
    if (guestId) { const [c] = await this.repo.findByGuest(guestId); if (c) return c; const [n] = await this.repo.create({ guestId }); return n!; }
    throw new NotFoundException('Cart not found');
  }

  async getCart(userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const rows = await this.repo.getItems(cart.id);
    let subtotal = 0;
    const items = await Promise.all(rows.map(async (r) => {
      const price = parseMoney(r.variant.price);
      subtotal += price * r.item.quantity;
      const [img] = await this.repo.getProductImage(r.product.id);
      return { id: r.item.id, variantId: r.variant.id, productName: r.product.name, variantAttributes: r.variant.attributes as Record<string, string>, price: r.variant.price, quantity: r.item.quantity, imageUrl: img?.url ?? null };
    }));
    return { id: cart.id, items, subtotal: roundMoney(subtotal).toFixed(2), itemCount: items.reduce((s, i) => s + i.quantity, 0) };
  }

  async addItem(variantId: string, quantity: number, userId?: string, guestId?: string) {
    const cart = await this.resolveCart(userId, guestId);
    const [existing] = await this.repo.findItem(cart.id, variantId);
    if (existing) await this.repo.updateItem(existing.id, existing.quantity + quantity);
    else await this.repo.addItem({ cartId: cart.id, variantId, quantity });
    return this.getCart(userId, guestId);
  }

  async updateItem(itemId: string, quantity: number, userId?: string, guestId?: string) {
    await this.repo.updateItem(itemId, quantity);
    return this.getCart(userId, guestId);
  }

  async removeItem(itemId: string, userId?: string, guestId?: string) {
    await this.repo.removeItem(itemId);
    return this.getCart(userId, guestId);
  }

  async mergeCart(userId: string, guestId: string) {
    const [guestCart] = await this.repo.findByGuest(guestId);
    if (!guestCart) return this.getCart(userId);
    const userCart = await this.resolveCart(userId);
    const guestItems = await this.repo.getItems(guestCart.id);
    for (const row of guestItems) {
      const [existing] = await this.repo.findItem(userCart.id, row.item.variantId);
      if (existing) await this.repo.updateItem(existing.id, existing.quantity + row.item.quantity);
      else await this.repo.addItem({ cartId: userCart.id, variantId: row.item.variantId, quantity: row.item.quantity });
    }
    return this.getCart(userId);
  }
}`);

w('cart/cart.controller.ts', `import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { CartService } from './cart.service';
import { IsInt, IsString, IsUUID, Min } from 'class-validator';

class AddCartDto { @IsUUID() variantId!: string; @IsInt() @Min(1) quantity!: number; }
class UpdateCartDto { @IsInt() @Min(1) quantity!: number; }
class MergeCartDto { @IsString() guestId!: string; }

@ApiTags('cart')
@Controller('cart')
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Public() @Get() get(@CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.getCart(user?.sub, guestId); }
  @Public() @Post('items') add(@Body() dto: AddCartDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.addItem(dto.variantId, dto.quantity, user?.sub, guestId); }
  @Public() @Patch('items/:id') update(@Param('id') id: string, @Body() dto: UpdateCartDto, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.updateItem(id, dto.quantity, user?.sub, guestId); }
  @Public() @Delete('items/:id') remove(@Param('id') id: string, @CurrentUser() user?: JwtPayload, @GuestId() guestId?: string) { return this.cart.removeItem(id, user?.sub, guestId); }
  @ApiBearerAuth() @Post('merge') merge(@CurrentUser() user: JwtPayload, @Body() dto: MergeCartDto) { return this.cart.mergeCart(user.sub, dto.guestId); }
}`);

w('cart/cart.module.ts', `import { Module } from '@nestjs/common';
import { CartController } from './cart.controller';
import { CartRepository } from './cart.repository';
import { CartService } from './cart.service';
import { InventoryModule } from '../inventory/inventory.module';
@Module({ imports: [InventoryModule], controllers: [CartController], providers: [CartService, CartRepository], exports: [CartService] })
export class CartModule {}`);

// WISHLIST
w('wishlist/wishlist.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { createDatabase, productVariants, products, wishlistItems, wishlists } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class WishlistRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByUser(userId: string) { return this.db.select().from(wishlists).where(eq(wishlists.userId, userId)).limit(1); }
  create(userId: string) { return this.db.insert(wishlists).values({ userId }).returning(); }
  getItems(wishlistId: string) {
    return this.db.select({ item: wishlistItems, variant: productVariants, product: products })
      .from(wishlistItems).innerJoin(productVariants, eq(wishlistItems.variantId, productVariants.id))
      .innerJoin(products, eq(productVariants.productId, products.id)).where(eq(wishlistItems.wishlistId, wishlistId));
  }
  findItem(wishlistId: string, variantId: string) { return this.db.select().from(wishlistItems).where(and(eq(wishlistItems.wishlistId, wishlistId), eq(wishlistItems.variantId, variantId))).limit(1); }
  addItem(d: typeof wishlistItems.$inferInsert) { return this.db.insert(wishlistItems).values(d).returning(); }
  removeItem(id: string) { return this.db.delete(wishlistItems).where(eq(wishlistItems.id, id)); }
}`);

w('wishlist/wishlist.service.ts', `import { Injectable } from '@nestjs/common';
import { WishlistRepository } from './wishlist.repository';

@Injectable()
export class WishlistService {
  constructor(private readonly repo: WishlistRepository) {}

  private async getWishlist(userId: string) {
    const [w] = await this.repo.findByUser(userId);
    if (w) return w;
    const [n] = await this.repo.create(userId);
    return n!;
  }

  async list(userId: string) {
    const w = await this.getWishlist(userId);
    const rows = await this.repo.getItems(w.id);
    return rows.map((r) => ({ id: r.item.id, variantId: r.variant.id, productName: r.product.name, price: r.variant.price, attributes: r.variant.attributes }));
  }

  async add(userId: string, variantId: string) {
    const w = await this.getWishlist(userId);
    const [existing] = await this.repo.findItem(w.id, variantId);
    if (!existing) await this.repo.addItem({ wishlistId: w.id, variantId });
    return this.list(userId);
  }

  async remove(userId: string, itemId: string) {
    await this.repo.removeItem(itemId);
    return this.list(userId);
  }
}`);

w('wishlist/wishlist.controller.ts', `import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { WishlistService } from './wishlist.service';
import { IsUUID } from 'class-validator';

class AddWishlistDto { @IsUUID() variantId!: string; }

@ApiTags('wishlist')
@ApiBearerAuth()
@Controller('wishlist')
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}
  @Get() list(@CurrentUser() user: JwtPayload) { return this.wishlist.list(user.sub); }
  @Post('items') add(@CurrentUser() user: JwtPayload, @Body() dto: AddWishlistDto) { return this.wishlist.add(user.sub, dto.variantId); }
  @Delete('items/:id') remove(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.wishlist.remove(user.sub, id); }
}`);

w('wishlist/wishlist.module.ts', `import { Module } from '@nestjs/common';
import { WishlistController } from './wishlist.controller';
import { WishlistRepository } from './wishlist.repository';
import { WishlistService } from './wishlist.service';
@Module({ controllers: [WishlistController], providers: [WishlistService, WishlistRepository] })
export class WishlistModule {}`);

// PRICING
w('pricing/pricing.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { couponUsage, coupons, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class PricingRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByCode(code: string) {
    const now = new Date();
    return this.db.select().from(coupons).where(and(eq(coupons.code, code.toUpperCase()), eq(coupons.isActive, true), isNull(coupons.deletedAt),
      or(sql\`\${coupons.startsAt} IS NULL\`, lt(coupons.startsAt, now)), or(sql\`\${coupons.expiresAt} IS NULL\`, gt(coupons.expiresAt, now)))).limit(1);
  }
  list() { return this.db.select().from(coupons).where(isNull(coupons.deletedAt)); }
  create(d: typeof coupons.$inferInsert) { return this.db.insert(coupons).values(d).returning(); }
  update(id: string, d: Partial<typeof coupons.$inferInsert>) { return this.db.update(coupons).set({ ...d, updatedAt: new Date() }).where(eq(coupons.id, id)).returning(); }
  incrementUsage(id: string) { return this.db.update(coupons).set({ usageCount: sql\`\${coupons.usageCount} + 1\` }).where(eq(coupons.id, id)); }
  countUserUsage(couponId: string, userId: string) { return this.db.select({ count: sql<number>\`count(*)\` }).from(couponUsage).where(and(eq(couponUsage.couponId, couponId), eq(couponUsage.userId, userId))); }
  recordUsage(d: typeof couponUsage.$inferInsert) { return this.db.insert(couponUsage).values(d); }
}`);

w('pricing/pricing.service.ts', `import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney } from '@repo/utils';
import { PricingRepository } from './pricing.repository';

@Injectable()
export class PricingService {
  constructor(private readonly repo: PricingRepository) {}

  calculateDiscount(coupon: { type: string; value: string; maxDiscount?: string | null }, subtotal: number) {
    const value = parseMoney(coupon.value);
    let discount = coupon.type === 'percentage' ? roundMoney(subtotal * value / 100) : value;
    if (coupon.maxDiscount) discount = Math.min(discount, parseMoney(coupon.maxDiscount));
    return Math.min(discount, subtotal);
  }

  async validateCoupon(code: string, subtotal: number, userId?: string) {
    const [coupon] = await this.repo.findByCode(code);
    if (!coupon) throw new NotFoundException('Coupon not found');
    if (coupon.minOrderAmount && subtotal < parseMoney(coupon.minOrderAmount)) throw new BadRequestException('Minimum order amount not met');
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) throw new BadRequestException('Coupon usage limit reached');
    if (userId && coupon.perUserLimit) {
      const [{ count }] = await this.repo.countUserUsage(coupon.id, userId);
      if (Number(count) >= coupon.perUserLimit) throw new BadRequestException('Coupon already used');
    }
    const discount = this.calculateDiscount(coupon, subtotal);
    return { code: coupon.code, discount: discount.toFixed(2), type: coupon.type };
  }

  async applyCoupon(code: string, subtotal: number, userId: string) {
    const result = await this.validateCoupon(code, subtotal, userId);
    const [coupon] = await this.repo.findByCode(code);
    return { ...result, couponId: coupon!.id };
  }

  listCoupons() { return this.repo.list(); }
  async createCoupon(data: Record<string, unknown>) {
    const [c] = await this.repo.create({ ...data, code: (data.code as string).toUpperCase() } as never);
    return c;
  }
  async updateCoupon(id: string, data: Record<string, unknown>) {
    const [c] = await this.repo.update(id, data as never);
    if (!c) throw new NotFoundException('Coupon not found');
    return c;
  }
}`);

w('pricing/pricing.controller.ts', `import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { PricingService } from './pricing.service';
import { IsNumber, IsString } from 'class-validator';

class ValidateCouponDto { @IsString() code!: string; @IsNumber() subtotal!: number; }

@ApiTags('pricing')
@Controller()
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Public() @Post('coupons/validate') validate(@Body() dto: ValidateCouponDto, @CurrentUser() user?: JwtPayload) {
    return this.pricing.validateCoupon(dto.code, dto.subtotal, user?.sub);
  }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:read') @Get('admin/coupons') list() { return this.pricing.listCoupons(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write') @Post('admin/coupons') create(@Body() body: Record<string, unknown>) { return this.pricing.createCoupon(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('pricing:write') @Patch('admin/coupons/:id') update(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.pricing.updateCoupon(id, body); }
}`);

w('pricing/pricing.module.ts', `import { Module } from '@nestjs/common';
import { PricingController } from './pricing.controller';
import { PricingRepository } from './pricing.repository';
import { PricingService } from './pricing.service';
@Module({ controllers: [PricingController], providers: [PricingService, PricingRepository], exports: [PricingService] })
export class PricingModule {}`);

console.log('Part3:', created.length);
