import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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

export interface CreateLocationDto {
  zone?: string;
  rack?: string;
  shelf?: string;
  bin?: string;
  locationCode: string;
}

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

  async create(dto: CreateWarehouseDto) {
    const [existing] = await this.repo.findByCode(dto.code);
    if (existing) throw new ConflictException('Warehouse code already exists');

    if (dto.isDefault) {
      await this.repo.clearDefaultFlag();
    }

    const [created] = await this.repo.create({
      name: dto.name,
      code: dto.code.toUpperCase(),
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
      isDefault: dto.isDefault ?? false,
      isActive: dto.isActive ?? true,
    });
    return created;
  }

  async update(id: string, dto: Partial<CreateWarehouseDto>) {
    await this.get(id);
    if (dto.isDefault) {
      await this.repo.clearDefaultFlag();
    }
    const [updated] = await this.repo.update(id, {
      ...dto,
      code: dto.code?.toUpperCase(),
    });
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
