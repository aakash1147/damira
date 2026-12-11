import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CustomerService } from '../../../core/services/customer.service';
import { CustomerProfile, CustomerAddress } from '../../../core/models/customer.model';
import { OrdersService } from '../../../core/services/orders.service';
import { CustomerOrderHistoryResponse } from '../../../core/models/orders.model';
import { MasterDataService } from '../../../core/services/master-data.service';
import { MasterDataRecord } from '../../../core/models/system.model';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

@Component({
  selector: 'app-customer-detail',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    HasPermissionDirective,
  ],
  templateUrl: './customer-detail.component.html',
  styleUrl: './customer-detail.component.scss',
})
export class CustomerDetailComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private customerService = inject(CustomerService);
  private ordersService = inject(OrdersService);
  private readonly masterDataService = inject(MasterDataService);
  private fb = inject(FormBuilder);

  customer = signal<CustomerProfile | null>(null);
  orderHistory = signal<CustomerOrderHistoryResponse | null>(null);
  isLoadingOrders = signal<boolean>(false);
  activeTab = signal<string>('overview');
  showAddAddressModal = signal<boolean>(false);

  states = signal<MasterDataRecord[]>([]);
  cities = signal<MasterDataRecord[]>([]);
  addressTypes = signal<MasterDataRecord[]>([]);

  addressForm = this.fb.group({
    addressLabel: ['', [Validators.required]],
    addressTypeId: ['', [Validators.required]],
    contactPersonName: [''],
    contactMobile: [''],
    addressLine1: ['', [Validators.required]],
    addressLine2: [''],
    countryId: [''],
    stateId: ['', [Validators.required]],
    cityId: ['', [Validators.required]],
    landmark: [''],
    postalCode: ['', [Validators.required, Validators.pattern(/^[1-9][0-9]{5}$/)]],
    isDefaultBilling: [false],
    isDefaultShipping: [false],
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadCustomer(id);
      this.loadMasterData();
    }
  }

  loadCustomer(id: string): void {
    this.customerService.findById(id).subscribe({
      next: (res) => {
        res.fullName = `${res.firstName} ${res.lastName}`;
        this.customer.set(res);
        this.loadCustomerOrders(res.id);
      },
    });
  }

  loadCustomerOrders(customerId: string): void {
    this.isLoadingOrders.set(true);
    this.ordersService.getCustomerOrderHistory(customerId).subscribe({
      next: (history) => {
        this.orderHistory.set(history);
        this.isLoadingOrders.set(false);
      },
      error: () => this.isLoadingOrders.set(false),
    });
  }

  loadMasterData(): void {
    this.masterDataService.getAddressTypes().subscribe({
      next: (res) => this.addressTypes.set(res || []),
    });

    // States
    this.masterDataService.getStates().subscribe({
      next: (res) => this.states.set(res || []),
    });
  }

  onStateChanged(): void {
    const stateId = this.addressForm.get('stateId')?.value;
    if (stateId) {
      const selectedState = this.states().find((state) => state.id === stateId);
      this.addressForm.patchValue({ countryId: selectedState?.countryId || '' });
      this.masterDataService.getCities(stateId).subscribe({
        next: (res) => this.cities.set(res || []),
      });
    }
  }

  openAddAddressModal(): void {
    this.addressForm.reset({
      isDefaultBilling: false,
      isDefaultShipping: false,
    });
    this.showAddAddressModal.set(true);
  }

  submitNewAddress(): void {
    if (this.addressForm.invalid) return;
    const custId = this.customer()?.id;
    if (!custId) return;

    this.customerService.addAddress(custId, this.addressForm.value).subscribe({
      next: () => {
        this.showAddAddressModal.set(false);
        this.loadCustomer(custId);
      },
    });
  }

  setDefaultBilling(addressId: string): void {
    const custId = this.customer()?.id;
    if (!custId) return;
    this.customerService.setDefaultBilling(custId, addressId).subscribe({
      next: () => this.loadCustomer(custId),
    });
  }

  setDefaultShipping(addressId: string): void {
    const custId = this.customer()?.id;
    if (!custId) return;
    this.customerService.setDefaultShipping(custId, addressId).subscribe({
      next: () => this.loadCustomer(custId),
    });
  }

  deleteAddress(addressId: string): void {
    const custId = this.customer()?.id;
    if (!custId) return;
    if (confirm('Delete this address?')) {
      this.customerService.deleteAddress(custId, addressId).subscribe({
        next: () => this.loadCustomer(custId),
      });
    }
  }
}
