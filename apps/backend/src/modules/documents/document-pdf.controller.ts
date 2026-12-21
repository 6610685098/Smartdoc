import {
  BadRequestException,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  ServiceUnavailableException,
  StreamableFile,
  UnprocessableEntityException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { GLYPH_FALLBACK_FACES } from '@docx-editor.dev/core/layout';
import {
  sarabunFontFiles,
  sarabunFontSubstitutions,
  type AuthUser,
} from '@smartdoc/types';
import { readFile } from 'node:fs/promises';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { DocumentsService } from './documents.service.js';
import { MAX_WORKING_DOCX_BYTES } from './working-docx.js';

const fontDirectory = new URL(
  '../../../../frontend/public/fonts/',
  import.meta.url,
);
const glyphFallbacks = [
  ...GLYPH_FALLBACK_FACES,
  { family: 'TH Sarabun New', weight: 400, style: 'normal' as const },
];

async function loadPdfFonts(
  createFontSource: typeof import('@docx-editor.dev/docx-to-pdf').createFontSource,
) {
  const sources = await Promise.all(
    sarabunFontFiles.map(async ({ path, ...face }) => {
      const bytes = new Uint8Array(await readFile(new URL(path, fontDirectory)));
      const faces = [face];
      // The Word template uses the unspaced name, which strict PDF export must match directly.
      if (face.family === 'TH Sarabun PSK')
        faces.push({ ...face, family: 'TH SarabunPSK' });

      return faces.map((registeredFace) => {
        const font = createFontSource(bytes, registeredFace);
        if ('failure' in font)
          throw new Error(
            `Unable to load PDF font ${path}: ${font.failure.reason}`,
          );
        return font.source;
      });
    }),
  );
  return { sources: sources.flat(), substitutions: sarabunFontSubstitutions };
}

@Controller('documents/:id/export/pdf')
@UseGuards(JwtAuthGuard)
export class DocumentPdfController {
  private readonly logger = new Logger(DocumentPdfController.name);
  private fonts?: Awaited<ReturnType<typeof loadPdfFonts>>;

  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async exportSaved(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query('revision', ParseIntPipe) revision: number,
  ) {
    this.requireEvaluationMode();
    const docx = await this.documentsService.getWorkingDocx(
      id,
      user.id,
      revision,
    );
    return this.exportPdf(docx);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  @UseInterceptors(
    FileInterceptor('docx', {
      limits: { fileSize: MAX_WORKING_DOCX_BYTES, files: 1, fields: 0 },
    }),
  )
  async exportCurrent(
    @CurrentUser() user: AuthUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    this.requireEvaluationMode();
    await this.documentsService.findOne(id, user.id);
    if (!file?.buffer.length)
      throw new BadRequestException('กรุณาส่งไฟล์ DOCX สำหรับส่งออก PDF');
    return this.exportPdf(file.buffer);
  }

  private requireEvaluationMode() {
    if (process.env.NODE_ENV === 'production') {
      throw new ServiceUnavailableException(
        'การส่งออก PDF เปิดให้ทดลองในสภาพแวดล้อมพัฒนาเท่านั้น',
      );
    }
  }

  private async exportPdf(docx: Uint8Array) {
    const converter = await import('@docx-editor.dev/docx-to-pdf');
    try {
      this.fonts ??= await loadPdfFonts(converter.createFontSource);
    } catch (error) {
      this.logger.error(
        error instanceof Error ? error.message : 'Unable to load PDF fonts',
      );
      throw new ServiceUnavailableException(
        'ไม่สามารถโหลดฟอนต์สำหรับส่งออก PDF ได้',
      );
    }

    try {
      const pdf = await converter.exportPdf(docx, {
        fonts: this.fonts,
        glyphFallbacks,
        useSystemFonts: false,
        fidelityPolicy: 'strict',
        fontPolicy: 'strict',
        timeoutMs: 30000,
      });
      return new StreamableFile(pdf.bytes, {
        type: 'application/pdf',
        disposition: 'attachment; filename="document.pdf"',
      });
    } catch (error) {
      this.logger.warn(
        error instanceof Error ? error.name : 'PDF conversion failed',
      );
      throw new UnprocessableEntityException(
        'ส่งออก PDF ไม่สำเร็จ เอกสารอาจมีฟอนต์หรือรูปแบบที่ตัวแปลงไม่รองรับ',
      );
    }
  }
}
