import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding OMS Permissions into Database...');

  const orderPermissions = [
    { module: 'ORDERS', action: 'VIEW', description: 'View order dashboard, listing, and order details' },
    { module: 'ORDERS', action: 'CREATE', description: 'Create retail, bulk, and manual orders' },
    { module: 'ORDERS', action: 'EDIT', description: 'Edit pending/draft orders and update delivery details' },
    { module: 'ORDERS', action: 'UPDATE_STATUS', description: 'Transition order statuses (pack, ship, deliver)' },
    { module: 'ORDERS', action: 'CANCEL', description: 'Cancel orders and release reserved stock' },
    { module: 'ORDERS', action: 'MANAGE_PAYMENTS', description: 'Record payments, partial payments, and mark COD remittance' },
    { module: 'ORDERS', action: 'PROCESS_RETURNS', description: 'Process customer returns and inspect stock' },
    { module: 'ORDERS', action: 'EXPORT', description: 'Export orders and analytics to Excel/CSV' },
  ];

  const createdPerms: any[] = [];
  for (const perm of orderPermissions) {
    const slug = `${perm.module}:${perm.action}`;
    const p = await prisma.permission.upsert({
      where: { slug },
      update: { description: perm.description },
      create: {
        slug,
        module: perm.module,
        action: perm.action,
        description: perm.description,
      },
    });
    createdPerms.push(p);
  }

  console.log(`✓ Upserted ${createdPerms.length} ORDERS permissions`);

  // Assign to super-admin and admin roles
  const superAdminRole = await prisma.role.findFirst({ where: { slug: 'super-admin' } });
  const adminRole = await prisma.role.findFirst({ where: { slug: 'admin' } });

  for (const p of createdPerms) {
    if (superAdminRole) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: superAdminRole.id,
            permissionId: p.id,
          },
        },
        update: {},
        create: {
          roleId: superAdminRole.id,
          permissionId: p.id,
        },
      });
    }

    if (adminRole) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: adminRole.id,
            permissionId: p.id,
          },
        },
        update: {},
        create: {
          roleId: adminRole.id,
          permissionId: p.id,
        },
      });
    }
  }

  console.log('✓ Successfully assigned all ORDERS permissions to super-admin and admin roles!');
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
