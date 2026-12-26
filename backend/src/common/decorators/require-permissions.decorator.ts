import { SetMetadata } from '@nestjs/common';

export interface RequiredPermission {
  module: string;
  action: string;
}

export const PERMISSIONS_KEY = 'permissions';
export const ANY_PERMISSIONS_KEY = 'anyPermissions';

function parsePermissions(permissions: (string | RequiredPermission)[]): RequiredPermission[] {
  return permissions.map((permission) => {
    if (typeof permission === 'string') {
      const [module, action] = permission.split(':');
      return { module, action };
    }
    return permission;
  });
}

export const RequirePermissions = (...permissions: (string | RequiredPermission)[]) =>
  SetMetadata(PERMISSIONS_KEY, parsePermissions(permissions));

export const RequireAnyPermissions = (...permissions: (string | RequiredPermission)[]) =>
  SetMetadata(ANY_PERMISSIONS_KEY, parsePermissions(permissions));
