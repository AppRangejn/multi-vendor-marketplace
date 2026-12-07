import type { Prisma } from '#generated/prisma/client.js';

/** Client passed into repositories inside `prisma.$transaction(async (tx) => …)`. */
export type PrismaTransactionClient = Prisma.TransactionClient;
