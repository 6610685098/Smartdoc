import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service.js';
import { DocumentsController } from './documents.controller.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { DocumentPdfController } from './document-pdf.controller.js';

@Module({
  imports: [PrismaModule],
  controllers: [DocumentsController, DocumentPdfController],
  providers: [DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
