import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatCardModule } from '@angular/material/card';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatRadioModule } from '@angular/material/radio';
import { MatDividerModule } from '@angular/material/divider';
import { debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import { of } from 'rxjs';

import { OrdersService } from '../../../core/services/orders.service';
import { CustomerService } from '../../../core/services/customer.service';
import { CustomerListItem, CustomerProfile } from '../../../core/models/customer.model';
import { ProductsService } from '../../../core/services/products.service';
import { MasterDataService } from '../../../core/services/master-data.service';
import { EmployeeService } from '../../../core/services/employee.service';
import { EmployeeListItem } from '../../../core/models/employee.model';
import { MasterDataRecord } from '../../../core/models/system.model';
import { ProductListItem } from '../../../core/models/product.model';
import { CreateOrderPayload, OrderStatus } from '../../../core/models/orders.model';

interface OrderCatalogVariant {
  id: string;
  name: string;
  sku: string;
  sellingPrice: number;
  wholesalePrice: number;
  taxRate: number;
  taxInclusive: boolean;
}

interface SalesChannelOption {
  code: string;
  name: string;
}

@Component({
  selector: 'app-order-form',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatFormFieldModule,
    MatCardModule,
    MatAutocompleteModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatRadioModule,
    MatDividerModule,
  ],
  templateUrl: './order-form.component.html',
  styleUrl: './order-form.component.scss',
})
export class OrderFormComponent implements OnInit {
  private readonly ordersService = inject(OrdersService);
  private readonly customerService = inject(CustomerService);
  private readonly productsService = inject(ProductsService);
  private readonly masterDataService = inject(MasterDataService);
  private readonly employeeService = inject(EmployeeService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);

  orderForm!: FormGroup;
  isSubmitting = signal<boolean>(false);
  isLoadingProducts = signal<boolean>(false);
  catalogError = signal<string | null>(null);

  // Customer search & selection
  customerMode = signal<'EXISTING' | 'NEW'>('EXISTING');
  customerSearchResults = signal<CustomerListItem[]>([]);
  selectedCustomer = signal<CustomerProfile | null>(null);

  // Products and SKUs catalog
  availableVariants = signal<OrderCatalogVariant[]>([]);
  salesChannels = signal<SalesChannelOption[]>([
    { code: 'WEBSITE', name: 'Own Website' },
    { code: 'AMAZON', name: 'Amazon India' },
    { code: 'FLIPKART', name: 'Flipkart' },
    { code: 'MEESHO', name: 'Meesho' },
    { code: 'WHATSAPP', name: 'WhatsApp Commerce' },
    { code: 'INSTAGRAM', name: 'Instagram Direct' },
    { code: 'BULK', name: 'Wholesale / Bulk Sales' },
    { code: 'OFFLINE', name: 'Offline / Retail' },
    { code: 'OTHER', name: 'Other Channels' },
  ]);

  employeesList = signal<EmployeeListItem[]>([]);
  statesList = signal<MasterDataRecord[]>([]);
  citiesList = signal<MasterDataRecord[]>([]);

  // Computed summary
  subtotal = signal<number>(0);
  totalTax = signal<number>(0);
  grandTotal = signal<number>(0);
  balanceDue = signal<number>(0);

  ngOnInit(): void {
    this.initForm();
    this.loadCatalogVariants();
    this.loadGeoMasterData();
    this.loadSalesEmployees();

    // Pre-populate if query parameter customerId is present
    this.route.queryParams.subscribe((params) => {
      if (params['customerId']) {
        this.selectCustomerById(params['customerId']);
      }
    });
  }

  initForm(): void {
    this.orderForm = this.fb.group({
      customerId: [''],
      deliveryAddressId: [''],
      billingAddressId: [''],
      salesEmployeeId: [''],
      channelCode: ['WEBSITE', Validators.required],
      orderType: ['RETAIL', Validators.required],
      paymentMethod: ['COD', Validators.required],
      externalOrderId: [''],
      orderDiscount: [0, [Validators.min(0)]],
      shippingCost: [0, [Validators.min(0)]],
      advancePaid: [0, [Validators.min(0)]],
      customerNotes: [''],
      internalNotes: [''],

      // Inline customer form
      newCustomer: this.fb.group({
        firstName: [''],
        lastName: [''],
        mobile: [''],
        email: [''],
        companyName: [''],
        addressLine1: [''],
        stateId: [''],
        cityId: [''],
        postalCode: [''],
      }),

      items: this.fb.array([]),
    });

    // Add first product row by default
    this.addItemRow();

    // Real-time calculation listeners
    this.orderForm.valueChanges.subscribe(() => {
      this.recalculateTotals();
    });

    this.orderForm.get('orderType')?.valueChanges.subscribe((orderType) => {
      const isWholesale =
        orderType === 'WHOLESALE' ||
        orderType === 'WHOLESALE_BULK' ||
        orderType === 'BULK';
      for (const row of this.items.controls) {
        const vId = row.get('variantId')?.value;
        const v = this.availableVariants().find((item) => item.id === vId);
        if (v) {
          const price = isWholesale && v.wholesalePrice > 0 ? v.wholesalePrice : v.sellingPrice;
          row.patchValue({ unitPrice: price }, { emitEvent: false });
        }
      }
      this.recalculateTotals();
    });
  }

