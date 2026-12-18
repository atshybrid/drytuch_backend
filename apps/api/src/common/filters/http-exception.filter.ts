import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '@prisma/client';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let errors: string[] | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object') {
        const resp = exceptionResponse as Record<string, unknown>;
        const rawMsg = resp.message;
        if (typeof rawMsg === 'string') {
          message = rawMsg;
        } else if (Array.isArray(rawMsg)) {
          errors = rawMsg as string[];
          message = errors[0] || 'Validation failed';
        } else if (rawMsg && typeof rawMsg === 'object' && 'message' in rawMsg) {
          const nested = rawMsg as { message?: string; error?: string };
          message = nested.message ?? message;
          if (nested.error) {
            message = `${message} (${nested.error})`;
          }
        }
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'Record already exists';
      } else if (exception.code === 'P2000') {
        status = HttpStatus.BAD_REQUEST;
        message =
          'A setting value is too long. Check phone (max 20), pincode (10), GSTIN (15), PAN (10), invoice prefix (10), Meta Pixel ID (50), logo/favicon URL (500).';
      } else if (
        exception.message.includes('hex escape') ||
        exception.message.includes('surrogate')
      ) {
        status = HttpStatus.BAD_REQUEST;
        message =
          'Invalid characters in text (emoji may be cut off). Shorten description or remove broken symbols and retry.';
      } else if (exception.message.includes('too long for the column')) {
        status = HttpStatus.BAD_REQUEST;
        message =
          'A setting value is too long. Check phone, GSTIN, invoice prefix, Meta Pixel ID, or image URLs.';
      } else if (exception.code === 'P2021' || exception.code === 'P2022') {
        status = HttpStatus.SERVICE_UNAVAILABLE;
        const meta = exception.meta as { table?: string; modelName?: string; column?: string } | undefined;
        const ref = `${meta?.table ?? ''} ${meta?.modelName ?? ''} ${meta?.column ?? ''} ${exception.message}`;
        let sqlFile = '';
        let runHint = 'bash scripts/mfg-prod-migrate.sh --apply';
        if (/legal_entity_id/i.test(ref) && /treasury_bank/i.test(ref)) {
          sqlFile = 'manual_treasury_bank_legal_entity.sql';
        } else if (/ManufacturePoCategory|INTER_COMPANY/i.test(ref)) {
          sqlFile = 'manual_po_inter_company_category.sql';
        } else if (/buyer_legal_entity|seller_legal_entity|purchase_orders/i.test(ref)) {
          sqlFile = 'manual_po_legal_entity.sql';
        } else if (/approval_stage/i.test(ref) && /expenses/i.test(ref)) {
          sqlFile = 'manual_expense_approval_workflow.sql';
        } else if (/employee_letters|ManufactureHrmLetter/i.test(ref)) {
          sqlFile = 'manual_employee_letters.sql';
        } else if (/field_route/i.test(ref)) sqlFile = 'manual_field_routes.sql';
        else if (/fleet_vehicle_assignment/i.test(ref)) sqlFile = 'manual_field_rep.sql or manual_fleet_vehicles.sql';
        else if (/fleet_vehicle_documents/i.test(ref)) sqlFile = 'manual_fleet_vehicle_documents.sql';
        else if (/fleet_vehicle/i.test(ref)) sqlFile = 'manual_fleet_vehicles.sql';
        else if (/discount_amount/i.test(ref) && /retail_discount/i.test(ref)) {
          sqlFile = '20261028120000_retail_discount_flat_amount/migration.sql';
        }
        const detail = meta?.column ?? meta?.table ?? meta?.modelName;
        const hint = detail ? ` (${detail})` : '';
        const fixCmd = sqlFile
          ? `psql $DATABASE_URL -f packages/database/prisma/migrations/${sqlFile}`
          : runHint;
        message =
          exception.code === 'P2022'
            ? `Database column missing${hint}. Run: ${fixCmd}`
            : `Database schema is missing a table for this feature${hint}. Run: ${fixCmd}`;
      } else {
        this.logger.error(exception.message, exception.stack);
      }
    } else if (exception instanceof Error) {
      if (
        exception.message.includes('request entity too large') ||
        exception.name === 'PayloadTooLargeError'
      ) {
        status = HttpStatus.PAYLOAD_TOO_LARGE;
        message = 'Audio clip too large — speak shorter or retry';
      } else if (exception.message.includes('Insufficient stock')) {
        status = HttpStatus.BAD_REQUEST;
        message = exception.message;
      } else if (exception.message.includes('invalid input value for enum')) {
        status = HttpStatus.BAD_REQUEST;
        const enumHint = /ManufacturePoCategory|INTER_COMPANY/i.test(exception.message)
          ? 'packages/database/prisma/migrations/manual_po_inter_company_category.sql'
          : 'bash scripts/mfg-prod-migrate.sh --apply';
        message = `Database enum is out of date. Run: ${enumHint}`;
      } else if (exception.message.includes('does not exist')) {
        status = HttpStatus.BAD_REQUEST;
        message =
          'Database schema is out of date. Run: bash scripts/mfg-prod-migrate.sh --apply';
      } else {
        this.logger.error(exception.message, exception.stack);
      }
    }

    response.status(status).json({
      success: false,
      message,
      error: message,
      data: null,
      ...(errors && { errors }),
    });
  }
}
