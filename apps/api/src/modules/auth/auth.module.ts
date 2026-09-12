import { Module, forwardRef } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AppConfigService } from '../../config/config.service';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import { EmailService, TokenService } from './auth.helpers';
import { AuthCookieService } from './auth-cookie.service';
import { JwtStrategy } from './jwt.strategy';
import { SmsService } from './auth.helpers';
import { NimbusSmsProvider } from './helpers/sms.service';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MarketingModule } from '../marketing/marketing.module';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        secret: config.jwtAccessSecret,
        signOptions: { expiresIn: config.jwtAccessExpiresIn },
      }),
    }),
    LoyaltyModule,
    UsersModule,
    NotificationsModule,
    forwardRef(() => MarketingModule),
    forwardRef(() => SecurityModule),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthRepository, TokenService, EmailService, SmsService, JwtStrategy, AuthCookieService, NimbusSmsProvider],
  exports: [JwtModule, TokenService, EmailService, AuthCookieService, AuthRepository, AuthService],
})
export class AuthModule {}
