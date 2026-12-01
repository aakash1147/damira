import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { CustomerService } from '../../../core/services/customer.service';
import { MasterDataService } from '../../../core/services/master-data.service';
import { MasterDataRecord } from '../../../core/models/system.model';

@Component({
  selector: 'app-customer-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './customer-form.component.html',
  styleUrl: './customer-form.component.scss',
})
export class CustomerFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private customerService = inject(CustomerService);
  private readonly masterDataService = inject(MasterDataService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private customerId: string | null = null;

  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  customerTypes = signal<MasterDataRecord[]>([]);
  get isEditMode(): boolean {
    return !!this.customerId;
  }

  customerForm = this.fb.group({
    customerTypeId: ['', [Validators.required]],
    customerCode: [''],
    firstName: ['', [Validators.required]],
    lastName: ['', [Validators.required]],
    companyName: [''],
    mobile: ['', [Validators.required]],
    altMobile: [''],
    email: ['', [Validators.email]],
    gender: [''],
    gstin: [''],
    pan: [''],
    source: ['Direct'],
    status: ['ACTIVE'],
    notes: [''],
  });

  ngOnInit(): void {
    this.customerId = this.route.snapshot.paramMap.get('id');
    this.masterDataService.getCustomerTypes().subscribe({
      next: (res) => {
        this.customerTypes.set(res || []);
        if (this.customerId) this.loadCustomer(this.customerId);
      },
      error: () => {
        this.errorMessage.set('Unable to load customer types.');
        if (this.customerId) this.loadCustomer(this.customerId);
      },
    });
  }

  private loadCustomer(id: string): void {
    this.isLoading.set(true);
    this.customerService.findById(id).subscribe({
      next: (customer) => {
        this.customerForm.patchValue({
          customerTypeId: customer.customerTypeId,
          customerCode: customer.customerCode,
          firstName: customer.firstName,
          lastName: customer.lastName,
          companyName: customer.companyName || '',
          mobile: customer.mobile,
          altMobile: customer.altMobile || '',
          email: customer.email || '',
          gender: customer.gender || '',
          gstin: customer.gstin || '',
          pan: customer.pan || '',
          source: customer.source || 'Direct',
          status: customer.status,
          notes: customer.notes || '',
        });
        if (this.customerId) this.customerForm.get('customerCode')?.disable();
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || 'Unable to load customer.');
      },
    });
  }

  onSubmit(): void {
    if (this.customerForm.invalid) {
      this.customerForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const val = this.customerForm.value;
    const payload = this.isEditMode
      ? {
          customerTypeId: val.customerTypeId,
          firstName: val.firstName,
          lastName: val.lastName,
          companyName: val.companyName,
          mobile: val.mobile,
          altMobile: val.altMobile,
          email: val.email,
          gender: val.gender,
          gstin: val.gstin,
          pan: val.pan,
          source: val.source,
          status: val.status,
          notes: val.notes,
        }
      : val;

    const request = this.customerId
      ? this.customerService.update(this.customerId, payload)
      : this.customerService.create(payload);

    request.subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.router.navigate(['/crm/customers', res.id]);
      },
      error: (err) => {
        this.isLoading.set(false);
        const msg = err.error?.message || 'Failed to save customer.';
        this.errorMessage.set(Array.isArray(msg) ? msg.join(', ') : msg);
      },
    });
  }
}
