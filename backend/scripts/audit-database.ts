import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function inspectAll() {
  const models = [
    // Auth & Organization
    { name: 'Department', category: 'MASTER_CONFIG', preserve: true },
    { name: 'Designation', category: 'MASTER_CONFIG', preserve: true },
    { name: 'Employee', category: 'ADMIN_ACCESS', preserve: true }, // Super Admin employee must be preserved
    { name: 'User', category: 'ADMIN_ACCESS', preserve: true },     // Super Admin user must be preserved
    { name: 'Role', category: 'ADMIN_ACCESS', preserve: true },
    { name: 'Permission', category: 'ADMIN_ACCESS', preserve: true },
    { name: 'UserRole', category: 'ADMIN_ACCESS', preserve: true },
    { name: 'RolePermission', category: 'ADMIN_ACCESS', preserve: true },
    { name: 'RefreshToken', category: 'SESSION_DATA', preserve: false },
    // Master Geo & Classifications
    { name: 'Country', category: 'MASTER_CONFIG', preserve: true },
    { name: 'State', category: 'MASTER_CONFIG', preserve: true },
    { name: 'City', category: 'MASTER_CONFIG', preserve: true },
    { name: 'CustomerType', category: 'MASTER_CONFIG', preserve: true },
    { name: 'AddressType', category: 'MASTER_CONFIG', preserve: true },
    { name: 'SalesChannel', category: 'MASTER_CONFIG', preserve: true },
    { name: 'ProductCategory', category: 'MASTER_CONFIG', preserve: true },
    // Customer CRM Data (Transactional / Test)
    { name: 'Customer', category: 'BUSINESS_DATA', preserve: false },
    { name: 'CustomerAddress', category: 'BUSINESS_DATA', preserve: false },
    { name: 'CustomerImport', category: 'BUSINESS_DATA', preserve: false },
    { name: 'CustomerImportError', category: 'BUSINESS_DATA', preserve: false },
    // Orders, Sales & Payments (Transactional)
    { name: 'Order', category: 'BUSINESS_DATA', preserve: false },
    { name: 'OrderItem', category: 'BUSINESS_DATA', preserve: false },
    { name: 'OrderPayment', category: 'BUSINESS_DATA', preserve: false },
    { name: 'OrderStatusHistory', category: 'BUSINESS_DATA', preserve: false },
    { name: 'OrderRefund', category: 'BUSINESS_DATA', preserve: false },
    { name: 'OrderInvoice', category: 'BUSINESS_DATA', preserve: false },
    { name: 'OrderReturn', category: 'BUSINESS_DATA', preserve: false },
    // Product Catalog & SKUs (Business Test Data)
    { name: 'Product', category: 'BUSINESS_DATA', preserve: false },
    { name: 'ProductVariant', category: 'BUSINESS_DATA', preserve: false },
    { name: 'ProductAttribute', category: 'BUSINESS_DATA', preserve: false },
    { name: 'ProductVariantAttributeValue', category: 'BUSINESS_DATA', preserve: false },
    { name: 'ProductVariantPrice', category: 'BUSINESS_DATA', preserve: false },
    { name: 'ProductMedia', category: 'BUSINESS_DATA', preserve: false },
    // Audit & Activity Logs
    { name: 'AuditLog', category: 'LOGS', preserve: false },
  ];

  console.log('=== DAMIRA BMS DATABASE AUDIT ===\n');

  for (const m of models) {
    try {
      const clientModel = (prisma as any)[m.name.charAt(0).toLowerCase() + m.name.slice(1)];
      if (clientModel && typeof clientModel.count === 'function') {
        const count = await clientModel.count();
        console.log(`${m.name.padEnd(30)} | Count: ${String(count).padStart(6)} | Category: ${m.category.padEnd(14)} | ${m.preserve ? 'PRESERVE (Keep master config)' : 'DELETE (Transactional/Test Data)'}`);
      } else {
        console.log(`${m.name.padEnd(30)} | Model method not found on prisma`);
      }
    } catch (e: any) {
      console.log(`${m.name.padEnd(30)} | Error counting: ${e.message}`);
    }
  }

  await prisma.$disconnect();
}

inspectAll().catch(e => {
  console.error(e);
  process.exit(1);
});