  get items(): FormArray {
    return this.orderForm.get('items') as FormArray;
  }

  addItemRow(variantId = '', quantity = 1, unitPrice = 0): void {
    const itemGroup = this.fb.group({
      variantId: [variantId, Validators.required],
      quantity: [quantity, [Validators.required, Validators.min(1)]],
      unitPrice: [unitPrice, [Validators.required, Validators.min(0)]],
      discount: [0, [Validators.min(0)]],
    });

    itemGroup.get('variantId')?.valueChanges.subscribe((vId) => {
      const v = this.availableVariants().find((item) => item.id === vId);
      if (v) {
        const orderType = this.orderForm.get('orderType')?.value;
        const isWholesale =
          orderType === 'WHOLESALE' ||
          orderType === 'WHOLESALE_BULK' ||
          orderType === 'BULK';
        const price = isWholesale && v.wholesalePrice > 0 ? v.wholesalePrice : v.sellingPrice;
        itemGroup.patchValue({ unitPrice: price }, { emitEvent: false });
        this.recalculateTotals();
      }
    });

    this.items.push(itemGroup);
    this.recalculateTotals();
  }

  removeItemRow(index: number): void {
    if (this.items.length > 1) {
      this.items.removeAt(index);
      this.recalculateTotals();
    } else {
      this.snackBar.open('An order must have at least one product row.', 'OK', { duration: 2500 });
    }
  }

  recalculateTotals(): void {
    let sub = 0;
    let taxSum = 0;
    let exclusiveTaxToAdd = 0;
    const rows = this.items.controls;
    const variantsById = new Map(this.availableVariants().map((v) => [v.id, v]));

    for (const row of rows) {
      const variantId = row.get('variantId')?.value;
      const variant = variantId ? variantsById.get(variantId) : undefined;
      const qty = Number(row.get('quantity')?.value || 0);
      const price = Number(row.get('unitPrice')?.value || 0);
      const disc = Number(row.get('discount')?.value || 0);
      const lineBase = Math.max(0, qty * price - disc);
      const taxRate = variant?.taxRate ?? 0;
      const taxInclusive = variant?.taxInclusive ?? false;

      const lineTax =
        taxRate <= 0
          ? 0
          : taxInclusive
            ? (lineBase * taxRate) / (100 + taxRate)
            : (lineBase * taxRate) / 100;

      taxSum += lineTax;
      if (!taxInclusive) {
        exclusiveTaxToAdd += lineTax;
      }
      sub += taxInclusive ? lineBase : lineBase + lineTax;
    }

    const orderDisc = Number(this.orderForm.get('orderDiscount')?.value || 0);
    const shipping = Number(this.orderForm.get('shippingCost')?.value || 0);
    const advance = Number(this.orderForm.get('advancePaid')?.value || 0);

    const net = Math.max(0, sub - orderDisc + shipping);
    const tax = Math.round(taxSum * 100) / 100;
    const due = Math.max(0, net - advance);

    this.subtotal.set(Math.round(sub * 100) / 100);
    this.totalTax.set(tax);
    this.grandTotal.set(Math.round(net * 100) / 100);
    this.balanceDue.set(Math.round(due * 100) / 100);
    void exclusiveTaxToAdd;
  }

  searchCustomers(event: Event): void {
    const term = (event.target as HTMLInputElement).value;
    if (term.length >= 2) {
      this.customerService.findAll({ search: term, limit: 10 }).subscribe({
        next: (res) => this.customerSearchResults.set(res.data),
      });
    } else {
      this.customerSearchResults.set([]);
    }
  }

  selectCustomer(cust: CustomerListItem): void {
    this.selectCustomerById(cust.id);
  }

  selectCustomerById(id: string): void {
    this.customerService.findById(id).subscribe({
      next: (profile) => {
        this.selectedCustomer.set(profile);
        const defaultShip = profile.addresses?.find((a) => a.isDefaultShipping) || profile.addresses?.[0];
        const defaultBill = profile.addresses?.find((a) => a.isDefaultBilling) || defaultShip;
        this.orderForm.patchValue({
          customerId: profile.id,
          deliveryAddressId: defaultShip?.id || '',
          billingAddressId: defaultBill?.id || '',
        });
        this.customerSearchResults.set([]);
        this.customerMode.set('EXISTING');
      },
    });
  }

