import { ManufactureStockTransferDocType } from '@gumasta/database';

export type EwayBillLineInput = {
  productName: string;
  hsnCode: string | null;
  quantity: number;
  uom: string | null;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  gstPercent: number;
};

export type EwayBillWarehouseInput = {
  gstin: string | null;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  stateCode: string | null;
  pincode: string | null;
};

export type BuildStockTransferEwayInput = {
  transferNo: string;
  transferDate: Date;
  documentType: ManufactureStockTransferDocType | string | null;
  sourceGstin: string | null;
  destGstin: string | null;
  sourceStateCode: string | null;
  destStateCode: string | null;
  isInterState: boolean;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  fromWarehouse: EwayBillWarehouseInput;
  toWarehouse: EwayBillWarehouseInput;
  legalName: string;
  vehicleNo?: string | null;
  transporterName?: string | null;
  lrNo?: string | null;
  lines: EwayBillLineInput[];
};

function normalizeEwayDocNo(docNo: string): string {
  const clean = docNo.replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  return clean || 'DOC1';
}

function formatEwayDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function toStateCode(v: string | null | undefined, gstin?: string | null): number {
  const fromField = (v ?? '').trim();
  if (/^\d{1,2}$/.test(fromField)) return Number(fromField.padStart(2, '0'));
  const fromGstin = (gstin ?? '').trim().slice(0, 2);
  if (/^\d{2}$/.test(fromGstin)) return Number(fromGstin);
  return 36;
}

function normalizeGstin(gstin: string | null | undefined, fallback = 'URP'): string {
  const g = (gstin ?? '').trim().toUpperCase();
  return g || fallback;
}

function splitAddress(address: string | null | undefined): { addr1: string; addr2: string } {
  const raw = (address ?? '').trim() || 'Address not available';
  if (raw.length <= 100) return { addr1: raw.slice(0, 100), addr2: '' };
  return { addr1: raw.slice(0, 100), addr2: raw.slice(100, 200) };
}

/** NIC requires ≥6 digit HSN for turnover ≥5Cr (error 283); ≥4 for smaller taxpayers. */
export function normalizeHsnCode(hsn: string | null | undefined): number {
  const digits = (hsn ?? '0').replace(/\D/g, '');
  if (!digits) return 0;
  const padded = digits.padStart(6, '0').slice(0, 8);
  return Number(padded) || 0;
}

function mapQtyUnit(uom: string | null | undefined): string {
  const code = (uom ?? 'NOS').trim().toUpperCase();
  const map: Record<string, string> = {
    NOS: 'NOS',
    PCS: 'NOS',
    PC: 'NOS',
    KG: 'KGS',
    KGS: 'KGS',
    G: 'GMS',
    GMS: 'GMS',
    L: 'LTR',
    LTR: 'LTR',
    ML: 'MLT',
    BOX: 'BOX',
    BAG: 'BAG',
    CTN: 'CTN',
  };
  return map[code] ?? 'NOS';
}

export type BuildSupplyBillEwayInput = {
  billNo: string;
  gstInvoiceNo?: string | null;
  billDate: Date;
  legalName: string;
  sellerGstin: string | null;
  sellerStateCode: string | null;
  sellerAddress: string | null;
  sellerCity: string | null;
  sellerState: string | null;
  sellerPincode: string | null;
  buyerName: string;
  buyerGstin: string | null;
  buyerStateCode: string | null;
  buyerAddress: string | null;
  buyerCity: string | null;
  buyerState: string | null;
  buyerPincode: string | null;
  taxableTotal: number;
  taxTotal: number;
  grandTotal: number;
  isInterState: boolean;
  vehicleNo?: string | null;
  transporterName?: string | null;
  lrNo?: string | null;
  lines: EwayBillLineInput[];
};

