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
const announcementTitle = 'ประกาศทั่วไป';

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
  const announcementTemplate = await prisma.template.upsert({
    where: { id: ANNOUNCEMENT_TEMPLATE_ID },
    create: {
      id: ANNOUNCEMENT_TEMPLATE_ID,
      documentTypeId: announcementType.id,
      title: announcementTitle,
      defaultContent: [],
      variableDefinitions: announcementVariables,
      isSystem: true,
    },
    update: {},
    select: { isSystem: true, title: true, variableDefinitions: true },
  });
  if (announcementTemplate.isSystem) {
    const definitions = announcementTemplate.variableDefinitions;
    const updatedDefinitions = Array.isArray(definitions) ? definitions.map((field) => (
      field && typeof field === 'object' && !Array.isArray(field)
        && field.key === 'agency' && field.label === 'หน่วยงานผู้ออกประกาศ'
        ? { ...field, label: announcementVariables[0].label }
        : field
    )) : undefined;

    for (const [index, expected] of announcementVariables.entries()) {
      if (expected.required || !updatedDefinitions) continue;
      const hasKey = (field: unknown, key: string) =>
        field !== null && typeof field === 'object' && 'key' in field && field.key === key;
      if (updatedDefinitions.some((field) => hasKey(field, expected.key))) continue;

      // Insert before any later standard field while preserving existing field metadata and order.
      const laterFields = announcementVariables.slice(index + 1);
      const insertAt = updatedDefinitions.findIndex((field) =>
        laterFields.some(({ key }) => hasKey(field, key)),
      );
      updatedDefinitions.splice(insertAt === -1 ? updatedDefinitions.length : insertAt, 0, expected);
    }

    const hasUpdatedDefinitions = Array.isArray(definitions)
      && updatedDefinitions?.some((field, index) => field !== definitions[index]);
    if (announcementTemplate.title !== announcementTitle || hasUpdatedDefinitions) {
      await prisma.template.update({
        where: { id: ANNOUNCEMENT_TEMPLATE_ID },
        data: {
          title: announcementTitle,
          ...(hasUpdatedDefinitions && { variableDefinitions: updatedDefinitions }),
        },
      });
    }
  }
} finally {
  await prisma.$disconnect();
}
