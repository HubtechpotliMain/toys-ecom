import { describe, expect, it, beforeEach } from 'vitest';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { WarehouseService } from '../src/modules/wms/warehouse/warehouse.service';

/**
 * Default-warehouse invariants, over a fake that reproduces the one Postgres
 * behaviour the service relies on: the partial unique index
 * `uq_warehouses_single_default` (migration 0074) refuses a second row with
 * is_default = true. The service must never rely on the index alone — it
 * clears the previous default in the same transaction — but if it ever did
 * write two, the fake throws exactly like Postgres would.
 */

interface Row {
  id: string;
  code: string;
  name: string;
  status: string;
  isActive: boolean;
  isDefault: boolean;
  priority: number;
  deletedAt: Date | null;
}

const uniqueViolation = () =>
  Object.assign(new Error('Failed query'), {
    cause: Object.assign(new Error('duplicate key'), { code: '23505', constraint_name: 'uq_warehouses_single_default' }),
  });

class FakeRepo {
  rows: Row[] = [];
  txDepth = 0;
  private assertSingleDefault() {
    const defaults = this.rows.filter((r) => r.isDefault && !r.deletedAt);
    if (defaults.length > 1) throw uniqueViolation();
  }
  async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    // Snapshot so a thrown error rolls back, like a real transaction.
    const snapshot = this.rows.map((r) => ({ ...r }));
    this.txDepth += 1;
    try {
      return await fn({ tx: true });
    } catch (e) {
      this.rows = snapshot;
      throw e;
    } finally {
      this.txDepth -= 1;
    }
  }
  async findById(id: string) {
    return this.rows.filter((r) => r.id === id && !r.deletedAt);
  }
  async findByIdForUpdate(id: string, tx: unknown) {
    if (!tx) throw new Error('row lock outside a transaction');
    return this.findById(id);
  }
  async findByCode(code: string) {
    return this.rows.filter((r) => r.code === code);
  }
  async findDefault() {
    return this.rows.filter((r) => r.isDefault && !r.deletedAt);
  }
  async create(data: Partial<Row>) {
    const row: Row = {
      id: `w-${this.rows.length + 1}`,
      code: data.code!,
      name: data.name!,
      status: data.status ?? 'active',
      isActive: data.isActive ?? true,
      isDefault: data.isDefault ?? false,
      priority: data.priority ?? 0,
      deletedAt: null,
    };
    this.rows.push(row);
    this.assertSingleDefault();
    return [row];
  }
  async update(id: string, data: Partial<Row>) {
    const row = this.rows.find((r) => r.id === id)!;
    Object.assign(row, data);
    this.assertSingleDefault();
    return [row];
  }
  async clearDefaultFlag(exceptId?: string, tx?: unknown) {
    if (this.txDepth === 0 && !tx) throw new Error('clearDefaultFlag outside a transaction');
    for (const r of this.rows) if (r.isDefault && r.id !== exceptId) r.isDefault = false;
  }
}

describe('WarehouseService — single default', () => {
  let repo: FakeRepo;
  let svc: WarehouseService;

  beforeEach(async () => {
    repo = new FakeRepo();
    svc = new WarehouseService(repo as never);
    // Production state at audit time: only the seeded Mumbai warehouse.
    await repo.create({ code: 'WH-MUM', name: 'Mumbai Fulfillment Center', isDefault: true });
  });

  it('a new warehouse marked default replaces the previous default in one transaction', async () => {
    const created = await svc.create({ code: 'wh-del', name: 'Delhi Hub', isDefault: true });
    expect(created!.code).toBe('WH-DEL');
    expect(repo.rows.filter((r) => r.isDefault).map((r) => r.code)).toEqual(['WH-DEL']);
  });

  it('set-default moves the flag and leaves exactly one default', async () => {
    const [delhi] = await repo.create({ code: 'WH-DEL', name: 'Delhi Hub' });
    await svc.setDefault(delhi!.id);
    expect(repo.rows.filter((r) => r.isDefault).map((r) => r.code)).toEqual(['WH-DEL']);
    // idempotent
    await svc.setDefault(delhi!.id);
    expect(repo.rows.filter((r) => r.isDefault)).toHaveLength(1);
  });

  it('an inactive warehouse cannot become the default', async () => {
    const [inactive] = await repo.create({ code: 'WH-OLD', name: 'Closed', isActive: false });
    await expect(svc.setDefault(inactive!.id)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.update(inactive!.id, { isDefault: true })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.create({ code: 'WH-NEW', name: 'New', isActive: false, isDefault: true })).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.rows.filter((r) => r.isDefault).map((r) => r.code)).toEqual(['WH-MUM']);
  });

  it('the default warehouse cannot be deactivated or have its flag switched off', async () => {
    const mumbai = repo.rows[0]!;
    await expect(svc.setActive(mumbai.id, false)).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.update(mumbai.id, { isActive: false })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.update(mumbai.id, { status: 'inactive' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(svc.update(mumbai.id, { isDefault: false })).rejects.toBeInstanceOf(BadRequestException);
    expect(repo.rows[0]!.isDefault).toBe(true);
    expect(repo.rows[0]!.isActive).toBe(true);
  });

  it('after promoting another warehouse, the old default can be deactivated', async () => {
    const [delhi] = await repo.create({ code: 'WH-DEL', name: 'Delhi Hub' });
    await svc.setDefault(delhi!.id);
    const mumbai = await svc.setActive(repo.rows[0]!.id, false);
    expect(mumbai!.isActive).toBe(false);
    expect(repo.rows.filter((r) => r.isDefault).map((r) => r.code)).toEqual(['WH-DEL']);
  });

  it('PATCH with isDefault:true promotes transactionally (other fields applied too)', async () => {
    const [delhi] = await repo.create({ code: 'WH-DEL', name: 'Delhi Hub' });
    const updated = await svc.update(delhi!.id, { isDefault: true, name: 'Delhi Fulfillment Center', priority: 5 });
    expect(updated!.isDefault).toBe(true);
    expect(updated!.name).toBe('Delhi Fulfillment Center');
    expect(repo.rows.filter((r) => r.isDefault)).toHaveLength(1);
  });

  it('a failed promotion rolls back rather than leaving zero defaults', async () => {
    const [delhi] = await repo.create({ code: 'WH-DEL', name: 'Delhi Hub' });
    const original = repo.update.bind(repo);
    repo.update = async (id, data) => {
      if (data.isDefault === true) throw new Error('connection reset');
      return original(id, data);
    };
    await expect(svc.setDefault(delhi!.id)).rejects.toThrow('connection reset');
    expect(repo.rows.filter((r) => r.isDefault).map((r) => r.code)).toEqual(['WH-MUM']);
  });

  it('duplicate codes are a clean 409 and unknown ids a 404', async () => {
    await expect(svc.create({ code: 'wh-mum', name: 'Dup' })).rejects.toBeInstanceOf(ConflictException);
    await expect(svc.setDefault('nope')).rejects.toBeInstanceOf(NotFoundException);
    await expect(svc.create({ code: 'bad code!', name: 'x' })).rejects.toBeInstanceOf(BadRequestException);
  });
});
