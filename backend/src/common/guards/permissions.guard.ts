import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ANY_PERMISSIONS_KEY,
  PERMISSIONS_KEY,
  RequiredPermission,
} from '../decorators/require-permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<RequiredPermission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const anyPermissions = this.reflector.getAllAndOverride<RequiredPermission[]>(
      ANY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if ((!requiredPermissions || requiredPermissions.length === 0) && (!anyPermissions || anyPermissions.length === 0)) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      throw new ForbiddenException('User session not found.');
    }

    // Super Admin has unrestricted access across all modules
    if (user.roles && user.roles.includes('super-admin')) {
      return true;
    }

    const userPermissions: string[] = user.permissions || [];

    const userHasPermission = (req: RequiredPermission) => {
      const slug = `${req.module}:${req.action}`;
      return userPermissions.includes(slug);
    };
    const hasAllRequired = requiredPermissions?.every(userHasPermission) ?? true;
    const hasAnyRequired = !anyPermissions?.length || anyPermissions.some(userHasPermission);

    if (!hasAllRequired || !hasAnyRequired) {
      const missing = [
        ...(requiredPermissions || []),
        ...(hasAnyRequired ? [] : anyPermissions || []),
      ];
      throw new ForbiddenException(
        `Insufficient permissions. Required: ${missing
          .map((p) => `${p.module}:${p.action}`)
          .join(', ')}`,
      );
    }

    return true;
  }
}
