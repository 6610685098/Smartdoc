import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AstBlock } from '@smartdoc/types';
import { PrismaService } from '../../prisma/prisma.service.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import { UpdateDocumentDto } from './dto/update-document.dto.js';
import { QueryDocumentDto } from './dto/query-document.dto.js';
import { GENERAL_DOCUMENT_CODE } from './document-type-codes.js';
import { SaveWorkingDocxDto } from './dto/save-working-docx.dto.js';
import {
  AnnouncementDocxTooLargeError,
  projectWorkingDocx,
  renderAnnouncementDocx,
  renderLegacyDocx,
} from './working-docx.js';
import {
  ANNOUNCEMENT_CODE,
  ANNOUNCEMENT_TEMPLATE_ID,
  matchesAnnouncementVariables,
} from './announcement-template.js';
import { CreateAnnouncementDto } from './dto/create-announcement.dto.js';

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  async createBlank(userId: string) {
    const documentType = await this.prisma.documentType.findUnique({
      where: { code: GENERAL_DOCUMENT_CODE, isActive: true },
      select: { id: true },
    });

    if (!documentType) {
      throw new ServiceUnavailableException('ยังไม่สามารถสร้างเอกสารเปล่าได้');
    }

    return this.createDraft(userId, { documentTypeId: documentType.id });
  }

  async getAnnouncementTemplate() {
    const template = await this.prisma.template.findUnique({
      where: {
        id: ANNOUNCEMENT_TEMPLATE_ID,
        isSystem: true,
        isActive: true,
        documentType: { code: ANNOUNCEMENT_CODE, isActive: true },
      },
      select: {
        id: true,
        title: true,
        description: true,
        thumbnailUrl: true,
        documentTypeId: true,
        documentType: { select: { code: true, nameTh: true } },
        variableDefinitions: true,
      },
    });
    return template && matchesAnnouncementVariables(template.variableDefinitions) ? template : null;
  }

  async createAnnouncement(userId: string, templateId: string, dto: CreateAnnouncementDto) {
    const template = await this.getAnnouncementTemplate();
    if (!template || templateId.toLowerCase() !== template.id) {
      throw new NotFoundException('ไม่พบเทมเพลตประกาศที่พร้อมใช้งาน');
    }

    const values = {
      agency: dto.agency,
      subject: dto.subject,
      ...(dto.body !== undefined && { body: dto.body }),
      ...(dto.date && { date: { year: dto.date.year, month: dto.date.month, day: dto.date.day } }),
      ...(dto.signerName && { signerName: dto.signerName }),
      ...(dto.position && { position: dto.position }),
    };
    const workingDocx = await renderAnnouncementDocx(values).catch((error: unknown) => {
      if (error instanceof AnnouncementDocxTooLargeError) {
        throw new PayloadTooLargeException('เนื้อหาประกาศมีขนาดเกินที่รองรับ');
      }
      throw error;
    });
    const content = projectWorkingDocx(workingDocx, [], false);

    return this.prisma.document.create({
      data: {
        userId,
        documentTypeId: template.documentTypeId,
        templateId: template.id,
        status: 'DRAFT',
        title: values.subject,
        workingDocx: Buffer.from(workingDocx),
        content: content as unknown as Prisma.InputJsonValue,
        variables: { definitions: template.variableDefinitions as Prisma.InputJsonArray, values },
      },
      select: { id: true },
    });
  }

  async create(userId: string, dto: CreateDocumentDto) {
    if (dto.templateId?.toLowerCase() === ANNOUNCEMENT_TEMPLATE_ID) {
      throw new BadRequestException('กรุณากรอกข้อมูลผ่านแบบฟอร์มประกาศ');
    }

    const documentType = await this.prisma.documentType.findUnique({
      where: { id: dto.documentTypeId },
    });

    if (!documentType) {
      throw new NotFoundException('ไม่พบประเภทเอกสารที่ระบุในระบบ');
    }

    return this.createDraft(userId, dto);
  }

  private async createDraft(userId: string, dto: CreateDocumentDto) {
    let initialContent = dto.content ?? [];
    let initialVariables = dto.variables ?? { definitions: [], values: {} };

    if (dto.templateId) {
      const template = await this.prisma.template.findUnique({
        where: { id: dto.templateId },
      });

      if (!template) {
        throw new NotFoundException('ไม่พบเทมเพลตที่ระบุในระบบ');
      }

      if (!dto.content) {
        initialContent = (template.defaultContent as any) ?? [];
      }

      if (!dto.variables) {
        initialVariables = {
          definitions: (template.variableDefinitions as any) ?? [],
          values: {},
        };
      }
    }

    return this.prisma.document.create({
      data: {
        userId, // Enforce ownership to authenticated user
        documentTypeId: dto.documentTypeId,
        templateId: dto.templateId ?? null,
        title: dto.title?.trim() || 'เอกสารไม่มีชื่อ',
        status: 'DRAFT',
        content: initialContent as any,
        variables: initialVariables as any,
        currentVersionNumber: 1,
      },
      include: {
        documentType: true,
        template: {
          select: {
            id: true,
            title: true,
            description: true,
            thumbnailUrl: true,
          },
        },
      },
    });
  }

  async findAll(userId: string, query?: QueryDocumentDto) {
    const where: any = {
      userId,
      deletedAt: null,
    };

    if (query?.status) {
      where.status = query.status;
    }

    if (query?.search) {
      where.title = {
        contains: query.search.trim(),
        mode: 'insensitive',
      };
    }

    return this.prisma.document.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        documentType: true,
        template: {
          select: {
            id: true,
            title: true,
            description: true,
            thumbnailUrl: true,
          },
        },
      },
    });
  }

  async findOne(id: string, userId: string) {
    const document = await this.prisma.document.findFirst({
      where: {
        id,
        deletedAt: null,
      },
      include: {
        documentType: true,
        template: {
          select: {
            id: true,
            title: true,
            description: true,
            thumbnailUrl: true,
          },
        },
      },
    });

    if (!document) {
      throw new NotFoundException('ไม่พบเอกสารที่ระบุ');
    }

    if (document.userId !== userId) {
      throw new ForbiddenException('คุณไม่มีสิทธิ์เข้าถึงเอกสารนี้');
    }

    return document;
  }

  async update(id: string, userId: string, dto: UpdateDocumentDto) {
    await this.findOne(id, userId);

    try {
      return await this.prisma.document.update({
        where: {
          id,
          userId,
          deletedAt: null,
          ...(dto.expectedRevision !== undefined && { editorRevision: dto.expectedRevision }),
          ...(dto.content !== undefined && { workingDocx: null }),
        },
        data: {
          editorRevision: { increment: 1 },
          ...(dto.title !== undefined && { title: dto.title.trim() }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(dto.content !== undefined && { content: dto.content as any }),
          ...(dto.variables !== undefined && {
            variables: dto.variables as any,
          }),
        },
        include: {
          documentType: true,
          template: {
            select: {
              id: true,
              title: true,
              description: true,
              thumbnailUrl: true,
            },
          },
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new ConflictException(
          'เอกสารมีการเปลี่ยนแปลง กรุณาเปิดใหม่ก่อนแก้ไข',
        );
      }
      throw error;
    }
  }

  private async workingRecord(
    id: string,
    userId: string,
    db: Prisma.TransactionClient = this.prisma,
  ) {
    const document = await db.document.findFirst({
      where: { id, deletedAt: null },
      select: {
        userId: true,
        status: true,
        editorRevision: true,
        content: true,
        workingDocx: true,
      },
    });
    if (!document) throw new NotFoundException('ไม่พบเอกสารที่ระบุ');
    if (document.userId !== userId)
      throw new ForbiddenException('คุณไม่มีสิทธิ์เข้าถึงเอกสารนี้');
    return document;
  }

  async getWorkingDocx(id: string, userId: string, revision: number) {
    const document = await this.workingRecord(id, userId);
    if (document.editorRevision !== revision)
      throw new ConflictException('เอกสารมีการเปลี่ยนแปลง กรุณาเปิดใหม่');
    if (document.workingDocx) return document.workingDocx;
    try {
      return await renderLegacyDocx(document.content as unknown as AstBlock[]);
    } catch {
      throw new BadRequestException(
        'ไม่สามารถเปิดเนื้อหาเอกสารเดิมในตัวแก้ไข DOCX ได้',
      );
    }
  }

  async saveWorkingDocx(
    id: string,
    userId: string,
    dto: SaveWorkingDocxDto,
    bytes?: Buffer,
  ) {
    if (!bytes?.length) throw new BadRequestException('กรุณาส่งไฟล์ DOCX');
    const revision = Number(dto.revision);
    return this.prisma.$transaction(async (tx) => {
      const current = await this.workingRecord(id, userId, tx);
      if (current.editorRevision !== revision || current.status !== 'DRAFT') {
        throw new ConflictException(
          'บันทึกไม่ได้ กรุณาเปิดเอกสารฉบับร่างล่าสุด',
        );
      }

      let content: AstBlock[];
      try {
        content = projectWorkingDocx(
          bytes,
          current.content as unknown as AstBlock[],
          !current.workingDocx,
        );
      } catch {
        throw new BadRequestException(
          'ไฟล์ DOCX ไม่ถูกต้องหรือไม่สามารถอ่านรหัสบล็อกได้',
        );
      }

      const result = await tx.document.updateMany({
        where: {
          id,
          userId,
          deletedAt: null,
          status: 'DRAFT',
          editorRevision: revision,
        },
        data: {
          workingDocx: new Uint8Array(bytes),
          content: content as unknown as Prisma.InputJsonValue,
          title: dto.title.trim() || 'เอกสารไม่มีชื่อ',
          editorRevision: { increment: 1 },
        },
      });
      if (result.count !== 1)
        throw new ConflictException(
          'เอกสารมีการเปลี่ยนแปลง กรุณาเปิดใหม่ก่อนบันทึก',
        );
      return { editorRevision: revision + 1 };
    });
  }

  listTrash(userId: string) {
    return this.prisma.document.findMany({
      where: { userId, status: 'TRASH', deletedAt: { not: null } },
      orderBy: [{ deletedAt: 'desc' }, { id: 'desc' }],
      select: { id: true, title: true, deletedAt: true },
    });
  }

  async restore(id: string, userId: string) {
    const document = await this.prisma.document.findFirst({
      where: { id, userId, status: 'TRASH', deletedAt: { not: null } },
      select: { statusBeforeTrash: true, editorRevision: true },
    });
    if (!document) throw new NotFoundException('ไม่พบเอกสารในถังขยะ');

    const status = document.statusBeforeTrash ?? 'DRAFT';
    const result = await this.prisma.document.updateMany({
      where: { id, userId, status: 'TRASH', editorRevision: document.editorRevision },
      data: { status, deletedAt: null, statusBeforeTrash: null },
    });
    if (result.count !== 1) throw new ConflictException('เอกสารมีการเปลี่ยนแปลง กรุณาโหลดรายการใหม่');

    return { message: 'กู้คืนเอกสารเรียบร้อยแล้ว' };
  }

  async deletePermanently(id: string, userId: string): Promise<void> {
    const { count } = await this.prisma.document.deleteMany({
      where: { id, userId, status: 'TRASH', deletedAt: { not: null } },
    });
    if (count !== 1) throw new NotFoundException('ไม่พบเอกสารในถังขยะ');
  }

  async remove(id: string, userId: string) {
    const document = await this.findOne(id, userId);
    const result = await this.prisma.document.updateMany({
      where: { id, userId, deletedAt: null, editorRevision: document.editorRevision },
      data: {
        status: 'TRASH',
        statusBeforeTrash: document.status,
        deletedAt: new Date(),
        editorRevision: { increment: 1 },
      },
    });
    if (result.count !== 1) throw new ConflictException('เอกสารมีการเปลี่ยนแปลง กรุณาโหลดรายการใหม่');

    return { message: 'ย้ายเอกสารไปถังขยะเรียบร้อยแล้ว' };
  }
}
