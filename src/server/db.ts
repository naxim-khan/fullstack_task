import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { reuseOrCreate, type ClientStore } from "./client-cache";

function createClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// In development, reuse one client across hot reloads, but never one built from an older
// generated client (see client-cache.ts). In production, the module is evaluated once.
const globalForPrisma = globalThis as unknown as { prismaClients?: ClientStore<PrismaClient> };

export const prisma: PrismaClient =
  process.env.NODE_ENV === "production"
    ? createClient()
    : reuseOrCreate((globalForPrisma.prismaClients ??= new Map()), PrismaClient, createClient);
