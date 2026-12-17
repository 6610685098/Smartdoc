import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { GENERAL_DOCUMENT_CODE } from '../src/modules/documents/document-type-codes.js';

import {
  ANNOUNCEMENT_CODE,
  ANNOUNCEMENT_TEMPLATE_ID,
  announcementVariables,
} from '../src/modules/documents/announcement-template.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL environment variable is not defined');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const code = GENERAL_DOCUMENT_CODE;

try {
  await prisma.documentType.upsert({
    where: { code },
    create: { code, nameTh: 'เอกสารทั่วไป' },
    update: {},
  });
  const announcementType = await prisma.documentType.upsert({
    where: { code: ANNOUNCEMENT_CODE },
    create: { code: ANNOUNCEMENT_CODE, nameTh: 'ประกาศ' },
    update: {},
  });
  await prisma.template.upsert({
    where: { id: ANNOUNCEMENT_TEMPLATE_ID },
    create: {
      id: ANNOUNCEMENT_TEMPLATE_ID,
      documentTypeId: announcementType.id,
      title: 'ประกาศ',
      defaultContent: [],
      variableDefinitions: announcementVariables,
      isSystem: true,
    },
    update: {},
  });
} finally {
  await prisma.$disconnect();
}
