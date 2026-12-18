import { normalizeHsnCode } from './eway-bill-payload.util';
import { resolveEwaySandboxCredential } from './eway-bill-sandbox.util';

export type SandboxSampleInput = {
  gstStateCode?: string;
  legalName?: string;
  vehicleNo?: string;
  docNo?: string;
  taxableTotal?: number;
  gstPercent?: number;
  isInterState?: boolean;
};

export type SandboxSampleResult = {
  gstStateCode: string;
  stateName: string;
  gstin: string;
  invoice: Record<string, unknown>;
  ewayPayload: Record<string, unknown>;
};

function formatEwayDate(d: Date): string {
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function buildSandboxEwaySample(input: SandboxSampleInput = {}): SandboxSampleResult {
  const gstStateCode = (input.gstStateCode ?? '29').trim().padStart(2, '0').slice(0, 2);
  const sandbox = resolveEwaySandboxCredential(gstStateCode) ?? resolveEwaySandboxCredential('29')!;
  const legalName = (input.legalName ?? 'Gumasta Manufacturing Pvt Ltd').slice(0, 100);
  const vehicleNo = (input.vehicleNo ?? 'KA05AB1234').replace(/\s+/g, '').slice(0, 15);
  const docNo = (input.docNo ?? `ST${String(Date.now()).slice(-8)}`).slice(0, 16);
  const taxableTotal = input.taxableTotal ?? 50000;
  const gstPercent = input.gstPercent ?? 18;
  const isInterState = input.isInterState ?? false;
  const taxAmount = Math.round((taxableTotal * gstPercent) / 100);
  const half = gstPercent / 2;
  const cgst = isInterState ? 0 : taxAmount / 2;
  const sgst = isInterState ? 0 : taxAmount / 2;
  const igst = isInterState ? taxAmount : 0;
  const grandTotal = taxableTotal + taxAmount;
  const now = new Date();
  const docDate = formatEwayDate(now);

  const fromPincode = gstStateCode === '29' ? 560034 : 500001;
  const toPincode = gstStateCode === '29' ? 560058 : 500002;
  const fromState = Number(gstStateCode);
  const toState = isInterState ? (fromState === 29 ? 9 : 29) : fromState;
  const toGstin = isInterState
    ? (resolveEwaySandboxCredential(String(toState).padStart(2, '0'))?.gstin ?? 'URP')
    : sandbox.gstin;

  const invoice = {
    documentType: 'DELIVERY_CHALLAN',
    documentLabel: 'Delivery Challan (Stock Transfer)',
    docNo,
    docDate,
    supplyType: 'Outward',
    subSupplyType: 'Stock Transfer',
    from: {
      gstin: sandbox.gstin,
      name: legalName,
      address: 'No 12 MG Road, Koramangala',
      place: gstStateCode === '29' ? 'Bengaluru' : 'Test City',
      pincode: fromPincode,
      stateCode: fromState,
    },
    to: {
      gstin: toGstin,
      name: `${legalName} — Branch`,
      address: 'Plot 5 Industrial Area, Peenya',
      place: isInterState ? 'Noida' : gstStateCode === '29' ? 'Bengaluru' : 'Test City',
      pincode: toPincode,
      stateCode: toState,
    },
    lines: [
      {
        productName: 'Honey 500g Jar',
        hsnCode: '04090000',
        quantity: 100,
        uom: 'NOS',
        taxableValue: taxableTotal,
        gstPercent,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
      },
    ],
    totals: {
      taxableTotal,
      cgstTotal: cgst,
      sgstTotal: sgst,
      igstTotal: igst,
      grandTotal,
      amountInWords: `Rupees ${grandTotal.toLocaleString('en-IN')} Only`,
    },
    transport: {
      mode: 'Road',
      vehicleNo,
      distanceKm: 0,
      vehicleType: 'Regular',
    },
    ewayRequired: grandTotal >= 50000,
  };

  const ewayPayload: Record<string, unknown> = {
    supplyType: 'O',
    subSupplyType: '8',
    subSupplyDesc: 'Stock Transfer',
    docType: 'CHL',
    docNo,
    docDate,
    fromGstin: sandbox.gstin,
    fromTrdName: legalName,
    fromAddr1: 'No 12 MG Road',
    fromAddr2: 'Koramangala',
    fromPlace: invoice.from.place,
    fromPincode: fromPincode,
    fromStateCode: fromState,
    actFromStateCode: fromState,
    toGstin,
    toTrdName: String(invoice.to.name),
    toAddr1: 'Plot 5 Industrial Area',
    toAddr2: 'Peenya',
    toPlace: invoice.to.place,
    toPincode: toPincode,
    toStateCode: toState,
    actToStateCode: toState,
    transactionType: 1,
    totalValue: taxableTotal,
    cgstValue: cgst,
    sgstValue: sgst,
    igstValue: igst,
    cessValue: 0,
    cessNonAdvolValue: 0,
    totInvValue: grandTotal,
    transMode: '1',
    transDistance: '0',
    vehicleNo,
    vehicleType: 'R',
    itemList: [
      {
        productName: 'Honey 500g Jar',
        productDesc: 'Honey 500g Jar',
        hsnCode: normalizeHsnCode('04090000'),
        quantity: 100,
        qtyUnit: 'NOS',
        taxableAmount: taxableTotal,
        cgstRate: isInterState ? 0 : half,
        sgstRate: isInterState ? 0 : half,
        igstRate: isInterState ? gstPercent : 0,
        cessRate: 0,
      },
    ],
  };

  return {
    gstStateCode,
    stateName: sandbox.stateName,
    gstin: sandbox.gstin,
    invoice,
    ewayPayload,
  };
}
