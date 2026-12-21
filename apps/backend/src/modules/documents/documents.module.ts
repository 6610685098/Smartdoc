import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsController } from './documents.controller.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { DocumentPdfController } from './document-pdf.controller.js';
import { GeminiService } from '../ai/gemini.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [DocumentsController, DocumentPdfController],
  providers: [DocumentsService, GeminiService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
