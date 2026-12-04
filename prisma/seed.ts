import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient, Role } from "../src/generated/prisma/client";

// Local development credentials only (documented in the README).
const SEED_USERS = [
  { email: "admin@example.com", name: "Admin", password: "admin123", role: Role.ADMIN },
  { email: "alice@example.com", name: "Alice Customer", password: "customer123", role: Role.CUSTOMER },
  { email: "bob@example.com", name: "Bob Customer", password: "customer123", role: Role.CUSTOMER },
] as const;

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    for (const u of SEED_USERS) {
      // Upsert by email so re-running the seed is safe. Existing users keep their password hash.
      const passwordHash = await bcrypt.hash(u.password, 10);
      await prisma.user.upsert({
        where: { email: u.email },
        update: { name: u.name, role: u.role },
        create: { email: u.email, name: u.name, role: u.role, passwordHash },
      });
      console.log(`seeded ${u.role.padEnd(8)} ${u.email}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
