import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type DelhiveryMode = 'STAGING' | 'PRODUCTION';

export type DelhiveryCreds = {
  token: string;
  clientName: string;
  mode: DelhiveryMode;
};

export type DelhiveryWarehouseInput = {
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pin: string;
  country?: string;
  email?: string;
  registered_name?: string;
  return_address?: string;
  return_pin?: string;
  return_city?: string;
  return_state?: string;
  return_country?: string;
};

export type DelhiveryShipmentInput = {
  orderId: string;
  waybill?: string;
  paymentMode: 'Prepaid' | 'COD' | 'Pickup';
  codAmount?: number;
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pin: string;
  country?: string;
  productsDesc: string;
  totalAmount: number;
  quantity: number;
  weightKg: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  pickupLocationName: string;
  sellerGstTin?: string;
  hsnCode?: string;
  shippingMode?: 'Surface' | 'Express';
};

/** Delhivery state_code → state / UT name. */
const INDIA_STATE_BY_CODE: Record<string, string> = {
  AN: 'Andaman and Nicobar Islands', AP: 'Andhra Pradesh', AR: 'Arunachal Pradesh', AS: 'Assam',
  BR: 'Bihar', CH: 'Chandigarh', CG: 'Chhattisgarh', CT: 'Chhattisgarh', DD: 'Dadra and Nagar Haveli and Daman and Diu',
  DN: 'Dadra and Nagar Haveli and Daman and Diu', DL: 'Delhi', GA: 'Goa', GJ: 'Gujarat', HR: 'Haryana',
  HP: 'Himachal Pradesh', JK: 'Jammu and Kashmir', JH: 'Jharkhand', KA: 'Karnataka', KL: 'Kerala',
  LA: 'Ladakh', LD: 'Lakshadweep', MP: 'Madhya Pradesh', MH: 'Maharashtra', MN: 'Manipur',
  ML: 'Meghalaya', MZ: 'Mizoram', NL: 'Nagaland', OD: 'Odisha', OR: 'Odisha', PY: 'Puducherry',
  PB: 'Punjab', RJ: 'Rajasthan', SK: 'Sikkim', TN: 'Tamil Nadu', TG: 'Telangana', TS: 'Telangana',
  TR: 'Tripura', UP: 'Uttar Pradesh', UK: 'Uttarakhand', UT: 'Uttarakhand', WB: 'West Bengal',
};

/**
 * Delhivery Express B2C client.
 * Docs: https://delhivery-express-api-doc.readme.io/reference/7-steps-of-integration
 * Auth: Authorization: Token <api_token>
 */
@Injectable()
export class DelhiveryClient {
  private readonly logger = new Logger(DelhiveryClient.name);

  constructor(private readonly config: ConfigService) {}

  globalCreds(): Partial<DelhiveryCreds> {
    const token = (this.config.get<string>('DELHIVERY_API_TOKEN') || '').trim();
    const clientName = (
      this.config.get<string>('DELHIVERY_CLIENT_NAME') || ''
    ).trim();
    const mode = (
      this.config.get<string>('DELHIVERY_MODE') || 'STAGING'
    ).toUpperCase() as DelhiveryMode;
    return {
      token: token || undefined,
      clientName: clientName || undefined,
      mode: mode === 'PRODUCTION' ? 'PRODUCTION' : 'STAGING',
    };
  }

  baseUrl(mode: DelhiveryMode) {
    if (mode === 'PRODUCTION') return 'https://track.delhivery.com';
    return 'https://staging-express.delhivery.com';
  }

