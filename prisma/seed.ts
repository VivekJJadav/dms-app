import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const PERMISSIONS = [
  "document.create",
  "document.read",
  "document.update",
  "document.delete",
  "document.approve",
  "document.branch",
  "document.restore",
  "workflow.manage",
  "user.manage",
] as const;

const ROLE_PERMISSIONS: Record<string, readonly string[]> = {
  Admin: PERMISSIONS,
  Manager: PERMISSIONS.filter((p) => p !== "user.manage"),
  Employee: ["document.create", "document.read", "document.update", "document.delete", "document.restore", "document.branch", "document.approve", "workflow.manage"],
};

async function main() {
  console.log("🌱 Seeding database...");

  // Upsert permissions
  const permissionRecords: Record<string, string> = {};
  for (const name of PERMISSIONS) {
    const perm = await prisma.permission.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    permissionRecords[name] = perm.id;
  }
  console.log(`✅ ${PERMISSIONS.length} permissions seeded`);

  // Upsert roles and their permission mappings
  for (const [roleName, perms] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, description: `${roleName} role` },
    });

    for (const permName of perms) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permissionRecords[permName],
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permissionRecords[permName],
        },
      });
    }

    console.log(`✅ Role "${roleName}" seeded with ${perms.length} permissions`);
  }

  console.log("🌱 Seeding complete!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
