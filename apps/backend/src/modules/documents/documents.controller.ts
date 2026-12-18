import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { AuthUser } from '@smartdoc/types';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import { UpdateDocumentDto } from './dto/update-document.dto.js';
import { QueryDocumentDto } from './dto/query-document.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { SaveWorkingDocxDto } from './dto/save-working-docx.dto.js';
import { MAX_WORKING_DOCX_BYTES, WORKING_DOCX_TYPE } from './working-docx.js';

import { CreateAnnouncementDto } from './dto/create-announcement.dto.js';

@Controller('documents')
@UseGuards(JwtAuthGuard)
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get('announcement-template')
  async getAnnouncementTemplate() {
    const template = await this.documentsService.getAnnouncementTemplate();
    return template ?? null;
  }

  @Post('templates/:templateId')
  createAnnouncement(
    @CurrentUser() user: AuthUser,
    @Param('templateId', new ParseUUIDPipe({ version: '4' })) templateId: string,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.documentsService.createAnnouncement(user.id, templateId, dto);
  }

  @Post('blank')
  @HttpCode(HttpStatus.CREATED)
  createBlank(@CurrentUser() user: AuthUser) {
    return this.documentsService.createBlank(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateDocumentDto,
  ) {
    return this.documentsService.create(user.id, dto);
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  findAll(
    @CurrentUser() user: AuthUser,
    @Query() query: QueryDocumentDto,
  ) {
    return this.documentsService.findAll(user.id, query);
  }

  @Get('trash')
  @Header('Cache-Control', 'private, no-store')
  listTrash(@CurrentUser() user: AuthUser) {
    return this.documentsService.listTrash(user.id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.documentsService.restore(id, user.id);
  }

  @Get(':id')
  @HttpCode(HttpStatus.OK)
  findOne(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.documentsService.findOne(id, user.id);
  }

  @Get(':id/docx')
  @Header('Cache-Control', 'private, no-store')
  async getWorkingDocx(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('revision', ParseIntPipe) revision: number,
  ) {
    const bytes = await this.documentsService.getWorkingDocx(
      id,
      user.id,
      revision,
    );
    return new StreamableFile(bytes, {
      type: WORKING_DOCX_TYPE,
      disposition: 'attachment; filename="document.docx"',
    });
  }

  @Put(':id/docx')
  @UseInterceptors(
    FileInterceptor('docx', {
      limits: { fileSize: MAX_WORKING_DOCX_BYTES, files: 1, fields: 2 },
    }),
  )
  saveWorkingDocx(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SaveWorkingDocxDto,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    return this.documentsService.saveWorkingDocx(
      id,
      user.id,
      dto,
      file?.buffer,
    );
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateDocumentDto,
  ) {
    return this.documentsService.update(id, user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.documentsService.remove(id, user.id);
  }

  @Delete(':id/permanent')
  @HttpCode(HttpStatus.NO_CONTENT)
  deletePermanently(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.documentsService.deletePermanently(id, user.id);
  }
}
