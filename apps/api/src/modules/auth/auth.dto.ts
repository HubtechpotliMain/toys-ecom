import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  firstName!: string;

  @IsString()
  lastName!: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;

  @IsOptional()
  rememberMe?: boolean;
}

export class RefreshDto {
  @IsOptional()
  @IsString()
  refreshToken?: string;
}

export class OtpSendDto {
  @IsString()
  identifier!: string;

  @IsEnum(['email', 'phone'])
  type!: 'email' | 'phone';
}

export class OtpVerifyDto {
  @IsString()
  identifier!: string;

  @IsString()
  @MinLength(6)
  code!: string;

  @IsEnum(['email', 'phone'])
  type!: 'email' | 'phone';
}

export class ForgotPasswordDto {
  @IsEmail()
  email!: string;
}

export class ResetPasswordDto {
  @IsString()
  token!: string;

  @IsString()
  @MinLength(8)
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export type RegisterInput = RegisterDto;
export type LoginInput = LoginDto;
export type OtpSendInput = OtpSendDto;
export type OtpVerifyInput = OtpVerifyDto;
export type ForgotPasswordInput = ForgotPasswordDto;
export type ResetPasswordInput = ResetPasswordDto;
export type ChangePasswordInput = ChangePasswordDto;
