import { Component, inject, signal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { UsersService } from '../../../core/services/users.service';
import { ResetPasswordResult, UserRecord } from '../../../core/models/system.model';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatProgressSpinnerModule,
    HasPermissionDirective,
  ],
  templateUrl: './user-list.component.html',
  styleUrl: './user-list.component.scss',
})
export class UserListComponent implements OnInit {
  private readonly usersService = inject(UsersService);

  users = signal<UserRecord[]>([]);
  isLoading = signal<boolean>(false);
  resetResult = signal<ResetPasswordResult | null>(null);

  searchQuery = '';
  statusFilter = '';

  ngOnInit(): void {
    this.loadUsers();
  }

  loadUsers(): void {
    this.isLoading.set(true);
    this.usersService.getUsers(this.searchQuery, this.statusFilter).subscribe({
      next: (res) => {
        this.users.set(res.data || []);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  resetPassword(user: UserRecord): void {
    if (confirm(`Generate new temporary credentials for '${user.username}'?`)) {
      this.usersService.resetPassword(user.id).subscribe({
        next: (res) => {
          this.resetResult.set(res);
        },
      });
    }
  }

  toggleUserStatus(user: UserRecord): void {
    const newStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.usersService.setStatus(user.id, newStatus).subscribe({
      next: () => this.loadUsers(),
    });
  }
}
