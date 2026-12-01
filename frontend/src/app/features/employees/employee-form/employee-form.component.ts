import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EmployeeService } from '../../../core/services/employee.service';
import { EmployeeCreateResult } from '../../../core/models/employee.model';

@Component({
  selector: 'app-employee-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './employee-form.component.html',
  styleUrl: './employee-form.component.scss',
})
export class EmployeeFormComponent implements OnInit {
  private fb = inject(FormBuilder);
  private employeeService = inject(EmployeeService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private employeeId: string | null = null;

  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);
  credentialsGenerated = signal<EmployeeCreateResult['accountCredentials'] | null>(null);
  createdEmployeeName = signal<string>('');
  get isEditMode(): boolean {
    return !!this.employeeId;
  }

  employeeForm = this.fb.group({
    employeeCode: [`DAMIRA-EMP-${Math.floor(100 + Math.random() * 900)}`, [Validators.required]],
    firstName: ['', [Validators.required]],
    lastName: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    mobile: ['', [Validators.required]],
    altMobile: [''],
    gender: ['MALE', [Validators.required]],
    dob: [''],
    dateOfJoining: [new Date().toISOString().substring(0, 10), [Validators.required]],
    status: ['ACTIVE', [Validators.required]],
    notes: [''],
    createLoginAccount: [true],
    username: [''],
    roleSlug: ['employee'],
  });

  ngOnInit(): void {
    this.employeeId = this.route.snapshot.paramMap.get('id');
    if (this.employeeId) {
      this.loadEmployee(this.employeeId);
    }
  }

  private loadEmployee(id: string): void {
    this.isLoading.set(true);
    this.employeeService.findById(id).subscribe({
      next: (employee) => {
        this.employeeForm.patchValue({
          employeeCode: employee.employeeCode,
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: employee.email,
          mobile: employee.mobile,
          altMobile: employee.altMobile || '',
          gender: employee.gender as 'MALE' | 'FEMALE' | 'OTHER',
          dob: employee.dob ? employee.dob.substring(0, 10) : '',
          dateOfJoining: employee.dateOfJoining.substring(0, 10),
          status: employee.status as 'ACTIVE' | 'PROBATION' | 'NOTICE_PERIOD',
          notes: employee.notes || '',
          createLoginAccount: false,
        });
        this.employeeForm.get('employeeCode')?.disable();
        this.employeeForm.get('createLoginAccount')?.disable();
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err.error?.message || 'Unable to load employee.');
      },
    });
  }

  onSubmit(): void {
    if (this.employeeForm.invalid) {
      this.employeeForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const val = this.employeeForm.getRawValue();
    const payload = this.isEditMode
      ? {
          firstName: val.firstName,
          lastName: val.lastName,
          email: val.email,
          mobile: val.mobile,
          altMobile: val.altMobile,
          gender: val.gender,
          dob: val.dob,
          dateOfJoining: val.dateOfJoining,
          status: val.status,
          notes: val.notes,
        }
      : val;

    if (this.employeeId) {
      this.employeeService.update(this.employeeId, payload).subscribe({
        next: () => {
          this.isLoading.set(false);
          this.router.navigate(['/company/employees']);
        },
        error: (err) => this.handleSubmitError(err, 'Failed to update employee. Please try again.'),
      });
      return;
    }

    this.employeeService.create(payload).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res.accountCredentials) {
          this.createdEmployeeName.set(`${val.firstName} ${val.lastName}`);
          this.credentialsGenerated.set(res.accountCredentials);
        } else {
          this.router.navigate(['/company/employees']);
        }
      },
      error: (err) => this.handleSubmitError(err, 'Failed to onboard employee. Please try again.'),
    });
  }

  private handleSubmitError(err: { error?: { message?: unknown } }, fallback: string): void {
    this.isLoading.set(false);
    const msg = err.error?.message || fallback;
    this.errorMessage.set(Array.isArray(msg) ? msg.join(', ') : String(msg));
  }

  dismissCredentialsAndRedirect(): void {
    this.credentialsGenerated.set(null);
    this.router.navigate(['/company/employees']);
  }
}
