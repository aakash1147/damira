import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient, EmployeeStatus, Gender, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';
import * as ExcelJS from 'exceljs';
import request = require('supertest');
import { AppModule } from '../src/app.module';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';

const prisma = new PrismaClient();

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

async function main() {
  const tag = `T${Date.now().toString().slice(-6)}`;
  console.log(`\n=== DAMIRA STOCK MANAGEMENT E2E VERIFICATION (${tag}) ===\n`);

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app: INestApplication = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  await app.init();

  const server = app.getHttpServer();

  // Track created test entities for guaranteed cleanup
  let productId = '';
  const variantIds: string[] = [];
  let customerId = '';
  let orderId1 = '';
  let orderId2 = '';
  let testEmpId = '';
  let testUserId = '';
  const createdStockEntryIds: string[] = [];
  const createdStockCountIds: string[] = [];
  const createdImportIds: string[] = [];

  try {
    // Login as superadmin
    const loginRes = await request(server)
      .post('/api/v1/auth/login')
      .send({ username: 'admin@damira.com', password: 'DamiraAdmin2026!' })
      .expect(200);
    const adminToken = loginRes.body.data.accessToken as string;
    assert(adminToken, 'SuperAdmin login token missing');

    // Get category + channel + warehouse
    const category = await prisma.productCategory.findFirst({ where: { isActive: true } });
    assert(category, 'No active product category found');
    const warehouse = await prisma.warehouse.findFirst({ where: { isDefault: true } });
    assert(warehouse, 'No default warehouse found');

    // ------------------------------------------------------------------
    // TEST 1: Create Mango Powder with 4 variants + Initial Bulk Opening Stock
    // ------------------------------------------------------------------
    console.log('Test 1: Creating test Mango Powder (4 variants) & posting Bulk Opening Stock...');
    const prodRes = await request(server)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `__TEST_INV_Mango Powder ${tag}`,
        productCode: `TMNG-${tag}`,
        categoryId: category.id,
        brand: 'DAMIRA by Gupta',
        batchTrackingEnabled: true,
        variants: [
          { name: '50g', sku: `TMNG-${tag}-050`, netQuantity: 50, quantityUnit: 'g', mrp: 129, sellingPrice: 99, purchaseCost: 40, packagingCost: 10, reorderLevel: 20, openingStock: 0 },
          { name: '100g', sku: `TMNG-${tag}-100`, netQuantity: 100, quantityUnit: 'g', mrp: 219, sellingPrice: 179, purchaseCost: 70, packagingCost: 15, reorderLevel: 20, openingStock: 0 },
          { name: '200g', sku: `TMNG-${tag}-200`, netQuantity: 200, quantityUnit: 'g', mrp: 399, sellingPrice: 329, purchaseCost: 130, packagingCost: 20, reorderLevel: 15, openingStock: 0 },
          { name: '500g', sku: `TMNG-${tag}-500`, netQuantity: 500, quantityUnit: 'g', mrp: 899, sellingPrice: 749, purchaseCost: 300, packagingCost: 30, reorderLevel: 10, openingStock: 0 },
        ],
      })
      .expect(201);

    productId = prodRes.body.data.id;
    const variants = prodRes.body.data.variants as { id: string; sku: string; name: string }[];
    variants.forEach((v) => variantIds.push(v.id));
    const v50 = variants.find((v) => v.name === '50g')!;
    const v100 = variants.find((v) => v.name === '100g')!;
    const v200 = variants.find((v) => v.name === '200g')!;
    const v500 = variants.find((v) => v.name === '500g')!;

    const openingRes = await request(server)
      .post('/api/v1/inventory/stock-entries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entryType: 'OPENING_STOCK',
        warehouseId: warehouse.id,
        notes: 'Initial bulk opening stock',
        postImmediately: true,
        items: [
          { variantId: v50.id, adjustmentMode: 'SET_ACTUAL', enteredQuantity: 100 },
          { variantId: v100.id, adjustmentMode: 'SET_ACTUAL', enteredQuantity: 80 },
          { variantId: v200.id, adjustmentMode: 'SET_ACTUAL', enteredQuantity: 50 },
          { variantId: v500.id, adjustmentMode: 'SET_ACTUAL', enteredQuantity: 20 },
        ],
      })
      .expect(201);
    createdStockEntryIds.push(openingRes.body.data.id);

    const b50 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    const b100 = await request(server).get(`/api/v1/inventory/sku/${v100.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    const b200 = await request(server).get(`/api/v1/inventory/sku/${v200.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    const b500 = await request(server).get(`/api/v1/inventory/sku/${v500.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(b50.body.data.onHandStock === 100 && b50.body.data.availableStock === 100, '50g opening stock mismatch');
    assert(b100.body.data.onHandStock === 80, '100g opening stock mismatch');
    assert(b200.body.data.onHandStock === 50, '200g opening stock mismatch');
    assert(b500.body.data.onHandStock === 20, '500g opening stock mismatch');

    // Verify opening stock cannot be added twice
    await request(server)
      .post('/api/v1/inventory/stock-entries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entryType: 'OPENING_STOCK',
        warehouseId: warehouse.id,
        postImmediately: true,
        items: [{ variantId: v50.id, adjustmentMode: 'SET_ACTUAL', enteredQuantity: 200 }],
      })
      .expect(400);
    console.log('   ✓ Test 1 passed (all 4 SKU opening balances verified + duplicate opening stock blocked)');

    // ------------------------------------------------------------------
    // TEST 2: Bulk Adjustment (including unchanged row omitted from ledger)
    // ------------------------------------------------------------------
    console.log('Test 2: Bulk adjustment + unchanged row exclusion...');
    const bulkAdjRes = await request(server)
      .post('/api/v1/inventory/stock-entries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entryType: 'PURCHASE_STOCK',
        warehouseId: warehouse.id,
        postImmediately: true,
        items: [
          { variantId: v100.id, adjustmentMode: 'DELTA', enteredQuantity: 20 }, // 80 -> 100
          { variantId: v200.id, adjustmentMode: 'DELTA', enteredQuantity: 10 }, // 50 -> 60
          { variantId: v500.id, adjustmentMode: 'DELTA', enteredQuantity: 0 },  // unchanged!
        ],
      })
      .expect(201);
    createdStockEntryIds.push(bulkAdjRes.body.data.id);
    assert(bulkAdjRes.body.data.movements.length === 2, 'Unchanged row should not create a movement');
    console.log('   ✓ Test 2 passed');

    // ------------------------------------------------------------------
    // TEST 3: Physical Stock Count (100 -> 85 gives -15 movement; 0 variance skipped)
    // ------------------------------------------------------------------
    console.log('Test 3: Physical Stock Count & variance reconciliation...');
    const countRes = await request(server)
      .post('/api/v1/inventory/stock-counts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: `Audit ${tag}`,
        warehouseId: warehouse.id,
        variantIds: [v50.id, v100.id],
      })
      .expect(201);
    const countId = countRes.body.data.id as string;
    createdStockCountIds.push(countId);

    await request(server)
      .put(`/api/v1/inventory/stock-counts/${countId}/items`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        items: [
          { variantId: v50.id, countedStock: 85 },   // 100 -> 85 (-15)
          { variantId: v100.id, countedStock: 100 }, // 100 -> 100 (0 variance)
        ],
        submit: true,
      })
      .expect(200);

    const approveRes = await request(server)
      .post(`/api/v1/inventory/stock-counts/${countId}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ notes: 'Monthly reconciliation' })
      .expect(200);
    if (approveRes.body.data.postedStockEntryId) {
      createdStockEntryIds.push(approveRes.body.data.postedStockEntryId);
    }

    const afterCount50 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterCount50.body.data.onHandStock === 85, `Expected 85 after stock count, got ${afterCount50.body.data.onHandStock}`);
    console.log('   ✓ Test 3 passed (100 -> 85 variance posted, 0-variance skipped)');

    // ------------------------------------------------------------------
    // TEST 4: Individual SKU Adjustment (+20: 85 -> 105)
    // ------------------------------------------------------------------
    console.log('Test 4: Individual SKU adjustment...');
    const indivRes = await request(server)
      .post('/api/v1/inventory/adjust')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        variantId: v50.id,
        warehouseId: warehouse.id,
        method: 'INCREASE',
        quantity: 20,
        reason: 'Production',
      })
      .expect(201);
    createdStockEntryIds.push(indivRes.body.data.id);
    const afterIndiv50 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterIndiv50.body.data.onHandStock === 105, `Expected 105, got ${afterIndiv50.body.data.onHandStock}`);
    console.log('   ✓ Test 4 passed');

    // ------------------------------------------------------------------
    // TEST 5: Excel Import (valid + invalid/duplicate rejection + error report)
    // ------------------------------------------------------------------
    console.log('Test 5: Excel import validation, posting, and error report...');
    const wbInvalid = new ExcelJS.Workbook();
    const wsInvalid = wbInvalid.addWorksheet('Sheet1');
    wsInvalid.addRow(['SKU', 'Product Name', 'Variant', 'Quantity', 'Entry Type', 'Notes']);
    wsInvalid.addRow([v500.sku, 'Mango', '500g', 10, 'Purchase Stock', 'Valid row']);
    wsInvalid.addRow([v500.sku, 'Mango', '500g', 5, 'Purchase Stock', 'Duplicate SKU']);
    wsInvalid.addRow(['NON-EXISTENT-SKU-999', 'Fake', '1kg', 10, 'Purchase Stock', 'Bad SKU']);
    const invalidBuf = Buffer.from(await wbInvalid.xlsx.writeBuffer());

    const prevInvalid = await request(server)
      .post(`/api/v1/inventory/import/preview?warehouseId=${warehouse.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', invalidBuf, 'bad_import.xlsx')
      .expect(201);
    assert(prevInvalid.body.data.invalidRows === 2, 'Expected 2 invalid rows in preview');

    const confInvalid = await request(server)
      .post('/api/v1/inventory/import/confirm')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: prevInvalid.body.data.rows,
        warehouseId: warehouse.id,
        fileName: 'bad_import.xlsx',
        fileSize: invalidBuf.length,
      })
      .expect(200);
    assert(confInvalid.body.data.posted === false, 'Invalid import must not post');
    createdImportIds.push(confInvalid.body.data.importId);

    // Download Excel error report
    await request(server)
      .get(`/api/v1/inventory/import/${confInvalid.body.data.importId}/error-report`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Valid Excel import
    const wbValid = new ExcelJS.Workbook();
    const wsValid = wbValid.addWorksheet('Sheet1');
    wsValid.addRow(['SKU', 'Product Name', 'Variant', 'Quantity', 'Entry Type', 'Notes', 'Batch Number', 'Expiry Date']);
    wsValid.addRow([v500.sku, 'Mango', '500g', 15, 'Purchase Stock', 'Import batch', `BATCH-${tag}`, '2027-12-31']);
    const validBuf = Buffer.from(await wbValid.xlsx.writeBuffer());

    const prevValid = await request(server)
      .post(`/api/v1/inventory/import/preview?warehouseId=${warehouse.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', validBuf, 'good_import.xlsx')
      .expect(201);
    assert(prevValid.body.data.invalidRows === 0, 'Expected 0 invalid rows');

    const confValid = await request(server)
      .post('/api/v1/inventory/import/confirm')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        rows: prevValid.body.data.rows,
        warehouseId: warehouse.id,
        fileName: 'good_import.xlsx',
        fileSize: validBuf.length,
        idempotencyKey: `IMP-KEY-${tag}`,
      })
      .expect(200);
    assert(confValid.body.data.posted === true, 'Valid import should post');
    createdImportIds.push(confValid.body.data.importId);
    confValid.body.data.stockEntries.forEach((e: { id: string }) => createdStockEntryIds.push(e.id));

    const afterImp500 = await request(server).get(`/api/v1/inventory/sku/${v500.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterImp500.body.data.onHandStock === 35, `Expected 35 (20+15), got ${afterImp500.body.data.onHandStock}`);
    console.log('   ✓ Test 5 passed');

    // ------------------------------------------------------------------
    // TEST 6: Duplicate Protection (cannot post DRAFT entry twice)
    // ------------------------------------------------------------------
    console.log('Test 6: Duplicate entry posting protection...');
    const draftRes = await request(server)
      .post('/api/v1/inventory/stock-entries')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        entryType: 'OTHER_ADDITION',
        warehouseId: warehouse.id,
        postImmediately: false,
        items: [{ variantId: v200.id, adjustmentMode: 'DELTA', enteredQuantity: 5 }],
      })
      .expect(201);
    const draftId = draftRes.body.data.id as string;
    createdStockEntryIds.push(draftId);

    await request(server).post(`/api/v1/inventory/stock-entries/${draftId}/post`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    await request(server).post(`/api/v1/inventory/stock-entries/${draftId}/post`).set('Authorization', `Bearer ${adminToken}`).expect(409);
    console.log('   ✓ Test 6 passed');

    // ------------------------------------------------------------------
    // TEST 7: Orders Integration (Reserve -> Ship -> Cancel -> Return Restock)
    // ------------------------------------------------------------------
    console.log('Test 7: Orders integration (reserve, dispatch, cancel, QC return)...');
    const custType = await prisma.customerType.findFirst();
    const tempCust = await prisma.customer.create({
      data: {
        customerCode: `TCUST-${tag}`,
        customerTypeId: custType!.id,
        firstName: 'Test',
        lastName: 'Buyer',
        mobile: `+9199${tag.slice(1).padEnd(8, '0').slice(0, 8)}`,
      },
    });
    customerId = tempCust.id;

    // Order 1: qty 5 of v50 (current 105 -> reserved 5, avail 100)
    const ord1 = await request(server)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId,
        channelCode: 'WEBSITE',
        orderType: 'RETAIL',
        items: [{ variantId: v50.id, quantity: 5 }],
      })
      .expect(201);
    orderId1 = ord1.body.data.id;

    const afterOrd1 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterOrd1.body.data.reservedStock === 5 && afterOrd1.body.data.availableStock === 100, 'Reservation balance mismatch');

    // Ship Order 1 -> onHand 100, reserved 0, avail 100
    await request(server)
      .patch(`/api/v1/orders/${orderId1}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SHIPPED', courierName: 'BlueDart', trackingNumber: `BD-${tag}` })
      .expect(200);

    const afterShip1 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterShip1.body.data.onHandStock === 100 && afterShip1.body.data.reservedStock === 0 && afterShip1.body.data.availableStock === 100, 'Dispatch deduction mismatch');

    // Return Order 1 with restockApproved = true -> onHand 105, avail 105
    await request(server)
      .post(`/api/v1/orders/${orderId1}/returns`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Wrong pack', refundAmount: 495, restockApproved: true })
      .expect(201);
    const afterRet1 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterRet1.body.data.onHandStock === 105, 'Return restock mismatch');

    // Order 2: reserve 10, then cancel -> released
    const ord2 = await request(server)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customerId,
        channelCode: 'WEBSITE',
        orderType: 'RETAIL',
        items: [{ variantId: v50.id, quantity: 10 }],
      })
      .expect(201);
    orderId2 = ord2.body.data.id;
    await request(server)
      .patch(`/api/v1/orders/${orderId2}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'CANCELLED', reason: 'Customer cancelled' })
      .expect(200);
    const afterCancel2 = await request(server).get(`/api/v1/inventory/sku/${v50.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterCancel2.body.data.reservedStock === 0 && afterCancel2.body.data.availableStock === 105, 'Cancellation release mismatch');
    console.log('   ✓ Test 7 passed');

    // ------------------------------------------------------------------
    // TEST 8: Purchase Goods Receipt Integration (duplicate receipt idempotent)
    // ------------------------------------------------------------------
    console.log('Test 8: Purchase receipt integration & duplicate protection...');
    const poPayload = {
      purchaseOrderReference: `PO-${tag}`,
      supplierName: 'Ratnagiri Agro',
      warehouseId: warehouse.id,
      items: [{ variantId: v100.id, quantityReceived: 25 }],
    };
    const po1 = await request(server).post('/api/v1/inventory/purchase-receipt').set('Authorization', `Bearer ${adminToken}`).send(poPayload).expect(201);
    createdStockEntryIds.push(po1.body.data.id);
    await request(server).post('/api/v1/inventory/purchase-receipt').set('Authorization', `Bearer ${adminToken}`).send(poPayload).expect(201);
    const afterPo = await request(server).get(`/api/v1/inventory/sku/${v100.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterPo.body.data.onHandStock === 125, `Expected 125 (100+25 once), got ${afterPo.body.data.onHandStock}`);
    console.log('   ✓ Test 8 passed');

    // ------------------------------------------------------------------
    // TEST 9: Historical Correction / Reversal
    // ------------------------------------------------------------------
    console.log('Test 9: Reversing a posted stock entry...');
    await request(server)
      .post(`/api/v1/inventory/stock-entries/${draftId}/reverse`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'Wrong addition quantity' })
      .expect(200);
    const afterRev200 = await request(server).get(`/api/v1/inventory/sku/${v200.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterRev200.body.data.onHandStock === 60, `Expected 60 after reversal, got ${afterRev200.body.data.onHandStock}`);
    console.log('   ✓ Test 9 passed');

    // ------------------------------------------------------------------
    // TEST 10: Concurrent Updates against same SKU
    // ------------------------------------------------------------------
    console.log('Test 10: Concurrent stock updates (5 parallel +3 requests)...');
    await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        request(server)
          .post('/api/v1/inventory/adjust')
          .set('Authorization', `Bearer ${adminToken}`)
          .send({
            variantId: v200.id,
            warehouseId: warehouse.id,
            method: 'INCREASE',
            quantity: 3,
            reason: 'Production',
            idempotencyKey: `CONC-${tag}-${n}`,
          })
          .expect(201)
          .then((r) => createdStockEntryIds.push(r.body.data.id)),
      ),
    );
    const afterConc200 = await request(server).get(`/api/v1/inventory/sku/${v200.id}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    assert(afterConc200.body.data.onHandStock === 75, `Expected 75 (60+15) with zero lost updates, got ${afterConc200.body.data.onHandStock}`);
    console.log('   ✓ Test 10 passed');

    // ------------------------------------------------------------------
    // TEST 11: Reports & Exports
    // ------------------------------------------------------------------
    console.log('Test 11: Stock reports & Excel/CSV exports...');
    for (const rType of ['CURRENT_STOCK', 'VALUATION', 'LOW_STOCK', 'OUT_OF_STOCK', 'MOVEMENT', 'EXPIRY', 'STOCK_COUNT_VARIANCE', 'WAREHOUSE_STOCK']) {
      await request(server).get(`/api/v1/inventory/reports/${rType}`).set('Authorization', `Bearer ${adminToken}`).expect(200);
    }
    await request(server).get('/api/v1/inventory/reports/VALUATION/export?format=excel').set('Authorization', `Bearer ${adminToken}`).expect(200);
    await request(server).get('/api/v1/inventory/reports/CURRENT_STOCK/export?format=csv').set('Authorization', `Bearer ${adminToken}`).expect(200);
    console.log('   ✓ Test 11 passed');

    // ------------------------------------------------------------------
    // TEST 12: Permissions (unauthorised user cannot post or reverse)
    // ------------------------------------------------------------------
    console.log('Test 12: RBAC permission enforcement...');
    const empRole = await prisma.role.findUnique({ where: { slug: 'employee' } });
    const dept = await prisma.department.findFirst();
    const desig = await prisma.designation.findFirst();
    const emp = await prisma.employee.create({
      data: {
        employeeCode: `TEMP-${tag}`,
        firstName: 'Test',
        lastName: 'Staff',
        email: `teststaff_${tag}@damira.com`,
        mobile: `+9188${tag.slice(1).padEnd(8, '0').slice(0, 8)}`,
        gender: Gender.OTHER,
        dateOfJoining: new Date(),
        departmentId: dept?.id,
        designationId: desig?.id,
        status: EmployeeStatus.ACTIVE,
      },
    });
    testEmpId = emp.id;

    const hash = await argon2.hash('TestPass123!');
    const usr = await prisma.user.create({
      data: {
        employeeId: emp.id,
        username: `teststaff_${tag}`,
        email: `teststaff_${tag}@damira.com`,
        passwordHash: hash,
        status: UserStatus.ACTIVE,
      },
    });
    testUserId = usr.id;
    await prisma.userRole.create({ data: { userId: usr.id, roleId: empRole!.id } });

    const staffLogin = await request(server)
      .post('/api/v1/auth/login')
      .send({ username: `teststaff_${tag}@damira.com`, password: 'TestPass123!' })
      .expect(200);
    const staffToken = staffLogin.body.data.accessToken as string;

    // Staff can view stock
    await request(server).get('/api/v1/inventory/overview').set('Authorization', `Bearer ${staffToken}`).expect(200);
    // Staff CANNOT post or reverse
    await request(server).post(`/api/v1/inventory/stock-entries/${openingRes.body.data.id}/post`).set('Authorization', `Bearer ${staffToken}`).expect(403);
    await request(server).post(`/api/v1/inventory/stock-entries/${openingRes.body.data.id}/reverse`).set('Authorization', `Bearer ${staffToken}`).send({ reason: 'Unauthorized' }).expect(403);
    console.log('   ✓ Test 12 passed (403 Forbidden enforced)');

    console.log('\n=== ALL 12 STOCK MANAGEMENT E2E TESTS PASSED ===\n');
  } finally {
    console.log('Cleaning up temporary E2E test records (preserving real database data)...');
    if (orderId1 || orderId2) {
      const ordIds = [orderId1, orderId2].filter(Boolean);
      await prisma.inventoryReservation.deleteMany({ where: { orderId: { in: ordIds } } });
      await prisma.orderReturn.deleteMany({ where: { orderId: { in: ordIds } } });
      await prisma.orderStatusHistory.deleteMany({ where: { orderId: { in: ordIds } } });
      await prisma.orderPayment.deleteMany({ where: { orderId: { in: ordIds } } });
      await prisma.orderItem.deleteMany({ where: { orderId: { in: ordIds } } });
      await prisma.order.deleteMany({ where: { id: { in: ordIds } } });
    }
    if (customerId) {
      await prisma.customer.deleteMany({ where: { id: customerId } });
    }
    if (variantIds.length) {
      await prisma.inventoryMovement.deleteMany({ where: { variantId: { in: variantIds } } });
      await prisma.stockBatch.deleteMany({ where: { variantId: { in: variantIds } } });
      await prisma.stockCountItem.deleteMany({ where: { variantId: { in: variantIds } } });
      await prisma.stockEntryItem.deleteMany({ where: { variantId: { in: variantIds } } });
      await prisma.warehouseStockBalance.deleteMany({ where: { variantId: { in: variantIds } } });
      await prisma.productVariantInventory.deleteMany({ where: { variantId: { in: variantIds } } });
    }
    if (createdStockCountIds.length) {
      await prisma.stockCount.deleteMany({ where: { id: { in: createdStockCountIds } } });
    }
    if (createdStockEntryIds.length) {
      await prisma.stockEntry.deleteMany({ where: { id: { in: createdStockEntryIds } } });
    }
    if (createdImportIds.length) {
      await prisma.stockImport.deleteMany({ where: { id: { in: createdImportIds } } });
    }
    if (productId) {
      await prisma.product.deleteMany({ where: { id: productId } });
    }
    if (testUserId) {
      await prisma.auditLog.deleteMany({ where: { userId: testUserId } });
      await prisma.refreshToken.deleteMany({ where: { userId: testUserId } });
      await prisma.user.deleteMany({ where: { id: testUserId } });
    }
    if (testEmpId) {
      await prisma.employee.deleteMany({ where: { id: testEmpId } });
    }
    await app.close();
    await prisma.$disconnect();
    console.log('Cleanup complete.\n');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
