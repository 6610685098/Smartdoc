import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { GENERAL_DOCUMENT_CODE } from '../src/modules/documents/document-type-codes.js';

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
} finally {
  await prisma.$disconnect();
}
