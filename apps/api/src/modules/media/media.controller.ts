import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { MediaService } from './media.service';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import type { MediaAiSuggestion } from '@repo/types';
import { MEDIA_MAX_SIZE } from './media-storage.service';

class PresignDto {
  @IsString() filename!: string;
  @IsString() contentType!: string;
  @IsInt() @Min(1) @Max(52428800) size!: number;
  @IsOptional() @IsUUID() folderId?: string;
}

class CommitDto {
  @IsString() key!: string;
  @IsString() publicUrl!: string;
  @IsString() filename!: string;
  @IsString() contentType!: string;
  @IsInt() @Min(1) @Max(52428800) size!: number;
  @IsOptional() @IsUUID() folderId?: string;
  @IsOptional() @IsString() sha256?: string;
}

class UpdateAssetDto {
  @IsOptional() @IsString() filename?: string;
  @IsOptional() @IsString() altText?: string;
  @IsOptional() @IsString() caption?: string;
  @IsOptional() @IsBoolean() isFavorite?: boolean;
  @IsOptional() @IsUUID() folderId?: string | null;
}

class BulkIdsDto {
  @IsArray() @IsUUID('4', { each: true }) ids!: string[];
}

class BulkMoveDto extends BulkIdsDto {
  @IsOptional() @IsUUID() folderId?: string | null;
}

class BulkTagDto extends BulkIdsDto {
  @IsArray() @IsString({ each: true }) tags!: string[];
}

class CreateFolderDto {
  @IsString() name!: string;
  @IsOptional() @IsUUID() parentId?: string;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsString() icon?: string;
  @IsOptional() @IsString() description?: string;
}

class UpdateFolderDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() color?: string;
  @IsOptional() @IsString() icon?: string;
  @IsOptional() @IsString() description?: string;
}

class CreateCollectionDto {
  @IsString() name!: string;
  @IsOptional() @IsString() description?: string;
}

class UpdateCollectionDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUUID() coverAssetId?: string | null;
}

class CollectionAssetsDto {
  @IsArray() @IsUUID('4', { each: true }) assetIds!: string[];
}

class AiGenerateDto {
  @IsArray()
  @IsIn(['alt_text', 'caption', 'seo_filename', 'tags', 'accessibility_description'], { each: true })
  fields!: Array<'alt_text' | 'caption' | 'seo_filename' | 'tags' | 'accessibility_description'>;
}

class AiApplyDto {
  @ValidateNested()
  @Type(() => Object)
  suggestion!: MediaAiSuggestion;
}

class ResolveDuplicatesDto {
  @IsIn(['keep_latest', 'delete_older']) action!: 'keep_latest' | 'delete_older';
  @IsString() phash!: string;
}

class RegisterUsageDto {
  @IsString() entityType!: string;
  @IsUUID() entityId!: string;
  @IsString() field!: string;
}

