import { Global, Module } from '@nestjs/common';
import { RbacService } from './rbac.service';
import { RbacRepository } from './rbac.repository';
import { RbacAdminService } from './rbac-admin.service';
import { RbacController } from './rbac.controller';

@Global()
@Module({
  controllers: [RbacController],
  providers: [RbacService, RbacRepository, RbacAdminService],
  exports: [RbacService, RbacRepository],
})
export class RbacModule {}
