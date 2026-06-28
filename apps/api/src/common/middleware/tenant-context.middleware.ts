import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { HEADERS } from '@gumasta/common';
import { TenantContext } from '@gumasta/types';

declare global {
  namespace Express {
    interface Request {
      tenantContext?: TenantContext;
    }
  }
}

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    const tenantId = req.headers[HEADERS.TENANT_ID] as string | undefined;
    const businessUnitId = req.headers[HEADERS.BUSINESS_UNIT_ID] as string | undefined;
    const branchId = req.headers[HEADERS.BRANCH_ID] as string | undefined;

    if (tenantId) {
      req.tenantContext = { tenantId, businessUnitId, branchId };
    }

    next();
  }
}
