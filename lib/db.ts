import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
export const db = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = db;

export async function getSetting(ownerId: string, key: string, fallback = "") {
  const s = await db.setting.findUnique({ where: { ownerId_key: { ownerId, key } } });
  return s?.value ?? fallback;
}

export async function setSetting(ownerId: string, key: string, value: string) {
  await db.setting.upsert({
    where: { ownerId_key: { ownerId, key } },
    create: { ownerId, key, value },
    update: { value },
  });
}
