import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export type StoreCustomerJwtPayload = {
  sub: string;
  email: string;
  tenantId: string;
  typ: 'store_customer';
};

@Injectable()
export class StoreCustomerGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!token) throw new UnauthorizedException('Sign in required');

    try {
      const payload = this.jwt.verify(token) as StoreCustomerJwtPayload;
      if (payload.typ !== 'store_customer') {
        throw new UnauthorizedException('Invalid customer session');
      }
      req.storeCustomer = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired session');
    }
  }
}
