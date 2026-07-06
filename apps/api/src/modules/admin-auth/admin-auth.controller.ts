import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public } from '../../common/decorators';
import { ClientIp, CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { AdminAuthService } from './admin-auth.service';
import { IsEmail, IsString } from 'class-validator';

class AdminLoginDto { @IsEmail() email!: string; @IsString() password!: string; }

@ApiTags('admin-auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly adminAuth: AdminAuthService) {}

  @Public()
  @Post('login')
  login(@Body() dto: AdminLoginDto, @ClientIp() ip: string) {
    return this.adminAuth.login(dto.email, dto.password, { ip });
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Post('logout')
  logout(@CurrentUser() user: JwtPayload, @Body() body: { sessionToken?: string }) {
    return this.adminAuth.logout(user.sub, body.sessionToken);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Get('sessions')
  sessions(@CurrentUser() user: JwtPayload) {
    return this.adminAuth.listSessions(user.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Delete('sessions/:id')
  revoke(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.adminAuth.logout(user.sub);
  }
}

