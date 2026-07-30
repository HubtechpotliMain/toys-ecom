import { Module } from '@nestjs/common';
import { DebugController, HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
  controllers: [HealthController, DebugController],
  providers: [HealthService],
})
export class HealthModule {}
