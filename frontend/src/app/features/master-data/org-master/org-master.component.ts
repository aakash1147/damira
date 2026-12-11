import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MasterDataService } from '../../../core/services/master-data.service';
import { MasterDataRecord } from '../../../core/models/system.model';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

@Component({
  selector: 'app-org-master',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    HasPermissionDirective,
  ],
  templateUrl: './org-master.component.html',
  styleUrl: './org-master.component.scss',
})
export class OrgMasterComponent implements OnInit {
  private readonly masterDataService = inject(MasterDataService);
  private fb = inject(FormBuilder);

  activeTab = signal<'departments' | 'designations' | 'customer-types' | 'address-types'>('departments');
  showAddModal = signal<boolean>(false);

  departments = signal<MasterDataRecord[]>([]);
  designations = signal<MasterDataRecord[]>([]);
  customerTypes = signal<MasterDataRecord[]>([]);
  addressTypes = signal<MasterDataRecord[]>([]);

  orgForm = this.fb.group({
    name: ['', [Validators.required]],
    code: ['', [Validators.required]],
    description: [''],
  });

  ngOnInit(): void {
    this.loadAll();
  }

  loadAll(): void {
    this.masterDataService.getDepartments().subscribe({
      next: (res) => this.departments.set(res || []),
    });
    this.masterDataService.getDesignations().subscribe({
      next: (res) => this.designations.set(res || []),
    });
    this.masterDataService.getCustomerTypes().subscribe({
      next: (res) => this.customerTypes.set(res || []),
    });
    this.masterDataService.getAddressTypes().subscribe({
      next: (res) => this.addressTypes.set(res || []),
    });
  }

  currentList() {
    switch (this.activeTab()) {
      case 'departments':
        return this.departments();
      case 'designations':
        return this.designations();
      case 'customer-types':
        return this.customerTypes();
      case 'address-types':
        return this.addressTypes();
    }
  }

  getActiveTabTitle(): string {
    switch (this.activeTab()) {
      case 'departments': return 'Department';
      case 'designations': return 'Designation';
      case 'customer-types': return 'Customer Type';
      case 'address-types': return 'Address Type';
    }
  }

  openAddModal(): void {
    this.orgForm.reset();
    this.showAddModal.set(true);
  }

  submitItem(): void {
    if (this.orgForm.invalid) return;
    const tab = this.activeTab();
    this.masterDataService.createOrganizationItem(tab, this.orgForm.value).subscribe({
      next: () => {
        this.showAddModal.set(false);
        this.loadAll();
      },
    });
  }
}
