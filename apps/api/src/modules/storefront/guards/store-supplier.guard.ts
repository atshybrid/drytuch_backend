import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SupplierJwtPayload } from '../services/store-supplier.service';

@Injectable()
export class StoreSupplierGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const auth = String(req.headers.authorization || '');
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!token) throw new UnauthorizedException('Supplier login required');

    try {
      const payload = this.jwt.verify(token) as SupplierJwtPayload;
      if (payload.type !== 'STORE_SUPPLIER') {
        throw new UnauthorizedException('Invalid supplier token');
      }
      req.supplierAuth = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired supplier session');
    }
  }
}
