import { applyDecorators } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiResponse,
} from '@nestjs/swagger';

/** Standard auth + optional tenant header for tenant-scoped APIs. */
export function ApiTenantAuth() {
  return applyDecorators(
    ApiBearerAuth(),
    ApiHeader({
      name: 'x-tenant-id',
      required: false,
      description: 'Required when platform admin acts on behalf of a tenant',
    }),
  );
}

/** Common error responses for protected APIs. */
export function ApiCommonErrors() {
  return applyDecorators(
    ApiResponse({ status: 400, description: 'Bad request / validation / tenant context missing' }),
    ApiResponse({ status: 401, description: 'Unauthorized — invalid or expired token' }),
    ApiResponse({ status: 403, description: 'Forbidden — missing required permission' }),
    ApiResponse({ status: 404, description: 'Resource not found' }),
    ApiResponse({ status: 409, description: 'Conflict — duplicate code, mobile, GSTIN, etc.' }),
  );
}
