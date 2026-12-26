import { PrismaClient, Gender, EmployeeStatus, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import { INDIA_GEOGRAPHIC_CATALOG } from '../src/database/seed/geographic-catalog';

const prisma = new PrismaClient();

export async function seedMasterFixtures(dbLabel = 'ACTIVE') {
  console.log(`\n======================================================`);
  console.log(`  DAMIRA BMS: Seeding Master Fixtures [${dbLabel}]`);
  console.log(`======================================================`);

  // 1. PERMISSIONS (Full RBAC Matrix including Orders)
  console.log('1. Seeding Permissions...');
  const permissionsData = [
    // Customers
    { module: 'CUSTOMERS', action: 'VIEW', slug: 'CUSTOMERS:VIEW', description: 'View customer records and profile details' },
    { module: 'CUSTOMERS', action: 'CREATE', slug: 'CUSTOMERS:CREATE', description: 'Create new customer profiles and addresses' },
    { module: 'CUSTOMERS', action: 'EDIT', slug: 'CUSTOMERS:EDIT', description: 'Edit existing customer profiles and addresses' },
    { module: 'CUSTOMERS', action: 'DELETE', slug: 'CUSTOMERS:DELETE', description: 'Soft delete or archive customers' },
    { module: 'CUSTOMERS', action: 'IMPORT', slug: 'CUSTOMERS:IMPORT', description: 'Bulk import customers via CSV/Excel' },
    { module: 'CUSTOMERS', action: 'EXPORT', slug: 'CUSTOMERS:EXPORT', description: 'Export customer data to CSV/Excel' },

    // Employees
    { module: 'EMPLOYEES', action: 'VIEW', slug: 'EMPLOYEES:VIEW', description: 'View employee directory and details' },
    { module: 'EMPLOYEES', action: 'CREATE', slug: 'EMPLOYEES:CREATE', description: 'Onboard new company employees' },
    { module: 'EMPLOYEES', action: 'EDIT', slug: 'EMPLOYEES:EDIT', description: 'Update employee records' },
    { module: 'EMPLOYEES', action: 'DELETE', slug: 'EMPLOYEES:DELETE', description: 'Deactivate or remove employees' },

    // Users
    { module: 'USERS', action: 'VIEW', slug: 'USERS:VIEW', description: 'View user accounts and login histories' },
    { module: 'USERS', action: 'MANAGE', slug: 'USERS:MANAGE', description: 'Activate, lock or reset user accounts' },

    // Roles & Permissions
    { module: 'ROLES', action: 'VIEW', slug: 'ROLES:VIEW', description: 'View roles and their assigned permissions' },
    { module: 'ROLES', action: 'MANAGE', slug: 'ROLES:MANAGE', description: 'Create and update custom roles and permission mappings' },

    // Master Data
    { module: 'MASTER_DATA', action: 'VIEW', slug: 'MASTER_DATA:VIEW', description: 'View geographical and classification master data' },
    { module: 'MASTER_DATA', action: 'MANAGE', slug: 'MASTER_DATA:MANAGE', description: 'Add, edit, or deactivate master data items' },

    // Audit Logs
    { module: 'AUDIT_LOGS', action: 'VIEW', slug: 'AUDIT_LOGS:VIEW', description: 'Inspect system-wide change and audit history' },

    // Analytics & Market Intelligence
    { module: 'ANALYTICS', action: 'VIEW_GEO', slug: 'ANALYTICS:VIEW_GEO', description: 'View geographical sales and location analytics' },
    { module: 'ANALYTICS', action: 'VIEW_FINANCIAL', slug: 'ANALYTICS:VIEW_FINANCIAL', description: 'View financial analytics, margins, and profit breakdowns' },
    { module: 'ANALYTICS', action: 'VIEW_CUSTOMERS', slug: 'ANALYTICS:VIEW_CUSTOMERS', description: 'View customer distribution and conversion analytics' },
    { module: 'ANALYTICS', action: 'VIEW_PRODUCTS', slug: 'ANALYTICS:VIEW_PRODUCTS', description: 'View product demand and variant performance by geography' },
    { module: 'ANALYTICS', action: 'EXPORT', slug: 'ANALYTICS:EXPORT', description: 'Export geographic and financial analytics reports' },

    // Product catalogue
    { module: 'PRODUCTS', action: 'VIEW', slug: 'PRODUCTS:VIEW', description: 'View the product catalogue and SKU details' },
    { module: 'PRODUCTS', action: 'CREATE', slug: 'PRODUCTS:CREATE', description: 'Create catalogue products and variants' },
    { module: 'PRODUCTS', action: 'EDIT', slug: 'PRODUCTS:EDIT', description: 'Edit catalogue products and variants' },
    { module: 'PRODUCTS', action: 'DELETE', slug: 'PRODUCTS:DELETE', description: 'Deactivate catalogue products and variants' },
    { module: 'PRODUCTS', action: 'MANAGE_CATEGORIES', slug: 'PRODUCTS:MANAGE_CATEGORIES', description: 'Create, edit, reorder and deactivate product categories' },
    { module: 'PRODUCTS', action: 'VIEW_PRICING', slug: 'PRODUCTS:VIEW_PRICING', description: 'View SKU price lists and price history' },
    { module: 'PRODUCTS', action: 'MANAGE_PRICING', slug: 'PRODUCTS:MANAGE_PRICING', description: 'Create SKU price tiers and price history' },
    { module: 'PRODUCTS', action: 'EXPORT', slug: 'PRODUCTS:EXPORT', description: 'Export the filtered product catalogue' },

    // Orders Management
    { module: 'ORDERS', action: 'VIEW', slug: 'ORDERS:VIEW', description: 'View orders and order dashboard' },
    { module: 'ORDERS', action: 'CREATE', slug: 'ORDERS:CREATE', description: 'Create new customer orders' },
    { module: 'ORDERS', action: 'EDIT', slug: 'ORDERS:EDIT', description: 'Update order details and line items' },
    { module: 'ORDERS', action: 'UPDATE_STATUS', slug: 'ORDERS:UPDATE_STATUS', description: 'Transition order workflow status' },
    { module: 'ORDERS', action: 'CANCEL', slug: 'ORDERS:CANCEL', description: 'Cancel orders' },
    { module: 'ORDERS', action: 'PROCESS_RETURN', slug: 'ORDERS:PROCESS_RETURN', description: 'Process customer returns and refunds' },
    { module: 'ORDERS', action: 'RECORD_PAYMENT', slug: 'ORDERS:RECORD_PAYMENT', description: 'Record payments and reconcile COD' },
    { module: 'ORDERS', action: 'EXPORT', slug: 'ORDERS:EXPORT', description: 'Export orders and dispatch reports' },

    // Expense Management
    { module: 'EXPENSES', action: 'VIEW', slug: 'EXPENSES:VIEW', description: 'View expense records, summaries, and reports' },
    { module: 'EXPENSES', action: 'CREATE', slug: 'EXPENSES:CREATE', description: 'Create expense entries and upload receipts' },
    { module: 'EXPENSES', action: 'EDIT', slug: 'EXPENSES:EDIT', description: 'Edit and confirm expense entries' },
    { module: 'EXPENSES', action: 'DELETE', slug: 'EXPENSES:DELETE', description: 'Delete expense entries' },
    { module: 'EXPENSES', action: 'MANAGE_CATEGORIES', slug: 'EXPENSES:MANAGE_CATEGORIES', description: 'Create, edit, and deactivate expense categories' },
    { module: 'EXPENSES', action: 'MANAGE_RECURRING', slug: 'EXPENSES:MANAGE_RECURRING', description: 'Create and manage recurring expense templates' },
    { module: 'EXPENSES', action: 'EXPORT', slug: 'EXPENSES:EXPORT', description: 'Export expense data and reports' },

    // Influencer Management
    { module: 'INFLUENCERS', action: 'VIEW', slug: 'INFLUENCERS:VIEW', description: 'View influencer records and payment history' },
    { module: 'INFLUENCERS', action: 'CREATE', slug: 'INFLUENCERS:CREATE', description: 'Create influencer records' },
    { module: 'INFLUENCERS', action: 'EDIT', slug: 'INFLUENCERS:EDIT', description: 'Edit influencer records and status' },
    { module: 'INFLUENCERS', action: 'MANAGE_PAYMENTS', slug: 'INFLUENCERS:MANAGE_PAYMENTS', description: 'Record and edit influencer payments' },
    { module: 'INFLUENCERS', action: 'VIEW_REPORTS', slug: 'INFLUENCERS:VIEW_REPORTS', description: 'View influencer payment and overview reports' },

    // Reports & Settings
    { module: 'REPORTS', action: 'VIEW', slug: 'REPORTS:VIEW', description: 'View business analytics and dashboard summaries' },
    { module: 'REPORTS', action: 'MANAGE_TARGETS', slug: 'REPORTS:MANAGE_TARGETS', description: 'Set and edit monthly business targets' },
    { module: 'SETTINGS', action: 'MANAGE', slug: 'SETTINGS:MANAGE', description: 'Configure global system settings' },
  ];

  for (const perm of permissionsData) {
    await prisma.permission.upsert({
      where: { slug: perm.slug },
      update: { description: perm.description },
      create: perm,
    });
  }
  console.log(`   Synced ${permissionsData.length} permissions.`);

  // 2. ROLES
  console.log('2. Seeding Roles...');
  const rolesData = [
    { name: 'Super Administrator', slug: 'super-admin', description: 'Full unrestricted system access across all business modules' },
    { name: 'Administrator', slug: 'admin', description: 'Complete administrative access excluding root system destruction' },
    { name: 'Operations Manager', slug: 'manager', description: 'Manages sales, customer accounts, orders and reports' },
    { name: 'Sales / Operations Staff', slug: 'employee', description: 'Basic operational data entry, order fulfillment and customer interaction' },
  ];

  const roleMap: Record<string, string> = {};
  for (const r of rolesData) {
    const role = await prisma.role.upsert({
      where: { slug: r.slug },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roleMap[r.slug] = role.id;
  }

  // 3. MAP ROLE PERMISSIONS
  console.log('3. Mapping Role Permissions...');
  const allPermissions = await prisma.permission.findMany();

  // Super Admin gets 100%
  for (const p of allPermissions) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: roleMap['super-admin'], permissionId: p.id } },
      update: {},
      create: { roleId: roleMap['super-admin'], permissionId: p.id },
    });
  }

  // Admin gets all except SETTINGS:MANAGE
  for (const p of allPermissions) {
    if (p.slug !== 'SETTINGS:MANAGE') {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roleMap['admin'], permissionId: p.id } },
        update: {},
        create: { roleId: roleMap['admin'], permissionId: p.id },
      });
    }
  }

  // Manager permissions
  const managerSlugs = [
    'CUSTOMERS:VIEW', 'CUSTOMERS:CREATE', 'CUSTOMERS:EDIT', 'CUSTOMERS:IMPORT', 'CUSTOMERS:EXPORT',
    'EMPLOYEES:VIEW', 'REPORTS:VIEW', 'REPORTS:MANAGE_TARGETS', 'MASTER_DATA:VIEW',
    'ANALYTICS:VIEW_GEO', 'ANALYTICS:VIEW_FINANCIAL', 'ANALYTICS:VIEW_CUSTOMERS', 'ANALYTICS:VIEW_PRODUCTS', 'ANALYTICS:EXPORT',
    'PRODUCTS:VIEW', 'PRODUCTS:CREATE', 'PRODUCTS:EDIT', 'PRODUCTS:VIEW_PRICING', 'PRODUCTS:EXPORT',
    'ORDERS:VIEW', 'ORDERS:CREATE', 'ORDERS:EDIT', 'ORDERS:UPDATE_STATUS', 'ORDERS:CANCEL', 'ORDERS:PROCESS_RETURN', 'ORDERS:RECORD_PAYMENT', 'ORDERS:EXPORT',
    'EXPENSES:VIEW', 'EXPENSES:CREATE', 'EXPENSES:EDIT', 'EXPENSES:MANAGE_CATEGORIES', 'EXPENSES:MANAGE_RECURRING', 'EXPENSES:EXPORT'
  ];
  for (const p of allPermissions.filter((perm) => managerSlugs.includes(perm.slug))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: roleMap['manager'], permissionId: p.id } },
      update: {},
      create: { roleId: roleMap['manager'], permissionId: p.id },
    });
  }

  // Employee permissions
  const employeeSlugs = [
    'CUSTOMERS:VIEW', 'CUSTOMERS:CREATE', 'PRODUCTS:VIEW',
    'ORDERS:VIEW', 'ORDERS:CREATE', 'ORDERS:UPDATE_STATUS', 'ORDERS:RECORD_PAYMENT',
    'EXPENSES:VIEW', 'EXPENSES:CREATE', 'EXPENSES:EDIT'
  ];
  for (const p of allPermissions.filter((perm) => employeeSlugs.includes(perm.slug))) {
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: roleMap['employee'], permissionId: p.id } },
      update: {},
      create: { roleId: roleMap['employee'], permissionId: p.id },
    });
  }

  // 4. DEPARTMENTS & DESIGNATIONS
  console.log('4. Seeding Departments & Designations...');
  const departmentsData = [
    { name: 'Executive Leadership', code: 'EXEC', description: 'Board of Directors & Senior Executives' },
    { name: 'Operations & Supply Chain', code: 'OPS', description: 'Warehousing, Logistics & Procurement' },
    { name: 'Sales & Customer Relations', code: 'SALES', description: 'Retail, B2B & Omnichannel Commerce' },
    { name: 'Finance & Accounting', code: 'FIN', description: 'Financial Auditing, Billing & Tax' },
    { name: 'Quality Assurance & Food Lab', code: 'QA', description: 'FSSAI Compliance, Lab Testing & Standards' },
    { name: 'Technology & Digital Commerce', code: 'TECH', description: 'Software Engineering, BMS & Web Portals' },
  ];
  const deptMap: Record<string, string> = {};
  for (const d of departmentsData) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name, description: d.description },
      create: d,
    });
    deptMap[d.code] = dept.id;
  }

  const designationsData = [
    { title: 'Managing Director & Founder', code: 'MD', description: 'Principal Executive Officer' },
    { title: 'Chief Operations Officer', code: 'COO', description: 'Head of Supply Chain & Manufacturing' },
    { title: 'Head of Sales & Distribution', code: 'HSD', description: 'Leads National & International Sales' },
    { title: 'Supply Chain Manager', code: 'SCM', description: 'Warehouse & Fulfillment Lead' },
    { title: 'Senior Quality Auditor', code: 'SQA', description: 'Food Safety Officer' },
    { title: 'Commerce Operations Specialist', code: 'COS', description: 'Order Processing & Customer Success' },
  ];
  const desigMap: Record<string, string> = {};
  for (const d of designationsData) {
    const desig = await prisma.designation.upsert({
      where: { code: d.code },
      update: { title: d.title, description: d.description },
      create: d,
    });
    desigMap[d.code] = desig.id;
  }

  // 5. CUSTOMER TYPES & ADDRESS TYPES
  console.log('5. Seeding Customer Types & Address Types...');
  const customerTypesData = [
    { name: 'Direct Retail Consumer', code: 'RETAIL', description: 'Individual D2C customer' },
    { name: 'Wholesale Buyer', code: 'WHOLESALE', description: 'High-volume commercial purchaser' },
    { name: 'B2B Corporate Client', code: 'B2B', description: 'Corporate partner with GSTIN' },
    { name: 'Institutional Buyer', code: 'INSTITUTIONAL', description: 'Hotels, catering, institutional buyers' },
    { name: 'Distributor / Stockist', code: 'DISTRIBUTOR', description: 'Regional authorized distributor' },
    { name: 'Export Client', code: 'EXPORT', description: 'International cross-border buyer' },
  ];
  for (const ct of customerTypesData) {
    await prisma.customerType.upsert({
      where: { code: ct.code },
      update: { name: ct.name, description: ct.description },
      create: ct,
    });
  }

  const addressTypesData = [
    { name: 'Home Address', code: 'HOME', description: 'Residential delivery destination' },
    { name: 'Office / Business', code: 'OFFICE', description: 'Commercial office premises' },
    { name: 'Primary Billing Address', code: 'BILLING', description: 'Address for tax invoices and statutory reporting' },
    { name: 'Shipping / Delivery Address', code: 'SHIPPING', description: 'Primary physical parcel delivery point' },
    { name: 'Central Warehouse / Hub', code: 'WAREHOUSE', description: 'Bulk cargo receiving depot or warehouse' },
  ];
  for (const at of addressTypesData) {
    await prisma.addressType.upsert({
      where: { code: at.code },
      update: { name: at.name, description: at.description },
      create: at,
    });
  }

  // 5B. DEFAULT EXPENSE CATEGORIES
  console.log('5B. Seeding Default Expense Categories...');
  const expenseCategoriesData = [
    { name: 'Rent & Utilities', code: 'RENT_UTILITIES', description: 'Shop rent, electricity, internet and water' },
    { name: 'Marketing & Advertising', code: 'MARKETING_ADVERTISING', description: 'Meta Ads, Google Ads and influencer marketing' },
    { name: 'Software & AI', code: 'SOFTWARE_AI', description: 'AI tools, hosting and software subscriptions' },
    { name: 'Equipment & Machinery', code: 'EQUIPMENT_MACHINERY', description: 'Machine purchases, repairs and equipment' },
    { name: 'Packaging', code: 'PACKAGING', description: 'Pouches, labels, boxes and outer packaging' },
    { name: 'Raw Materials', code: 'RAW_MATERIALS', description: 'Ingredients, powders and raw material purchases' },
    { name: 'Transportation', code: 'TRANSPORTATION', description: 'Courier, fuel and delivery' },
    { name: 'Salaries & Labour', code: 'SALARIES_LABOUR', description: 'Staff salary, helpers and labour' },
    { name: 'Office Expenses', code: 'OFFICE_EXPENSES', description: 'Stationery, printing and office supplies' },
    { name: 'Professional Services', code: 'PROFESSIONAL_SERVICES', description: 'CA, legal and consultancy' },
    { name: 'Maintenance & Repairs', code: 'MAINTENANCE_REPAIRS', description: 'Equipment and office maintenance' },
    { name: 'Influencer Expense', code: 'INFLUENCER_EXPENSE', description: 'Payments made to influencers and creators' },
    { name: 'Miscellaneous', code: 'MISCELLANEOUS', description: 'Other business expenses' },
  ];
  for (const category of expenseCategoriesData) {
    await prisma.expenseCategory.upsert({
      where: { code: category.code },
      update: { name: category.name, description: category.description, isActive: true },
      create: category,
    });
  }

  // 6. GEOGRAPHY (Country, 36 States/UTs & All 115 Cities)
  console.log('6. Seeding Comprehensive India Geography (States & Cities)...');
  const india = await prisma.country.upsert({
    where: { iso2: 'IN' },
    update: { name: 'India', iso3: 'IND', phoneCode: '+91' },
    create: {
      name: 'India',
      iso2: 'IN',
      iso3: 'IND',
      phoneCode: '+91',
    },
  });

  let totalStatesCount = 0;
  let totalCitiesCount = 0;

  for (const stateItem of INDIA_GEOGRAPHIC_CATALOG) {
    const state = await prisma.state.upsert({
      where: { countryId_code: { countryId: india.id, code: stateItem.code } },
      update: { name: stateItem.name, gstCode: stateItem.gstCode },
      create: {
        countryId: india.id,
        name: stateItem.name,
        code: stateItem.code,
        gstCode: stateItem.gstCode,
      },
    });
    totalStatesCount++;

    for (const cityItem of stateItem.cities) {
      await prisma.city.upsert({
        where: { stateId_name: { stateId: state.id, name: cityItem.name } },
        update: {},
        create: {
          stateId: state.id,
          name: cityItem.name,
        },
      });
      totalCitiesCount++;
    }
  }
  console.log(`   Synced ${totalStatesCount} States/UTs and ${totalCitiesCount} Cities across India.`);

  // 7. SUPER ADMIN USER
  console.log('7. Seeding Super Admin User...');
  const adminEmail = 'admin@damira.com';
  const adminEmpCode = 'DAMIRA-EMP-001';

  let employee = await prisma.employee.findUnique({
    where: { employeeCode: adminEmpCode },
  });

  if (!employee) {
    employee = await prisma.employee.create({
      data: {
        employeeCode: adminEmpCode,
        firstName: 'Gupta',
        lastName: 'Admin',
        email: adminEmail,
        mobile: '+919876543210',
        gender: Gender.MALE,
        dateOfJoining: new Date('2024-01-01'),
        departmentId: deptMap['EXEC'],
        designationId: desigMap['MD'],
        status: EmployeeStatus.ACTIVE,
        notes: 'Founder & Super Administrator of DAMIRA by Gupta',
      },
    });
  }

  const hashedPassword = await argon2.hash('DamiraAdmin2026!');

  let user = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        employeeId: employee.id,
        username: 'superadmin',
        email: adminEmail,
        passwordHash: hashedPassword,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      },
    });
  } else {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hashedPassword,
        status: UserStatus.ACTIVE,
      },
    });
  }

  // Ensure role link
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: roleMap['super-admin'] } },
    update: {},
    create: {
      userId: user.id,
      roleId: roleMap['super-admin'],
    },
  });
  console.log(`   Super Admin verified: ${adminEmail} (Role: super-admin)`);

  // 8. SALES CHANNELS
  console.log('8. Seeding Sales Channels...');
  const salesChannelsData = [
    { name: 'Own Website', code: 'WEBSITE', description: 'DAMIRA Official Direct-to-Consumer Portal' },
    { name: 'Amazon India', code: 'AMAZON', description: 'Amazon Prime Marketplace Storefront' },
    { name: 'Flipkart', code: 'FLIPKART', description: 'Flipkart Brand Store' },
    { name: 'Meesho', code: 'MEESHO', description: 'Meesho Reseller Commerce' },
    { name: 'Instagram Direct', code: 'INSTAGRAM', description: 'Social Commerce & Direct Messaging' },
    { name: 'WhatsApp Commerce', code: 'WHATSAPP', description: 'WhatsApp Business Catalog & Conversational Sales' },
    { name: 'Offline / Retail', code: 'OFFLINE', description: 'Physical Boutique & Retail Outlets' },
    { name: 'Wholesale / Bulk Sales', code: 'BULK', description: 'Wholesale, Distributor & Bulk Trade Orders' },
    { name: 'Other Channels', code: 'OTHER', description: 'Other Offline, Referral & Partner Channels' },
  ];

  for (const sc of salesChannelsData) {
    await prisma.salesChannel.upsert({
      where: { code: sc.code },
      update: { name: sc.name, description: sc.description },
      create: sc,
    });
  }
  console.log(`   Synced ${salesChannelsData.length} Sales Channels.`);

  // 9. PRODUCT CATEGORIES (Master Taxonomy)
  console.log('9. Seeding Product Categories...');
  const productCategoriesData = [
    { name: 'Fruit Powders', code: 'FRUIT_POWDERS', description: 'Spray-dried natural fruit powders (Mango, Banana, Chikoo, Pineapple, Apple)' },
    { name: 'Vegetable Powders', code: 'VEG_POWDERS', description: 'Dehydrated organic vegetable powders (Beetroot, Tomato, Spinach, Onion, Garlic)' },
    { name: 'Spice & Herbal Powders', code: 'SPICE_POWDERS', description: 'Traditional culinary and medicinal ground spices (Ginger, Turmeric, Cumin)' },
    { name: 'Superfood Powders', code: 'SUPERFOOD_POWDERS', description: 'Concentrated nutrient-dense superfoods (Moringa, Spirulina, Wheatgrass)' },
    { name: 'Royal Spices & Saffron', code: 'SPICES', description: 'Pure Grade-A Kashmiri Spices & GI-Tagged Saffron' },
    { name: 'Dry Fruits & Gourmet Nuts', code: 'DRY_FRUITS', description: 'High-altitude Kashmiri Mamra Almonds & Walnuts' },
    { name: 'Organic Honey & Wellness', code: 'HONEY_WELLNESS', description: 'Raw unprocessed forest honey & natural herbal infusions' },
  ];

  for (const cat of productCategoriesData) {
    await prisma.productCategory.upsert({
      where: { code: cat.code },
      update: { name: cat.name, description: cat.description },
      create: cat,
    });
  }
  console.log(`   Synced ${productCategoriesData.length} Product Categories.`);

  console.log(`======================================================`);
  console.log(`  Master Fixtures Seeded Successfully for [${dbLabel}]`);
  console.log(`======================================================\n`);
}

async function main() {
  const dbUrl = process.env.DATABASE_URL || '';
  const label = dbUrl.includes('prod') ? 'PRODUCTION' : 'DEVELOPMENT';
  await seedMasterFixtures(label);
}

if (require.main === module) {
  main()
    .catch((e) => {
      console.error('Error during master fixtures seeding:', e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
