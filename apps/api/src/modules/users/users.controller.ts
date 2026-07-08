import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { UsersService } from './users.service';
import { IsBoolean, IsOptional, IsString } from 'class-validator';

class UpdateProfileDto { @IsOptional() @IsString() firstName?: string; @IsOptional() @IsString() lastName?: string; @IsOptional() @IsString() phone?: string; @IsOptional() @IsString() avatarUrl?: string; }
class AddressDto {
  @IsString() fullName!: string; @IsString() phone!: string; @IsString() line1!: string;
  @IsOptional() @IsString() line2?: string; @IsString() city!: string; @IsString() state!: string;
  @IsString() postalCode!: string; @IsOptional() @IsString() country?: string; @IsOptional() @IsBoolean() isDefault?: boolean;
}
class PreferencesDto {
  @IsOptional() @IsBoolean() notificationEmail?: boolean;
  @IsOptional() @IsBoolean() notificationSms?: boolean;
  @IsOptional() @IsBoolean() notificationPush?: boolean;
  @IsOptional() @IsString() language?: string;
  @IsOptional() @IsBoolean() marketingEmail?: boolean;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  me(@CurrentUser() user: JwtPayload) { return this.users.getProfile(user.sub); }

  @Get('me/dashboard')
  dashboard(@CurrentUser() user: JwtPayload) { return this.users.getDashboard(user.sub); }

  @Patch('me')
  update(@CurrentUser() user: JwtPayload, @Body() dto: UpdateProfileDto) { return this.users.updateProfile(user.sub, dto); }

  @Get('me/preferences')
  preferences(@CurrentUser() user: JwtPayload) { return this.users.getPreferences(user.sub); }

  @Patch('me/preferences')
  updatePreferences(@CurrentUser() user: JwtPayload, @Body() dto: PreferencesDto) {
    return this.users.updatePreferences(user.sub, dto);
  }

  @Post('me/deactivate')
  deactivate(@CurrentUser() user: JwtPayload) { return this.users.deactivate(user.sub); }

  @Post('me/delete-request')
  deleteRequest(@CurrentUser() user: JwtPayload) { return this.users.requestDelete(user.sub); }

  @Get('me/addresses')
  addresses(@CurrentUser() user: JwtPayload) { return this.users.listAddresses(user.sub); }

  @Post('me/addresses')
  createAddress(@CurrentUser() user: JwtPayload, @Body() dto: AddressDto) { return this.users.createAddress(user.sub, dto); }

  @Patch('me/addresses/:id')
  updateAddress(@CurrentUser() user: JwtPayload, @Param('id') id: string, @Body() dto: AddressDto) { return this.users.updateAddress(user.sub, id, dto); }

  @Delete('me/addresses/:id')
  deleteAddress(@CurrentUser() user: JwtPayload, @Param('id') id: string) { return this.users.deleteAddress(user.sub, id); }
}

@ApiTags('customers')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/customers')
export class AdminCustomersController {
  constructor(private readonly users: UsersService) {}

  @RequirePermissions('orders:read')
  @Get()
  list(@Query('q') q?: string, @Query('limit') limit?: string, @Query('page') page?: string) {
    const lim = limit ? Number(limit) : 50;
    const pg = page ? Number(page) : 1;
    return this.users.listCustomers({ q, limit: lim, offset: (pg - 1) * lim });
  }
}
