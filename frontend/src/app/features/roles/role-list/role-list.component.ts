import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RolesService } from '../../../core/services/roles.service';
import { RoleRecord } from '../../../core/models/system.model';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

@Component({
  selector: 'app-role-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
    HasPermissionDirective,
  ],
  templateUrl: './role-list.component.html',
  styleUrl: './role-list.component.scss',
})
export class RoleListComponent implements OnInit {
  private readonly rolesService = inject(RolesService);

  roles = signal<RoleRecord[]>([]);
  isLoading = signal<boolean>(false);
  inspectRole = signal<RoleRecord | null>(null);

  ngOnInit(): void {
    this.loadRoles();
  }

  loadRoles(): void {
    this.isLoading.set(true);
    this.rolesService.getRoles().subscribe({
      next: (res) => {
        this.roles.set(res || []);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  viewRolePermissions(roleId: string): void {
    this.rolesService.getRole(roleId).subscribe({
      next: (res) => {
        this.inspectRole.set(res);
      },
    });
  }
}
