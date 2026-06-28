import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

type GstinCheckAddress = {
  flno?: string;
  bno?: string;
  bnm?: string;
  st?: string;
  loc?: string;
  city?: string;
  dst?: string;
  stcd?: string;
  pncd?: string;
};

type GstinCheckApiData = {
  gstin?: string;
  lgnm?: string;
  tradeNam?: string;
  sts?: string;
  dty?: string;
  rgdt?: string;
  ctb?: string;
  nba?: string[];
  pradr?: {
    adr?: string;
    addr?: GstinCheckAddress;
  };
};

type GstinCheckApiResponse = {
  flag?: boolean;
  message?: string;
  data?: GstinCheckApiData;
};

export type GstinLookupResult = {
  gstin: string;
  legalName: string;
  tradeName: string;
  status: string;
  dealerType: string;
  registrationDate: string;
  constitution: string;
  natureOfBusiness: string[];
  address: {
    full: string;
    line1: string;
    city: string;
    district: string;
    state: string;
    pincode: string;
  };
  raw: GstinCheckApiData;
};

@Injectable()
export class GstinLookupService {
  private readonly logger = new Logger(GstinLookupService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(private readonly configService: ConfigService) {
    this.baseUrl = this.configService.get<string>(
      'GSTIN_CHECK_BASE_URL',
      'https://sheet.gstincheck.co.in/check',
    );
    this.apiKey = this.configService.get<string>('GSTIN_CHECK_API_KEY', '');
  }

  async lookup(gstin: string): Promise<GstinLookupResult> {
    const normalized = gstin.toUpperCase().trim();
    if (!GSTIN_REGEX.test(normalized)) {
      throw new BadRequestException('Invalid GSTIN format');
    }
    if (!this.apiKey) {
      throw new BadRequestException('GSTIN_CHECK_API_KEY is not configured in environment');
    }

    const url = `${this.baseUrl.replace(/\/$/, '')}/${this.apiKey}/${normalized}`;

    let res: Response;
    try {
      res = await fetch(url, { method: 'GET' });
    } catch (err) {
      this.logger.error(`GSTIN lookup failed for ${normalized}: ${err}`);
      throw new ServiceUnavailableException('GSTIN verification service is unreachable');
    }

    const body = (await res.json().catch(() => ({}))) as GstinCheckApiResponse;

    if (!res.ok) {
      throw new ServiceUnavailableException(
        body.message ?? `GSTIN verification failed (HTTP ${res.status})`,
      );
    }

    if (!body.flag || !body.data?.gstin) {
      throw new NotFoundException(body.message ?? 'GSTIN not found');
    }

    return this.mapResponse(body.data);
  }

  private mapResponse(data: GstinCheckApiData): GstinLookupResult {
    const addr = data.pradr?.addr;
    const line1 = [addr?.bno, addr?.bnm, addr?.st].filter(Boolean).join(', ');

    return {
      gstin: data.gstin ?? '',
      legalName: data.lgnm ?? '',
      tradeName: data.tradeNam ?? data.lgnm ?? '',
      status: data.sts ?? '',
      dealerType: data.dty ?? '',
      registrationDate: data.rgdt ?? '',
      constitution: data.ctb ?? '',
      natureOfBusiness: data.nba ?? [],
      address: {
        full: data.pradr?.adr ?? '',
        line1,
        city: addr?.loc ?? addr?.city ?? '',
        district: addr?.dst ?? '',
        state: addr?.stcd ?? '',
        pincode: addr?.pncd ?? '',
      },
      raw: data,
    };
  }
}
