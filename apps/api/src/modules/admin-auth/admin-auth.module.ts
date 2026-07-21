import { Module, forwardRef } from '@nestjs/common';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminAuthService } from './admin-auth.service';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [AdminAuthController],
  providers: [AdminAuthService, AdminAuthRepository],
  exports: [AdminAuthService, AdminAuthRepository],
})
export class AdminAuthModule {}

