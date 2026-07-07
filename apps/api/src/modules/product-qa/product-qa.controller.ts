import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { ProductQaService } from './product-qa.service';
import { IsString, IsUUID, MinLength } from 'class-validator';

class AskQuestionDto {
  @IsString() @MinLength(10) question!: string;
}

class AssistantDto {
  @IsString() @MinLength(3) question!: string;
}

@ApiTags('product-qa')
@Controller()
export class ProductQaController {
  constructor(private readonly qa: ProductQaService) {}

  @Public() @Get('products/:productId/questions')
  list(@Param('productId') productId: string) {
    return this.qa.listQuestions(productId);
  }

  @ApiBearerAuth() @Post('products/:productId/questions')
  ask(@Param('productId') productId: string, @CurrentUser() user: JwtPayload, @Body() dto: AskQuestionDto) {
    return this.qa.askQuestion(user.sub, productId, dto.question);
  }

  @Public() @Post('products/:productId/assistant')
  assistant(@Param('productId') productId: string, @Body() dto: AssistantDto) {
    return this.qa.assistantAnswer(productId, dto.question);
  }
}
