import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    include: {
      userRoles: {
        include: {
          role: {
            include: {
              rolePermissions: {
                include: {
                  permission: true,
                },
              },
            },
          },
        },
      },
    },
  });

  console.log('=== USERS & ROLES ===');
  for (const u of users) {
    console.log(`User: ${u.email} (Status: ${u.status})`);
    const roleSlugs = u.userRoles.map((r) => r.role.slug);
    console.log(`  Roles: ${roleSlugs.join(', ')}`);
    for (const r of u.userRoles) {
      const permSlugs = r.role.rolePermissions.map((rp) => rp.permission.slug);
      console.log(`  Role [${r.role.slug}] permissions (${permSlugs.length}): ${permSlugs.slice(0, 10).join(', ')}...`);
    }
  }

  const analyticsPerms = await prisma.permission.findMany({
    where: { module: 'ANALYTICS' },
  });
  console.log('\n=== ANALYTICS PERMISSIONS IN DB ===');
  console.log(analyticsPerms.map((p) => p.slug));

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