export function buildSupplyBillEwayPayload(input: BuildSupplyBillEwayInput): Record<string, unknown> {
  const fromGstin = normalizeGstin(input.sellerGstin);
  const toGstin = normalizeGstin(input.buyerGstin, 'URP');
  const fromState = toStateCode(input.sellerStateCode, fromGstin);
  const toState = toStateCode(input.buyerStateCode, toGstin);
  const fromAddr = splitAddress(input.sellerAddress);
  const toAddr = splitAddress(input.buyerAddress);
  const docNo = normalizeEwayDocNo(input.gstInvoiceNo ?? input.billNo);
  const hasGstInvoice = Boolean(input.gstInvoiceNo?.trim());

  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  const itemList = input.lines.map((line) => {
    cgstTotal += line.cgstAmount;
    sgstTotal += line.sgstAmount;
    igstTotal += line.igstAmount;
    const half = input.isInterState ? 0 : line.gstPercent / 2;
    return {
      productName: line.productName.slice(0, 100),
      productDesc: line.productName.slice(0, 100),
      hsnCode: normalizeHsnCode(line.hsnCode),
      quantity: line.quantity,
      qtyUnit: mapQtyUnit(line.uom),
      taxableAmount: line.taxableValue,
      cgstRate: input.isInterState ? 0 : half,
      sgstRate: input.isInterState ? 0 : half,
      igstRate: input.isInterState ? line.gstPercent : 0,
      cessRate: 0,
    };
  });

  if (cgstTotal + sgstTotal + igstTotal <= 0 && input.taxTotal > 0) {
    if (input.isInterState) igstTotal = input.taxTotal;
    else {
      cgstTotal = input.taxTotal / 2;
      sgstTotal = input.taxTotal / 2;
    }
  }

  return {
    supplyType: 'O',
    subSupplyType: '1',
    subSupplyDesc: 'Supply',
    docType: hasGstInvoice ? 'INV' : 'CHL',
    docNo,
    docDate: formatEwayDate(input.billDate),
    fromGstin,
    fromTrdName: input.legalName.slice(0, 100),
    fromAddr1: fromAddr.addr1,
    fromAddr2: fromAddr.addr2,
    fromPlace: (input.sellerCity ?? input.sellerState ?? 'Place').slice(0, 50),
    fromPincode: Number((input.sellerPincode ?? '500001').replace(/\D/g, '').slice(0, 6)) || 500001,
    fromStateCode: fromState,
    actFromStateCode: fromState,
    toGstin,
    toTrdName: input.buyerName.slice(0, 100),
    toAddr1: toAddr.addr1,
    toAddr2: toAddr.addr2,
    toPlace: (input.buyerCity ?? input.buyerState ?? 'Place').slice(0, 50),
    toPincode: Number((input.buyerPincode ?? '500001').replace(/\D/g, '').slice(0, 6)) || 500001,
    toStateCode: toState,
    actToStateCode: toState,
    transactionType: 1,
    totalValue: input.taxableTotal,
    cgstValue: cgstTotal,
    sgstValue: sgstTotal,
    igstValue: igstTotal,
    cessValue: 0,
    cessNonAdvolValue: 0,
    totInvValue: input.grandTotal,
    transporterName: (input.transporterName ?? '').slice(0, 100),
    transporterId: '',
    transDocNo: (input.lrNo ?? '').slice(0, 15),
    transDocDate: input.lrNo ? formatEwayDate(input.billDate) : '',
    transMode: '1',
    transDistance: '0',
    vehicleNo: (input.vehicleNo ?? 'NA').replace(/\s+/g, '').slice(0, 15),
    vehicleType: 'R',
    itemList,
  };
}

