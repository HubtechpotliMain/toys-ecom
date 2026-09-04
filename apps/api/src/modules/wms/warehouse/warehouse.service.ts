import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { isUniqueViolation, type DbTransaction } from '@repo/database';
import { WarehouseRepository } from './warehouse.repository';

export interface CreateWarehouseDto {
  name: string;
  code: string;
  address?: Record<string, unknown>;
  country?: string;
  state?: string;
  city?: string;
  pincode?: string;
  manager?: string;
  phone?: string;
  email?: string;
  workingHours?: Record<string, unknown>;
  warehouseType?: string;
  status?: string;
  priority?: number;
  isDefault?: boolean;
  isActive?: boolean;
}

export type UpdateWarehouseDto = Partial<CreateWarehouseDto>;

export interface CreateLocationDto {
  zone?: string;
  rack?: string;
  shelf?: string;
  bin?: string;
  locationCode: string;
}

/**
 * Warehouse management.
 *
 * Invariants, all enforced here AND by the database (partial unique index
 * `uq_warehouses_single_default`, migration 0074):
 *  - at most one warehouse is the default;
 *  - the default is always active — an inactive warehouse cannot become the
 *    default, and the default cannot be deactivated until another warehouse
 *    has taken over;
 *  - the default flag is never simply switched off: the only way to remove it
 *    is to promote another warehouse, so the store can never end up with none.
 *
 * Every change to the flag runs in one transaction with a row lock on the
 * target, so two admins promoting different warehouses at once serialise
 * instead of racing the clear/set pair.
 */
@Injectable()
export class WarehouseService {
  constructor(private readonly repo: WarehouseRepository) {}

  list(includeInactive?: boolean) {
    return this.repo.list(includeInactive);
  }

  async get(id: string) {
    const [row] = await this.repo.findById(id);
    if (!row) throw new NotFoundException('Warehouse not found');
    return row;
  }

  async getDefault() {
    const [row] = await this.repo.findDefault();
    return row ?? null;
  }

  private normalizeCode(code: string) {
    const c = code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(c)) {
      throw new BadRequestException('Warehouse code must be 2-20 characters: letters, digits, "-" or "_"');
    }
    return c;
  }

  private isActiveAfter(dto: { isActive?: boolean; status?: string }, current?: { isActive: boolean; status: string }) {
    const active = dto.isActive ?? current?.isActive ?? true;
    const status = dto.status ?? current?.status ?? 'active';
    return active && status === 'active';
  }

  async create(dto: CreateWarehouseDto) {
    const code = this.normalizeCode(dto.code);
    const [existing] = await this.repo.findByCode(code);
    if (existing) throw new ConflictException(`Warehouse code ${code} already exists`);

    const wantsDefault = dto.isDefault === true;
    if (wantsDefault && !this.isActiveAfter(dto)) {
      throw new BadRequestException('An inactive warehouse cannot be the default warehouse');
    }

    try {
      return await this.repo.transaction(async (tx) => {
        if (wantsDefault) await this.repo.clearDefaultFlag(undefined, tx);
        const [created] = await this.repo.create(
          {
            name: dto.name.trim(),
            code,
            address: dto.address ?? {},
            country: dto.country,
            state: dto.state,
            city: dto.city,
            pincode: dto.pincode,
            manager: dto.manager,
            phone: dto.phone,
            email: dto.email,
            workingHours: dto.workingHours ?? {},
            warehouseType: dto.warehouseType ?? 'fulfillment',
            status: dto.status ?? 'active',
            priority: dto.priority ?? 0,
            isDefault: wantsDefault,
            isActive: dto.isActive ?? true,
          },
          tx,
        );
        return created;
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException(`Warehouse code ${code} already exists`);
      throw err;
    }
  }

  async update(id: string, dto: UpdateWarehouseDto) {
    const current = await this.get(id);
    const code = dto.code !== undefined ? this.normalizeCode(dto.code) : undefined;
    if (code && code !== current.code) {
      const [clash] = await this.repo.findByCode(code);
      if (clash && clash.id !== id) throw new ConflictException(`Warehouse code ${code} already exists`);
    }

    const activeAfter = this.isActiveAfter(dto, current);
    if (current.isDefault && !activeAfter) {
      throw new BadRequestException('The default warehouse cannot be deactivated. Set another warehouse as default first.');
    }
    if (current.isDefault && dto.isDefault === false) {
      throw new BadRequestException('The default flag cannot be switched off. Set another warehouse as default instead.');
    }
    if (dto.isDefault === true && !activeAfter) {
      throw new BadRequestException('An inactive warehouse cannot be the default warehouse');
    }

    const patch: Record<string, unknown> = { ...dto, code };
    delete patch.isDefault;
    for (const key of Object.keys(patch)) if (patch[key] === undefined) delete patch[key];
    if (dto.name !== undefined) patch.name = dto.name.trim();

    try {
      return await this.repo.transaction(async (tx) => {
        if (dto.isDefault === true && !current.isDefault) {
          await this.promoteToDefault(id, tx);
        }
        const [updated] = await this.repo.update(id, patch, tx);
        return updated;
      });
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException(`Warehouse code ${code} already exists`);
      throw err;
    }
  }

  /** Make `id` the single default warehouse. Idempotent. */
  async setDefault(id: string) {
    return this.repo.transaction(async (tx) => {
      const row = await this.promoteToDefault(id, tx);
      return row;
    });
  }

  private async promoteToDefault(id: string, tx: DbTransaction) {
    const [row] = await this.repo.findByIdForUpdate(id, tx);
    if (!row) throw new NotFoundException('Warehouse not found');
    if (!row.isActive || row.status !== 'active') {
      throw new BadRequestException('An inactive warehouse cannot be the default warehouse');
    }
    if (row.isDefault) return row;
    await this.repo.clearDefaultFlag(id, tx);
    const [updated] = await this.repo.update(id, { isDefault: true }, tx);
    return updated ?? row;
  }

  async setActive(id: string, active: boolean) {
    const current = await this.get(id);
    if (!active && current.isDefault) {
      throw new BadRequestException('The default warehouse cannot be deactivated. Set another warehouse as default first.');
    }
    const [updated] = await this.repo.update(id, { isActive: active, status: active ? 'active' : 'inactive' });
    return updated;
  }

  listLocations(warehouseId: string) {
    return this.repo.listLocations(warehouseId);
  }

  async createLocation(warehouseId: string, dto: CreateLocationDto) {
    await this.get(warehouseId);
    const [created] = await this.repo.createLocation({
      warehouseId,
      zone: dto.zone,
      rack: dto.rack,
      shelf: dto.shelf,
      bin: dto.bin,
      locationCode: dto.locationCode.toUpperCase(),
    });
    return created;
  }

  getSummary(warehouseId: string) {
    return this.repo.getWarehouseStockSummary(warehouseId);
  }
}
