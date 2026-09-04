import { Global, Module } from '@nestjs/common';
// Nest's own discovery, aliased: this app has an unrelated DiscoveryModule of
// its own for product discovery.
import { DiscoveryModule as NestDiscoveryModule } from '@nestjs/core';
import { RbacService } from './rbac.service';
import { RbacRepository } from './rbac.repository';
import { RbacAdminService } from './rbac-admin.service';
import { RbacController } from './rbac.controller';
import { PermissionRegistryService } from './permission-registry.service';
import { PermissionMatrixService } from './permission-matrix.service';
import { PermissionSyncService } from './permission-sync.service';

@Global()
@Module({
  imports: [NestDiscoveryModule],
  controllers: [RbacController],
  providers: [
    RbacService,
    RbacRepository,
    RbacAdminService,
    PermissionRegistryService,
    PermissionMatrixService,
    PermissionSyncService,
  ],
  exports: [RbacService, RbacRepository, PermissionRegistryService, PermissionMatrixService],
})
export class RbacModule {}
