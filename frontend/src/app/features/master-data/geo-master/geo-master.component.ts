import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MasterDataService } from '../../../core/services/master-data.service';
import { MasterDataRecord } from '../../../core/models/system.model';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

@Component({
  selector: 'app-geo-master',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    HasPermissionDirective,
  ],
  templateUrl: './geo-master.component.html',
  styleUrl: './geo-master.component.scss',
})
export class GeoMasterComponent implements OnInit {
  private readonly masterDataService = inject(MasterDataService);
  private fb = inject(FormBuilder);

  activeTab = signal<'states' | 'cities' | 'countries'>('states');
  states = signal<MasterDataRecord[]>([]);
  cities = signal<MasterDataRecord[]>([]);
  countries = signal<MasterDataRecord[]>([]);
  showAddModal = signal<boolean>(false);

  geoForm = this.fb.group({
    name: ['', [Validators.required]],
    code: [''],
    gstCode: [''],
    countryId: [''],
    stateId: [''],
  });

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.masterDataService.getStates().subscribe({
      next: (res) => this.states.set(res || []),
    });
    this.masterDataService.getCities().subscribe({
      next: (res) => this.cities.set(res || []),
    });
    this.masterDataService.getCountries().subscribe({
      next: (res) => this.countries.set(res || []),
    });
  }

  openAddModal(): void {
    this.geoForm.reset();
    const india = this.countries().find((c) => c.iso2 === 'IN');
    if (india) this.geoForm.patchValue({ countryId: india.id });
    this.showAddModal.set(true);
  }

  submitNewRecord(): void {
    if (this.geoForm.invalid) return;

    const val = this.geoForm.value;
    const tab = this.activeTab();

    if (tab === 'states') {
      this.masterDataService.createState(val).subscribe({
        next: () => {
          this.showAddModal.set(false);
          this.loadData();
        },
      });
    } else if (tab === 'cities') {
      this.masterDataService.createCity(val).subscribe({
        next: () => {
          this.showAddModal.set(false);
          this.loadData();
        },
      });
    }
  }
}
