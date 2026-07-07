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

// ORDERS
w('orders/orders.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { createDatabase, orderItems, orders, productVariants, products } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class OrdersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof orders.$inferInsert) { return this.db.insert(orders).values(d).returning(); }
  addItems(items: (typeof orderItems.$inferInsert)[]) { return this.db.insert(orderItems).values(items).returning(); }
  findById(id: string) { return this.db.select().from(orders).where(eq(orders.id, id)).limit(1); }
  findByNumber(num: string) { return this.db.select().from(orders).where(eq(orders.orderNumber, num)).limit(1); }
  findByIdempotency(key: string) { return this.db.select().from(orders).where(eq(orders.idempotencyKey, key)).limit(1); }
  listByUser(userId: string, limit: number, offset: number) { return this.db.select().from(orders).where(eq(orders.userId, userId)).orderBy(desc(orders.createdAt)).limit(limit).offset(offset); }
  listAll(limit: number, offset: number) { return this.db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limit).offset(offset); }
  getItems(orderId: string) { return this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId)); }
  update(id: string, d: Partial<typeof orders.$inferInsert>) { return this.db.update(orders).set({ ...d, updatedAt: new Date() }).where(eq(orders.id, id)).returning(); }
  getVariant(id: string) { return this.db.select({ variant: productVariants, product: products }).from(productVariants).innerJoin(products, eq(productVariants.productId, products.id)).where(eq(productVariants.id, id)).limit(1); }
  countOrders() { return this.db.select().from(orders); }
}`);

w('orders/orders.service.ts', `import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { calculateOrderTotals, parseMoney, roundMoney } from '@repo/utils';
import { generateOrderNumber } from '@repo/utils';
import { OrdersRepository } from './orders.repository';
import { CartService } from '../cart/cart.service';
import { PricingService } from '../pricing/pricing.service';
import { InventoryService } from '../inventory/inventory.service';

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly cart: CartService,
    private readonly pricing: PricingService,
    private readonly inventory: InventoryService,
  ) {}

  async validateCheckout(userId: string | undefined, guestId: string | undefined, input: { shippingAddress: Record<string, unknown>; couponCode?: string }) {
    const cart = await this.cart.getCart(userId, guestId);
    if (!cart.items.length) throw new BadRequestException('Cart is empty');
    let discount = 0;
    let couponId: string | undefined;
    if (input.couponCode && userId) {
      const applied = await this.pricing.applyCoupon(input.couponCode, parseMoney(cart.subtotal), userId);
      discount = parseMoney(applied.discount);
      couponId = applied.couponId;
    }
    const items = cart.items.map((i) => ({ price: parseMoney(i.price), quantity: i.quantity, gstRate: 18 }));
    const totals = calculateOrderTotals(items, discount, 0, false);
    for (const item of cart.items) await this.inventory.getStock(item.variantId);
    return { cart, totals, discount: discount.toFixed(2), couponId, shippingAddress: input.shippingAddress, valid: true };
  }

  async createOrder(userId: string, input: { shippingAddress: Record<string, unknown>; billingAddress?: Record<string, unknown>; couponCode?: string; idempotencyKey: string; notes?: string }) {
    const [existing] = await this.repo.findByIdempotency(input.idempotencyKey);
    if (existing) return this.getOrderDetail(existing.id, userId);

    const validation = await this.validateCheckout(userId, undefined, { shippingAddress: input.shippingAddress, couponCode: input.couponCode });
    const cart = validation.cart;
    const allOrders = await this.repo.countOrders();
    const orderNumber = generateOrderNumber(allOrders.length + 1);

    for (const item of cart.items) await this.inventory.reserveStock(item.variantId, item.quantity);

    const [order] = await this.repo.create({
      orderNumber, userId, status: 'pending', paymentStatus: 'pending', fulfillmentStatus: 'unfulfilled',
      subtotal: validation.totals.subtotal.toFixed(2), discountAmount: validation.discount,
      shippingAmount: '0', taxAmount: validation.totals.totalTax.toFixed(2),
      cgst: validation.totals.cgst.toFixed(2), sgst: validation.totals.sgst.toFixed(2), igst: validation.totals.igst.toFixed(2),
      totalAmount: validation.totals.total.toFixed(2), shippingAddress: input.shippingAddress,
      billingAddress: input.billingAddress ?? input.shippingAddress, couponId: validation.couponId,
      idempotencyKey: input.idempotencyKey, notes: input.notes,
    } as never);

    const orderItemsData = [];
    for (const item of cart.items) {
      const [v] = await this.repo.getVariant(item.variantId);
      orderItemsData.push({
        orderId: order!.id, variantId: item.variantId, productName: v!.product.name,
        variantSku: v!.variant.sku, variantAttributes: v!.variant.attributes,
        quantity: item.quantity, unitPrice: item.price, totalPrice: roundMoney(parseMoney(item.price) * item.quantity).toFixed(2),
        gstRate: v!.product.gstRate ?? '18.00', hsnCode: v!.product.hsnCode,
      });
    }
    await this.repo.addItems(orderItemsData as never);
    return this.getOrderDetail(order!.id, userId);
  }

  async listOrders(userId: string, page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    const rows = await this.repo.listByUser(userId, limit, offset);
    return rows.map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status, paymentStatus: o.paymentStatus, totalAmount: o.totalAmount, createdAt: o.createdAt }));
  }

  async getOrderDetail(id: string, userId?: string) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    if (userId && order.userId !== userId) throw new NotFoundException('Order not found');
    const items = await this.repo.getItems(id);
    return { ...order, items };
  }

  async listAllOrders(page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    return this.repo.listAll(limit, offset);
  }
}`);

w('orders/orders.controller.ts', `import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser, GuestId } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { OrdersService } from './orders.service';
import { IsObject, IsOptional, IsString, IsUUID } from 'class-validator';

