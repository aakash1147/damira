import { inject } from '@angular/core';
import { CanActivateFn, Router, ActivatedRouteSnapshot } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const permissionGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  const requiredModule = route.data['module'] as string;
  const requiredAction = (route.data['action'] as string) || 'VIEW';
  const allPermissions = route.data['allPermissions'] as { module: string; action: string }[] | undefined;
  const anyPermissions = route.data['anyPermissions'] as { module: string; action: string }[] | undefined;

  if (allPermissions?.length) {
    const hasAllPermissions = allPermissions.every((permission) =>
      authService.hasPermission(permission.module, permission.action),
    );
    if (hasAllPermissions) return true;
    router.navigate(['/dashboard']);
    return false;
  }

  if (anyPermissions?.length) {
    const hasAnyPermission = anyPermissions.some((permission) =>
      authService.hasPermission(permission.module, permission.action),
    );
    if (hasAnyPermission) return true;
    router.navigate(['/dashboard']);
    return false;
  }

  if (!requiredModule) {
    return true;
  }

  if (authService.hasPermission(requiredModule, requiredAction)) {
    return true;
  }

  router.navigate(['/dashboard']);
  return false;
};