export function buildStockTransferEwayPayload(input: BuildStockTransferEwayInput): Record<string, unknown> {
  const docType =
    input.documentType === ManufactureStockTransferDocType.DELIVERY_CHALLAN ? 'CHL' : 'INV';
  const fromGstin = normalizeGstin(input.sourceGstin ?? input.fromWarehouse.gstin);
  const toGstin = normalizeGstin(input.destGstin ?? input.toWarehouse.gstin, 'URP');
  const fromState = toStateCode(input.sourceStateCode ?? input.fromWarehouse.stateCode, fromGstin);
  const toState = toStateCode(input.destStateCode ?? input.toWarehouse.stateCode, toGstin);
  const fromAddr = splitAddress(input.fromWarehouse.address);
  const toAddr = splitAddress(input.toWarehouse.address);

  const itemList = input.lines.map((line) => {
    const half = input.isInterState ? 0 : line.gstPercent / 2;
    return {
      productName: line.productName.slice(0, 100),
      productDesc: line.productName.slice(0, 100),
      hsnCode: normalizeHsnCode(line.hsnCode),
      quantity: line.quantity,
      qtyUnit: mapQtyUnit(line.uom),
      taxableAmount: line.taxableValue,
      cgstRate: input.isInterState ? 0 : half,
      sgstRate: input.isInterState ? 0 : half,
      igstRate: input.isInterState ? line.gstPercent : 0,
      cessRate: 0,
    };
  });

  return {
    supplyType: 'O',
    subSupplyType: '8',
    subSupplyDesc: 'Stock Transfer',
    docType,
    docNo: normalizeEwayDocNo(input.transferNo),
    docDate: formatEwayDate(input.transferDate),
    fromGstin,
    fromTrdName: input.legalName.slice(0, 100),
    fromAddr1: fromAddr.addr1,
    fromAddr2: fromAddr.addr2,
    fromPlace: (input.fromWarehouse.city ?? input.fromWarehouse.state ?? 'Place').slice(0, 50),
    fromPincode: Number((input.fromWarehouse.pincode ?? '500001').replace(/\D/g, '').slice(0, 6)) || 500001,
    fromStateCode: fromState,
    actFromStateCode: fromState,
    toGstin,
    toTrdName: (input.toWarehouse.name || input.legalName).slice(0, 100),
    toAddr1: toAddr.addr1,
    toAddr2: toAddr.addr2,
    toPlace: (input.toWarehouse.city ?? input.toWarehouse.state ?? 'Place').slice(0, 50),
    toPincode: Number((input.toWarehouse.pincode ?? '500001').replace(/\D/g, '').slice(0, 6)) || 500001,
    toStateCode: toState,
    actToStateCode: toState,
    transactionType: 1,
    totalValue: input.taxableTotal,
    cgstValue: input.cgstTotal,
    sgstValue: input.sgstTotal,
    igstValue: input.igstTotal,
    cessValue: 0,
    cessNonAdvolValue: 0,
    totInvValue: input.grandTotal,
    transporterName: (input.transporterName ?? '').slice(0, 100),
    transporterId: '',
    transDocNo: (input.lrNo ?? '').slice(0, 15),
    transDocDate: input.lrNo ? formatEwayDate(input.transferDate) : '',
    transMode: '1',
    transDistance: '0',
    vehicleNo: (input.vehicleNo ?? 'NA').replace(/\s+/g, '').slice(0, 15),
    vehicleType: 'R',
    itemList,
  };
}

export function extractEwayBillNo(response: Record<string, unknown>): string | null {
  const data = response.data;
  let parsed: Record<string, unknown> | null = null;

  if (typeof data === 'string' && data.trim()) {
    try {
      parsed = JSON.parse(data) as Record<string, unknown>;
    } catch {
      if (/^\d{12}$/.test(data.trim())) return data.trim();
    }
  } else if (data && typeof data === 'object') {
    parsed = data as Record<string, unknown>;
  }

  const candidates = [
    parsed?.ewayBillNo,
    parsed?.ewbNo,
    parsed?.EwbNo,
    response.ewayBillNo,
    response.ewbNo,
  ];
  for (const c of candidates) {
    const s = String(c ?? '').trim();
    if (/^\d{12}$/.test(s)) return s;
  }
  return null;
}