  clearSelectedCustomer(): void {
    this.selectedCustomer.set(null);
    this.orderForm.patchValue({
      customerId: '',
      deliveryAddressId: '',
      billingAddressId: '',
    });
  }

  loadCatalogVariants(): void {
    this.isLoadingProducts.set(true);
    this.catalogError.set(null);
    this.productsService.getProducts({ limit: 100, status: 'ACTIVE' }).subscribe({
      next: (res) => {
        const variantsList: OrderCatalogVariant[] = [];
        for (const p of res.data || []) {
          for (const v of p.variants || []) {
            variantsList.push({
              id: v.id,
              name: `${p.name} - ${v.name} (${v.sku})`,
              sku: v.sku,
              sellingPrice: v.sellingPrice,
              wholesalePrice: v.wholesalePrice ?? 0,
              taxRate: v.taxRate ?? 0,
              taxInclusive: v.taxInclusive ?? false,
            });
          }
        }
        this.availableVariants.set(variantsList);
        this.recalculateTotals();
        this.isLoadingProducts.set(false);
      },
      error: () => {
        this.catalogError.set('Product catalog could not be loaded. Refresh the page to retry.');
        this.isLoadingProducts.set(false);
      },
    });
  }

  loadSalesEmployees(): void {
    this.employeeService.findAll({ limit: 100, status: 'ACTIVE' }).subscribe({
      next: (res) => this.employeesList.set(res.data || []),
      error: () => {}, // Optional if current user does not hold EMPLOYEES:VIEW
    });
  }

  loadGeoMasterData(): void {
    this.masterDataService.getStates().subscribe({
      next: (res) => this.statesList.set(res || []),
    });
    this.masterDataService.getCities().subscribe({
      next: (res) => this.citiesList.set(res || []),
    });
  }

  submitOrder(initialStatus: OrderStatus = 'CONFIRMED'): void {
    if (this.orderForm.invalid) {
      this.orderForm.markAllAsTouched();
      this.snackBar.open('Please fill all required order details correctly.', 'Dismiss', { duration: 3000 });
      return;
    }

    if (this.customerMode() === 'EXISTING' && !this.selectedCustomer()) {
      this.snackBar.open('Please select an existing customer or switch to "Create New Customer".', 'Dismiss', { duration: 3000 });
      return;
    }

    if (this.items.length === 0) {
      this.snackBar.open('Order must contain at least one product row.', 'Dismiss', { duration: 3000 });
      return;
    }

    this.isSubmitting.set(true);
    const formVal = this.orderForm.value;

    const payload: CreateOrderPayload = {
      channelCode: formVal.channelCode,
      orderType: formVal.orderType,
      initialStatus,
      paymentMethod: formVal.paymentMethod,
      externalOrderId: formVal.externalOrderId || undefined,
      salesEmployeeId: formVal.salesEmployeeId || undefined,
      items: formVal.items,
      orderDiscount: formVal.orderDiscount,
      shippingCost: formVal.shippingCost,
      advancePaid: formVal.advancePaid,
      customerNotes: formVal.customerNotes,
      internalNotes: formVal.internalNotes,
    };

    if (this.customerMode() === 'EXISTING') {
      payload.customerId = this.selectedCustomer()?.id;
      if (formVal.deliveryAddressId) payload.deliveryAddressId = formVal.deliveryAddressId;
      if (formVal.billingAddressId) payload.billingAddressId = formVal.billingAddressId;
    } else {
      payload.newCustomer = {
        firstName: formVal.newCustomer.firstName,
        lastName: formVal.newCustomer.lastName,
        mobile: formVal.newCustomer.mobile,
        email: formVal.newCustomer.email || undefined,
        companyName: formVal.newCustomer.companyName || undefined,
        address: {
          addressLine1: formVal.newCustomer.addressLine1,
          stateId: formVal.newCustomer.stateId,
          cityId: formVal.newCustomer.cityId,
          postalCode: formVal.newCustomer.postalCode,
        },
      };
    }

    this.ordersService.create(payload).subscribe({
      next: (created) => {
        this.isSubmitting.set(false);
        this.snackBar.open(`Order ${created.orderNumber} created successfully!`, 'View Order', { duration: 4000 });
        this.router.navigate(['/orders', created.id]);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        const msg = err.error?.message || 'Failed to create order';
        this.snackBar.open(Array.isArray(msg) ? msg.join(', ') : msg, 'Dismiss', { duration: 4000 });
      },
    });
  }
}
