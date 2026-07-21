import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { OptionalAuth, Public } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { GiftFinderService } from './customer/gift-finder.service';
import { AiSearchService } from './customer/ai-search.service';
import { ShoppingAssistantService } from './customer/shopping-assistant.service';
import { SupportAssistantService } from './customer/support-assistant.service';

class GiftFinderDto {
  @IsOptional() @IsString() age?: string;
  @IsOptional() @IsString() occasion?: string;
  @IsOptional() @IsString() budget?: string;
  @IsOptional() @IsString() interests?: string;
  @IsOptional() @IsString() notes?: string;
  @IsOptional() @IsString() correlationId?: string;
}

class AiSearchDto {
  @IsString() @MinLength(2) @MaxLength(500) query!: string;
}

class ChatDto {
  @IsString() @MinLength(2) @MaxLength(2000) message!: string;
  @IsOptional() @IsString() @MaxLength(4000) context?: string;
}

class SupportAssistDto {
  @IsString() @MinLength(2) @MaxLength(2000) message!: string;
  @IsOptional() @IsString() orderContext?: string;
}

class SupportEscalateDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(10) message!: string;
  @IsOptional() @IsString() subject?: string;
  @IsOptional() @IsString() aiSummary?: string;
}

@ApiTags('customer-ai')
@Controller()
export class CustomerAiController {
  constructor(
    private readonly giftFinder: GiftFinderService,
    private readonly aiSearch: AiSearchService,
    private readonly shopping: ShoppingAssistantService,
    private readonly support: SupportAssistantService,
  ) {}

  @Public()
  @OptionalAuth()
  @Post('gift-finder/recommend')
  giftRecommend(@Body() dto: GiftFinderDto, @CurrentUser() user?: JwtPayload) {
    return this.giftFinder.recommend(dto, user?.sub);
  }

  @Public()
  @OptionalAuth()
  @Post('search/ai')
  searchAi(@Body() dto: AiSearchDto, @CurrentUser() user?: JwtPayload) {
    return this.aiSearch.search(dto.query, user?.sub);
  }

  @Public()
  @OptionalAuth()
  @Post('assistant/chat')
  assistantChat(@Body() dto: ChatDto, @CurrentUser() user?: JwtPayload) {
    return this.shopping.chat(dto.message, dto.context, user?.sub);
  }

  @Public()
  @OptionalAuth()
  @Post('support/assistant')
  supportAssist(@Body() dto: SupportAssistDto, @CurrentUser() user?: JwtPayload) {
    return this.support.assist(dto.message, dto.orderContext, user?.sub);
  }

  @Public()
  @OptionalAuth()
  @Post('support/assistant/escalate')
  supportEscalate(@Body() dto: SupportEscalateDto, @CurrentUser() user?: JwtPayload) {
    return this.support.escalate({ ...dto, userId: user?.sub });
  }
}