  private headers(token: string) {
    return {
      Authorization: `Token ${token}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
  }

  private async fetchPincode(creds: DelhiveryCreds, pin: string) {
    const url = `${this.baseUrl(creds.mode)}/c/api/pin-codes/json/?filter_codes=${encodeURIComponent(pin)}`;
    const res = await fetch(url, { headers: this.headers(creds.token) });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      this.logger.warn(`Delhivery pincode ${pin} (${creds.mode}): ${res.status}`);
      return {
        serviceable: false,
        prepaid: false,
        cod: false,
        district: null,
        stateCode: null,
        stateName: null,
        oda: false,
        checkFailed: true,
        pincode: pin,
        httpStatus: res.status,
        modeUsed: creds.mode,
        raw: json,
      };
    }
    const list = (json.delivery_codes ?? json) as unknown;
    const rows = Array.isArray(list) ? list : [];
    const first = rows[0] as
      | {
          postal_code?: {
            pin?: string;
            prepaid?: string;
            pre_paid?: string;
            cod?: string;
            district?: string;
            state_code?: string;
            inc?: string;
            is_oda?: string;
          };
        }
      | undefined;
    const pc = first?.postal_code;
    const prepaid = String(pc?.pre_paid ?? pc?.prepaid ?? '').toUpperCase() === 'Y';
    const cod = String(pc?.cod ?? '').toUpperCase() === 'Y';
    // Prefer the state code; "inc" (e.g. "Bangalore_Basavanagudi_C (Karnataka)") names the hub's state,
    // which differs for border pincodes like New Delhi (hub in Haryana).
    const code = pc?.state_code?.trim().toUpperCase() || '';
    const stateFromInc = /\(([^)]+)\)\s*$/.exec(String(pc?.inc ?? ''))?.[1]?.trim() || null;
    const stateName = INDIA_STATE_BY_CODE[code] ?? stateFromInc;
    return {
      serviceable: Boolean(pc && (prepaid || cod)),
      prepaid,
      cod,
      district: pc?.district?.trim() || null,
      stateCode: pc?.state_code?.trim() || null,
      stateName,
      oda: String(pc?.is_oda ?? '').toUpperCase() === 'Y',
      checkFailed: false,
      pincode: pin,
      httpStatus: res.status,
      modeUsed: creds.mode,
      raw: json,
    };
  }

  /**
   * Live courier charge (Delhivery "invoice/charges" API) for a parcel.
   * Returns null when the API rejects the request so callers can fall back to a flat fee.
   */
  async calculateCharges(
    creds: DelhiveryCreds,
    input: {
      originPin: string;
      destPin: string;
      weightGrams: number;
      payment: 'Pre-paid' | 'COD';
      express?: boolean;
    },
  ): Promise<{ total: number; zone: string | null; chargedWeightGrams: number | null } | null> {
    const q = new URLSearchParams({
      md: input.express ? 'E' : 'S',
      ss: 'Delivered',
      o_pin: input.originPin.replace(/\D/g, '').slice(0, 6),
      d_pin: input.destPin.replace(/\D/g, '').slice(0, 6),
      cgm: String(Math.max(1, Math.round(input.weightGrams))),
      pt: input.payment,
    });
    const url = `${this.baseUrl(creds.mode)}/api/kinko/v1/invoice/charges/.json?${q}`;
    try {
      const res = await fetch(url, {
        headers: this.headers(creds.token),
        signal: AbortSignal.timeout(6000),
      });
      const json = (await res.json().catch(() => null)) as unknown;
      const row = (Array.isArray(json) ? json[0] : null) as
        | { total_amount?: number; zone?: string; charged_weight?: number }
        | null;
      const total = Number(row?.total_amount);
      if (!res.ok || !Number.isFinite(total) || total <= 0) {
        this.logger.warn(`Delhivery charges ${q.get('o_pin')}→${q.get('d_pin')}: HTTP ${res.status}`);
        return null;
      }
      return {
        total,
        zone: row?.zone ?? null,
        chargedWeightGrams: row?.charged_weight != null ? Number(row.charged_weight) : null,
      };
    } catch (e) {
      this.logger.warn(`Delhivery charges failed: ${String(e)}`);
      return null;
    }
  }

  async checkPincode(creds: DelhiveryCreds, pincode: string) {
    const pin = pincode.replace(/\D/g, '').slice(0, 6);
    const primary = await this.fetchPincode(creds, pin);
    if (!primary.checkFailed || (primary.httpStatus !== 401 && primary.httpStatus !== 403)) {
      return primary;
    }
    const altMode: DelhiveryMode =
      creds.mode === 'PRODUCTION' ? 'STAGING' : 'PRODUCTION';
    const fallback = await this.fetchPincode({ ...creds, mode: altMode }, pin);
    if (!fallback.checkFailed) {
      this.logger.warn(
        `Delhivery token works in ${altMode}, not ${creds.mode} — using ${altMode} for pin ${pin}`,
      );
      return fallback;
    }
    return primary;
  }

  /** Returns 200 when token is valid for the given Delhivery environment. */
  async probeToken(token: string, mode: DelhiveryMode) {
    const url = `${this.baseUrl(mode)}/c/api/pin-codes/json/?filter_codes=110001`;
    const res = await fetch(url, { headers: this.headers(token) });
    return { ok: res.ok, status: res.status, mode };
  }

  /** Live tokens → PRODUCTION; test tokens → STAGING. */
  async detectMode(token: string): Promise<DelhiveryMode | null> {
    for (const mode of ['PRODUCTION', 'STAGING'] as DelhiveryMode[]) {
      const probe = await this.probeToken(token, mode);
      if (probe.ok) return mode;
    }
    return null;
  }

  /** Validate API token — tries configured mode, then the other. */
  async validateToken(creds: DelhiveryCreds) {
    const primary = await this.probeToken(creds.token, creds.mode);
    if (primary.ok) {
      const probe = await this.checkPincode(creds, '110001');
      return {
        valid: true,
        mode: creds.mode,
        clientName: creds.clientName,
        httpStatus: primary.status,
        probe,
      };
    }
    const alt: DelhiveryCreds['mode'] =
      creds.mode === 'PRODUCTION' ? 'STAGING' : 'PRODUCTION';
    const secondary = await this.probeToken(creds.token, alt);
    if (secondary.ok) {
      return {
        valid: false,
        mode: creds.mode,
        worksInMode: alt,
        clientName: creds.clientName,
        httpStatus: primary.status,
        message: `Token is valid for ${alt} but settings use ${creds.mode}. Switch mode and Save.`,
        probe: null,
      };
    }
    return {
      valid: false,
      mode: creds.mode,
      clientName: creds.clientName,
      httpStatus: primary.status,
      message:
        primary.status === 401
          ? 'Delhivery rejected token (401). Paste fresh token from Delhivery One → API Setup.'
          : `Delhivery unreachable (${primary.status}). Try again.`,
      probe: null,
    };
  }

  /**
   * Delhivery does not document a public list-warehouses API.
   * Try known internal endpoints; returns [] if unavailable.
   */
  async listClientWarehouses(creds: DelhiveryCreds) {
    const base = this.baseUrl(creds.mode);
    const attempts = [
      `${base}/api/backend/clientwarehouse/`,
      `${base}/api/backend/clientwarehouse/list/`,
      `${base}/api/backend/clientwarehouse/fetch/?client=${encodeURIComponent(creds.clientName)}`,
    ];
    for (const url of attempts) {
      try {
        const res = await fetch(url, { headers: this.headers(creds.token) });
        if (!res.ok) continue;
        const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const rows = this.parseWarehouseList(json);
        if (rows.length) {
          return { ok: true, warehouses: rows, raw: json, source: url };
        }
      } catch (e) {
        this.logger.debug(`Warehouse list ${url}: ${String(e)}`);
      }
    }
    return { ok: false, warehouses: [] as DelhiveryWarehouseInput[], raw: null, source: null };
  }

  private parseWarehouseList(json: Record<string, unknown>): DelhiveryWarehouseInput[] {
    const candidates = [
      json.data,
      json.warehouses,
      json.Warehouses,
      json.client_warehouses,
      json,
    ];
    for (const c of candidates) {
      if (!Array.isArray(c)) continue;
      const mapped = c
        .map((row) => this.mapWarehouseRow(row as Record<string, unknown>))
        .filter(Boolean) as DelhiveryWarehouseInput[];
      if (mapped.length) return mapped;
    }
    return [];
  }

  private mapWarehouseRow(row: Record<string, unknown>): DelhiveryWarehouseInput | null {
    const name = String(row.name ?? row.warehouse_name ?? row.registered_name ?? '').trim();
    if (!name) return null;
    const pin = String(row.pin ?? row.pincode ?? row.return_pin ?? '').replace(/\D/g, '').slice(0, 6);
    return {
      name,
      phone: String(row.phone ?? row.contact ?? '9999999999').replace(/\D/g, '').slice(-10),
      address: String(row.address ?? row.return_address ?? row.add ?? '—'),
      city: String(row.city ?? row.return_city ?? ''),
      state: String(row.state ?? row.return_state ?? ''),
      pin: pin.length === 6 ? pin : '110001',
      country: String(row.country ?? row.return_country ?? 'India'),
      email: row.email ? String(row.email) : undefined,
      registered_name: row.registered_name ? String(row.registered_name) : undefined,
    };
  }

  async createWarehouse(creds: DelhiveryCreds, input: DelhiveryWarehouseInput) {
    const url = `${this.baseUrl(creds.mode)}/api/backend/clientwarehouse/create/`;
    const body = {
      name: input.name,
      registered_name: input.registered_name || creds.clientName || input.name,
      address: input.address,
      pin: input.pin,
      phone: input.phone,
      city: input.city,
      state: input.state,
      country: input.country || 'India',
      email: input.email || undefined,
      return_address: input.return_address || input.address,
      return_pin: input.return_pin || input.pin,
      return_city: input.return_city || input.city,
      return_state: input.return_state || input.state,
      return_country: input.return_country || input.country || 'India',
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(creds.token),
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, raw: json };
  }

  async createShipment(creds: DelhiveryCreds, input: DelhiveryShipmentInput) {
    const url = `${this.baseUrl(creds.mode)}/api/cmu/create.json`;
    const shipment: Record<string, unknown> = {
      order: input.orderId,
      phone: input.phone,
      name: input.name,
      add: input.address,
      pin: input.pin,
      city: input.city,
      state: input.state,
      country: input.country || 'India',
      payment_mode: input.paymentMode,
      products_desc: this.sanitize(input.productsDesc),
      order_date: new Date().toISOString().slice(0, 10),
      total_amount: input.totalAmount,
      quantity: String(input.quantity),
      weight: Math.max(0.1, Number(input.weightKg.toFixed(2))),
      shipment_height: input.heightCm ?? 10,
      shipment_width: input.widthCm ?? 10,
      shipment_length: input.lengthCm ?? 10,
      shipping_mode: input.shippingMode || 'Surface',
    };
    if (input.waybill) shipment.waybill = input.waybill;
    if (input.paymentMode === 'COD' && input.codAmount != null) {
      shipment.cod_amount = input.codAmount;
    }
    if (input.sellerGstTin) shipment.seller_gst_tin = input.sellerGstTin;
    if (input.hsnCode) shipment.hsn_code = input.hsnCode;

    const payload = {
      shipments: [shipment],
      pickup_location: { name: input.pickupLocationName },
    };

    const form = new URLSearchParams();
    form.set('format', 'json');
    form.set('data', JSON.stringify(payload));

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Token ${creds.token}`,
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const packages = (json.packages ?? json.Package ?? []) as Array<
      Record<string, unknown>
    >;
    const pkg = Array.isArray(packages) ? packages[0] : undefined;
    const waybill = String(
      pkg?.waybill ?? pkg?.Waybill ?? json.waybill ?? '',
    ).trim();
    const success =
      res.ok &&
      (Boolean(waybill) ||
        String(json.success ?? pkg?.status ?? '').toLowerCase() === 'true' ||
        String(pkg?.status ?? '').toLowerCase() === 'success');

    return {
      ok: success,
      status: res.status,
      waybill: waybill || null,
      trackingUrl: waybill
        ? `https://www.delhivery.com/track/package/${waybill}`
        : null,
      raw: json,
    };
  }

  async track(creds: DelhiveryCreds, waybill: string) {
    const url = `${this.baseUrl(creds.mode)}/api/v1/packages/json/?waybill=${encodeURIComponent(waybill)}`;
    const res = await fetch(url, { headers: this.headers(creds.token) });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const shipmentData = (json.ShipmentData ?? json) as unknown;
    const rows = Array.isArray(shipmentData) ? shipmentData : [];
    const first = rows[0] as
      | { Shipment?: { Status?: { Status?: string } | string } }
      | undefined;
    const st = first?.Shipment?.Status;
    const status = String(
      (typeof st === 'object' && st ? st.Status : st) ?? json.status ?? '',
    );
    return { ok: res.ok, status, raw: json };
  }

  /** Packing slip JSON (render as printable label). Optional pdf=true when Delhivery supports it. */
  async packingSlip(creds: DelhiveryCreds, waybill: string, asPdf = false) {
    const q = new URLSearchParams({ wbns: waybill });
    if (asPdf) q.set('pdf', 'true');
    const url = `${this.baseUrl(creds.mode)}/api/p/packing_slip?${q}`;
    const res = await fetch(url, { headers: this.headers(creds.token) });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/pdf') || contentType.includes('octet-stream')) {
      const buf = Buffer.from(await res.arrayBuffer());
      return {
        ok: res.ok,
        pdfBase64: buf.toString('base64'),
        contentType: contentType || 'application/pdf',
        raw: null as Record<string, unknown> | null,
      };
    }
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      ok: res.ok,
      pdfBase64: null as string | null,
      contentType: 'application/json',
      raw: json,
    };
  }

  /** Cancel / edit shipment (cancellation). */
  async cancelShipment(creds: DelhiveryCreds, waybill: string, remark = 'Cancelled by seller') {
    const url = `${this.baseUrl(creds.mode)}/api/p/edit`;
    const body = {
      waybill,
      cancellation: 'true',
      remark,
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(creds.token),
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const ok =
      res.ok &&
      String(json.status ?? json.Status ?? json.success ?? '').toLowerCase() !==
        'false';
    return { ok, status: res.status, raw: json };
  }

  /** Schedule pickup for manifested packages. */
  async createPickupRequest(
    creds: DelhiveryCreds,
    input: {
      pickupLocationName: string;
      pickupDate?: string;
      pickupTime?: string;
      expectedPackageCount?: number;
    },
  ) {
    const url = `${this.baseUrl(creds.mode)}/fm/request/new/`;
    const body = {
      pickup_location: input.pickupLocationName,
      pickup_date: input.pickupDate || new Date().toISOString().slice(0, 10),
      pickup_time: input.pickupTime || '14:00:00',
      expected_package_count: String(input.expectedPackageCount ?? 1),
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(creds.token),
      body: JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, raw: json };
  }

  private sanitize(text: string) {
    return text.replace(/[&#%;\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  }
}
