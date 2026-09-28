import { IsOptional, IsString } from 'class-validator';

export class MergeCartDto {
  @IsOptional()
  @IsString()
  guestId?: string;
}
