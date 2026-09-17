import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @IsOptional()
  @IsEmail()
  email?: string;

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
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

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
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;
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

export class NativeOAuthDto {
  @IsString()
  @MinLength(20)
  idToken!: string;

  /**
   * Apple only sends the user's name in the very first authorization response
   * and never in the ID token, so the app forwards it once. Display-only.
   */
  @IsOptional()
  @IsString()
  fullName?: string;
}

export type NativeOAuthInput = NativeOAuthDto;