@ApiTags('media')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @RequirePermissions('media:read')
  @Get()
  list(
    @Query('q') q?: string,
    @Query('folderId') folderId?: string,
    @Query('collectionId') collectionId?: string,
    @Query('tag') tag?: string,
    @Query('mimeType') mimeType?: string,
    @Query('assetType') assetType?: string,
    @Query('isFavorite') isFavorite?: string,
    @Query('trashed') trashed?: string,
    @Query('createdBy') createdBy?: string,
    @Query('sort') sort?: string,
    @Query('order') order?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.media.list({
      q, folderId, collectionId, tag, mimeType, assetType,
      isFavorite: isFavorite === 'true' ? true : isFavorite === 'false' ? false : undefined,
      trashed: trashed === 'true',
      createdBy, sort, order, page, limit,
    });
  }

  @RequirePermissions('media:read')
  @Get('analytics/storage')
  storageAnalytics() {
    return this.media.getStorageAnalytics();
  }

  @RequirePermissions('media:read')
  @Get('duplicates')
  duplicates(@Query('limit') limit?: string) {
    return this.media.getDuplicates(limit ? Number(limit) : 50);
  }

  @RequirePermissions('media:write')
  @Post('duplicates/resolve')
  resolveDuplicates(@Body() dto: ResolveDuplicatesDto, @CurrentUser() admin: JwtPayload) {
    return this.media.resolveDuplicates(dto.action, dto.phash, admin.sub);
  }

  @RequirePermissions('media:read')
  @Get('folders')
  listFolders(@Query('parentId') parentId?: string) {
    return this.media.listFolders(parentId === 'root' ? null : parentId);
  }

  @RequirePermissions('media:write')
  @Post('folders')
  createFolder(@Body() dto: CreateFolderDto, @CurrentUser() admin: JwtPayload) {
    return this.media.createFolder(dto, admin.sub);
  }

  @RequirePermissions('media:write')
  @Patch('folders/:id')
  updateFolder(@Param('id') id: string, @Body() dto: UpdateFolderDto, @CurrentUser() admin: JwtPayload) {
    return this.media.updateFolder(id, dto, admin.sub);
  }

  @RequirePermissions('media:write')
  @Delete('folders/:id')
  deleteFolder(@Param('id') id: string) {
    return this.media.deleteFolder(id);
  }

  @RequirePermissions('media:read')
  @Get('collections')
  listCollections(@Query('q') q?: string) {
    return this.media.listCollections(q);
  }

  @RequirePermissions('media:write')
  @Post('collections')
  createCollection(@Body() dto: CreateCollectionDto, @CurrentUser() admin: JwtPayload) {
    return this.media.createCollection(dto, admin.sub);
  }

  @RequirePermissions('media:write')
  @Patch('collections/:id')
  updateCollection(@Param('id') id: string, @Body() dto: UpdateCollectionDto, @CurrentUser() admin: JwtPayload) {
    return this.media.updateCollection(id, dto, admin.sub);
  }

  @RequirePermissions('media:write')
  @Delete('collections/:id')
  deleteCollection(@Param('id') id: string) {
    return this.media.deleteCollection(id);
  }

  @RequirePermissions('media:write')
  @Post('collections/:id/assets')
  addToCollection(@Param('id') id: string, @Body() dto: CollectionAssetsDto) {
    return this.media.addToCollection(id, dto.assetIds);
  }

  @RequirePermissions('media:write')
  @Delete('collections/:collectionId/assets/:assetId')
  removeFromCollection(@Param('collectionId') collectionId: string, @Param('assetId') assetId: string) {
    return this.media.removeFromCollection(collectionId, assetId);
  }

  @RequirePermissions('media:read')
  @Get('tags')
  listTags(@Query('q') q?: string) {
    return this.media.listTags(q);
  }

  @RequirePermissions('media:write')
  @Delete('tags/:id')
  deleteTag(@Param('id') id: string) {
    return this.media.deleteTag(id);
  }

  @RequirePermissions('media:write')
  @Post('presign')
  presign(@Body() dto: PresignDto) {
    return this.media.getPresignedUrl(dto.filename, dto.contentType, dto.size);
  }

  @RequirePermissions('media:write')
  @Post('commit')
  commit(@Body() dto: CommitDto, @CurrentUser() admin: JwtPayload) {
    return this.media.commitUpload({
      key: dto.key,
      publicUrl: dto.publicUrl,
      filename: dto.filename,
      originalFilename: dto.filename,
      contentType: dto.contentType,
      size: dto.size,
      folderId: dto.folderId,
      sha256: dto.sha256,
      createdBy: admin.sub,
    });
  }

  @RequirePermissions('media:write')
  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MEDIA_MAX_SIZE } }))
  upload(
    @UploadedFile() file: { buffer: Buffer; originalname: string; mimetype: string; size: number } | undefined,
    @CurrentUser() admin: JwtPayload,
    @Body('folderId') folderId?: string,
    @Body('sha256') sha256?: string,
  ) {
    if (!file?.buffer?.length) throw new BadRequestException('file is required');
    return this.media.uploadViaApi({
      buffer: file.buffer,
      filename: file.originalname || 'upload.bin',
      contentType: file.mimetype || 'application/octet-stream',
      folderId: folderId || null,
      sha256,
      createdBy: admin.sub,
    });
  }

  @RequirePermissions('media:write')
  @Post('bulk/trash')
  bulkTrash(@Body() dto: BulkIdsDto, @CurrentUser() admin: JwtPayload) {
    return this.media.bulkTrash(dto.ids, admin.sub);
  }

  @RequirePermissions('media:write')
  @Post('bulk/restore')
  bulkRestore(@Body() dto: BulkIdsDto, @CurrentUser() admin: JwtPayload) {
    return this.media.bulkRestore(dto.ids, admin.sub);
  }

  @RequirePermissions('media:write')
  @Post('bulk/move')
  bulkMove(@Body() dto: BulkMoveDto, @CurrentUser() admin: JwtPayload) {
    return this.media.moveAssets(dto.ids, dto.folderId ?? null, admin.sub);
  }

  @RequirePermissions('media:write')
  @Post('bulk/tag')
  bulkTag(@Body() dto: BulkTagDto, @CurrentUser() admin: JwtPayload) {
    return this.media.bulkTag(dto.ids, dto.tags, admin.sub);
  }

  @RequirePermissions('media:read')
  @Get(':id')
  getAsset(@Param('id') id: string) {
    return this.media.getAsset(id);
  }

  @RequirePermissions('media:write')
  @Patch(':id')
  updateAsset(@Param('id') id: string, @Body() dto: UpdateAssetDto, @CurrentUser() admin: JwtPayload) {
    return this.media.updateAsset(id, dto, admin.sub);
  }

  @RequirePermissions('media:write')
  @Delete(':id')
  trash(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.media.trashAsset(id, admin.sub);
  }

  @RequirePermissions('media:write')
  @Delete(':id/permanent')
  permanentDelete(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.media.permanentDelete(id, admin.sub);
  }

  @RequirePermissions('media:write')
  @Post(':id/restore')
  restore(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.media.restoreAsset(id, admin.sub);
  }

  @RequirePermissions('media:write')
  @Post(':id/copy')
  copy(@Param('id') id: string, @CurrentUser() admin: JwtPayload) {
    return this.media.copyAsset(id, admin.sub);
  }

  @RequirePermissions('media:read')
  @Get(':id/versions')
  versions(@Param('id') id: string) {
    return this.media.getVersions(id);
  }

  @RequirePermissions('media:write')
  @Post(':id/versions/:versionId/restore')
  restoreVersion(
    @Param('id') id: string,
    @Param('versionId') versionId: string,
    @CurrentUser() admin: JwtPayload,
  ) {
    return this.media.restoreVersion(id, versionId, admin.sub);
  }

  @RequirePermissions('media:read')
  @Get(':id/usages')
  usages(@Param('id') id: string) {
    return this.media.getUsages(id);
  }

  @RequirePermissions('media:write')
  @Post(':id/usages')
  registerUsage(@Param('id') id: string, @Body() dto: RegisterUsageDto) {
    return this.media.registerUsage(id, dto.entityType, dto.entityId, dto.field);
  }

  @RequirePermissions('media:write')
  @Post(':id/ai/generate')
  generateAi(@Param('id') id: string, @Body() dto: AiGenerateDto) {
    return this.media.generateAiSuggestions(id, dto.fields);
  }

  @RequirePermissions('media:write')
  @Post(':id/ai/apply')
  applyAi(@Param('id') id: string, @Body() dto: AiApplyDto, @CurrentUser() admin: JwtPayload) {
    return this.media.applyAiSuggestions(id, dto.suggestion, admin.sub);
  }
}