class CheckoutValidateDto { @IsObject() shippingAddress!: Record<string, unknown>; @IsOptional() @IsString() couponCode?: string; }
class CreateOrderDto extends CheckoutValidateDto {
  @IsOptional() @IsObject() billingAddress?: Record<string, unknown>;
  @IsUUID() idempotencyKey!: string; @IsOptional() @IsString() notes?: string;
}

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('checkout/validate') validate(@CurrentUser() user: JwtPayload, @GuestId() guestId: string | undefined, @Body() dto: CheckoutValidateDto) {
    return this.orders.validateCheckout(user?.sub, guestId, dto);
  }
  @Post() create(@CurrentUser() user: JwtPayload, @Body() dto: CreateOrderDto) { return this.orders.createOrder(user.sub, dto); }
  @Get() list(@CurrentUser() user: JwtPayload, @Query('page') page?: number) { return this.orders.listOrders(user.sub, page); }
  @Get(':id') detail(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.orders.getOrderDetail(id, user.sub); }
}

@ApiTags('orders-admin')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/orders')
export class OrdersAdminController {
  constructor(private readonly orders: OrdersService) {}
  @RequirePermissions('orders:read') @Get() list(@Query('page') page?: number) { return this.orders.listAllOrders(page); }
  @RequirePermissions('orders:read') @Get(':id') detail(@Param('id') id: string) { return this.orders.getOrderDetail(id); }
}`);

w('orders/orders.module.ts', `import { Module } from '@nestjs/common';
import { OrdersController, OrdersAdminController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { CartModule } from '../cart/cart.module';
import { PricingModule } from '../pricing/pricing.module';
import { InventoryModule } from '../inventory/inventory.module';
@Module({ imports: [CartModule, PricingModule, InventoryModule], controllers: [OrdersController, OrdersAdminController], providers: [OrdersService, OrdersRepository], exports: [OrdersService, OrdersRepository] })
export class OrdersModule {}`);

console.log('Part4 orders:', created.length);
