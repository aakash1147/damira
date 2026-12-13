import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function cleanDatabase() {
  console.log('=== STARTING CONTROLLED BMS DATABASE RESET ===\n');

  // Explicit sequential deletions respecting foreign-key constraints
  const r1 = await prisma.orderReturn.deleteMany({});
  console.log(`✓ Deleted ${r1.count.toString().padStart(5)} records from OrderReturn`);

  const r2 = await prisma.orderRefund.deleteMany({});
  console.log(`✓ Deleted ${r2.count.toString().padStart(5)} records from OrderRefund`);

  const r2b = await prisma.orderInvoice.deleteMany({});
  console.log(`✓ Deleted ${r2b.count.toString().padStart(5)} records from OrderInvoice`);

  const r3 = await prisma.orderStatusHistory.deleteMany({});
  console.log(`✓ Deleted ${r3.count.toString().padStart(5)} records from OrderStatusHistory`);

  const r4 = await prisma.orderPayment.deleteMany({});
  console.log(`✓ Deleted ${r4.count.toString().padStart(5)} records from OrderPayment`);

  const r5 = await prisma.orderItem.deleteMany({});
  console.log(`✓ Deleted ${r5.count.toString().padStart(5)} records from OrderItem`);

  const r6 = await prisma.order.deleteMany({});
  console.log(`✓ Deleted ${r6.count.toString().padStart(5)} records from Order`);

  const r7 = await prisma.customerImportError.deleteMany({});
  console.log(`✓ Deleted ${r7.count.toString().padStart(5)} records from CustomerImportError`);

  const r8 = await prisma.customerImport.deleteMany({});
  console.log(`✓ Deleted ${r8.count.toString().padStart(5)} records from CustomerImport`);

  const r9 = await prisma.customerAddress.deleteMany({});
  console.log(`✓ Deleted ${r9.count.toString().padStart(5)} records from CustomerAddress`);

  const r10 = await prisma.customer.deleteMany({});
  console.log(`✓ Deleted ${r10.count.toString().padStart(5)} records from Customer`);

  const r11 = await prisma.productVariantPrice.deleteMany({});
  console.log(`✓ Deleted ${r11.count.toString().padStart(5)} records from ProductVariantPrice`);

  const r12 = await prisma.productVariantAttributeValue.deleteMany({});
  console.log(`✓ Deleted ${r12.count.toString().padStart(5)} records from ProductVariantAttributeValue`);

  const r13 = await prisma.productAttribute.deleteMany({});
  console.log(`✓ Deleted ${r13.count.toString().padStart(5)} records from ProductAttribute`);

  const r14 = await prisma.productMedia.deleteMany({});
  console.log(`✓ Deleted ${r14.count.toString().padStart(5)} records from ProductMedia`);

  const r15 = await prisma.productVariant.deleteMany({});
  console.log(`✓ Deleted ${r15.count.toString().padStart(5)} records from ProductVariant`);

  const r16 = await prisma.product.deleteMany({});
  console.log(`✓ Deleted ${r16.count.toString().padStart(5)} records from Product`);

  const r17 = await prisma.refreshToken.deleteMany({});
  console.log(`✓ Deleted ${r17.count.toString().padStart(5)} records from RefreshToken`);

  const r18 = await prisma.auditLog.deleteMany({});
  console.log(`✓ Deleted ${r18.count.toString().padStart(5)} records from AuditLog`);

  // Preserve Super Admin and default configuration
  console.log('\n=== VERIFYING PRESERVED SYSTEM & CONFIGURATION DATA ===');
  const userCount = await prisma.user.count();
  const empCount = await prisma.employee.count();
  const roleCount = await prisma.role.count();
  const permCount = await prisma.permission.count();
  const rolePermCount = await prisma.rolePermission.count();
  const userRoleCount = await prisma.userRole.count();
  const catCount = await prisma.productCategory.count();
  const countryCount = await prisma.country.count();
  const stateCount = await prisma.state.count();
  const cityCount = await prisma.city.count();
  const channelCount = await prisma.salesChannel.count();
  const custTypeCount = await prisma.customerType.count();
  const addrTypeCount = await prisma.addressType.count();

  console.log(`Super Admin User(s)     : ${userCount} (Target: 1)`);
  console.log(`Employees                : ${empCount} (Target: 1)`);
  console.log(`Roles                    : ${roleCount} (Target: 4)`);
  console.log(`Permissions              : ${permCount} (Target: 32)`);
  console.log(`Role-Permissions         : ${rolePermCount} (Target: 80)`);
  console.log(`User-Roles               : ${userRoleCount} (Target: 1)`);
  console.log(`Product Categories       : ${catCount} (Target: 7)`);
  console.log(`Countries                : ${countryCount} (Target: 1)`);
  console.log(`States & UTs             : ${stateCount} (Target: 36)`);
  console.log(`Cities                   : ${cityCount} (Target: 115)`);
  console.log(`Sales Channels           : ${channelCount} (Target: 7)`);
  console.log(`Customer Types           : ${custTypeCount} (Target: 6)`);
  console.log(`Address Types            : ${addrTypeCount} (Target: 5)`);

  console.log('\n✓ DATABASE RESET COMPLETE! All business/transactional records removed.');
  await prisma.$disconnect();
}

cleanDatabase().catch(e => {
  console.error(e);
  process.exit(1);
});
