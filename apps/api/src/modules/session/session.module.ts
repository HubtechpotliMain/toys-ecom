import { Module } from '@nestjs/common';
import { SessionService } from './session.service';
import { AuthModule } from '../auth/auth.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';

@Module({
  imports: [AuthModule, AdminAuthModule],
  providers: [SessionService],
  exports: [SessionService],
})
export class SessionModule {}
