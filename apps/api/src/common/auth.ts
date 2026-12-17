import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { forbidden, unauthorized } from './errors';

export type Role = 'CUSTOMER' | 'SCHOLAR' | 'ADMIN' | 'SHARIAH_BOARD';

export interface AuthUser {
  id: string;
  roles: Role[];
}

const ROLES_KEY = 'roles';
const PUBLIC_KEY = 'public';

/** Restrict a route to users holding at least one of these roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
/** Mark a route as open to anonymous callers. */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user,
);

/**
 * Global guard: every route needs a valid bearer token unless marked @Public().
 * Role checks run after authentication.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, targets);
    const req = ctx.switchToHttp().getRequest();

    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (token) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub: string; roles: Role[] }>(token);
        req.user = { id: payload.sub, roles: payload.roles } satisfies AuthUser;
      } catch {
        if (!isPublic) throw unauthorized('Invalid or expired token');
      }
    }

    if (isPublic) return true;
    if (!req.user) throw unauthorized();

    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, targets);
    if (roles?.length && !roles.some((r) => req.user.roles.includes(r))) {
      throw forbidden(`Requires role: ${roles.join(' or ')}`);
    }
    return true;
  }
}
