import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditRepository } from './audit.repository';
import { AuditService } from './audit.service';
import { EntityChangeService } from './entity-change.service';
@Global()
@Module({ controllers: [AuditController], providers: [AuditService, AuditRepository, EntityChangeService], exports: [AuditService, EntityChangeService] })
export class AuditModule {}
