import { ManufactureStockTransferDocType } from '@gumasta/database';
import {
  isInterState,
  placeOfSupplyLabel,
  round2,
  splitTaxAmount,
  stateCodeFromGstin,
} from './manufacturing-gst-report.util';

export type WarehouseGstProfile = {
  warehouseId: string;
  gstin: string | null;
  stateCode: string | null;
  state: string | null;
};

export type TransferLineInput = {
  variantId: string;
  quantity: number;
  unitCost: number;
  hsnCode?: string | null;
  gstPercent: number;
  lotNo?: string | null;
  expiryDate?: string | null;
  productionBatchId?: string | null;
};

export type TransferLineTax = {
  variantId: string;
  quantity: number;
  unitCost: number;
  hsnCode: string | null;
  gstPercent: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
  lotNo?: string | null;
  expiryDate?: string | null;
  productionBatchId?: string | null;
};

export type TransferTaxSummary = {
  documentType: ManufactureStockTransferDocType;
  isInterState: boolean;
  sourceGstin: string | null;
  destGstin: string | null;
  sourceStateCode: string | null;
  destStateCode: string | null;
  placeOfSupply: string | null;
  lines: TransferLineTax[];
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  ewayBillRequired: boolean;
  taxApplicable: boolean;
  complianceNotes: string[];
};

/** Consignment value crosses ₹50,000 e-way threshold (Rule 138). */
export function isEwayBillThresholdMet(consignmentValue: number): boolean {
  return consignmentValue >= 50000;
}

/**
 * Block dispatch without e-way number when mandatory.
 * Same-GSTIN delivery challan (internal warehouse → branch) — optional; HQ may still add e-way.
 * Different GSTIN stock transfer invoice — required when value ≥ ₹50,000.
 */
export function isEwayBillRequired(
  consignmentValue: number,
  documentType?: ManufactureStockTransferDocType | string | null,
): boolean {
  if (!isEwayBillThresholdMet(consignmentValue)) return false;
  if (documentType === ManufactureStockTransferDocType.DELIVERY_CHALLAN) return false;
  if (documentType === 'DELIVERY_CHALLAN') return false;
  return true;
}

/** Block stock-transfer dispatch without e-way when true. Default false = optional at dispatch. */
export function isDispatchEwayEnforced(): boolean {
  return process.env.EWAYBILL_DISPATCH_REQUIRED === 'true';
}

function normalizeGstin(gstin: string | null | undefined) {
  const g = (gstin ?? '').trim().toUpperCase();
  return g || null;
}

/** Same GSTIN → delivery challan (no tax). Different registration → stock transfer tax invoice. */
export function resolveTransferDocumentType(
  source: WarehouseGstProfile,
  dest: WarehouseGstProfile,
): {
  documentType: ManufactureStockTransferDocType;
  isInterState: boolean;
  sourceGstin: string | null;
  destGstin: string | null;
  sourceStateCode: string | null;
  destStateCode: string | null;
  placeOfSupply: string | null;
} {
  const sourceGstin = normalizeGstin(source.gstin);
  const destGstin = normalizeGstin(dest.gstin);
  const sourceStateCode = source.stateCode ?? stateCodeFromGstin(sourceGstin) ?? null;
  const destStateCode = dest.stateCode ?? stateCodeFromGstin(destGstin) ?? null;

  const interstate = isInterState(source.state, dest.state, sourceGstin, destGstin);
  const placeOfSupply = placeOfSupplyLabel(dest.state, destGstin) || destStateCode;

  if (sourceGstin && destGstin && sourceGstin === destGstin) {
    return {
      documentType: ManufactureStockTransferDocType.DELIVERY_CHALLAN,
      isInterState: interstate,
      sourceGstin,
      destGstin,
      sourceStateCode,
      destStateCode,
      placeOfSupply,
    };
  }

  return {
    documentType: ManufactureStockTransferDocType.STOCK_TRANSFER_INVOICE,
    isInterState: interstate,
    sourceGstin,
    destGstin,
    sourceStateCode,
    destStateCode,
    placeOfSupply,
  };
}

export function computeTransferTax(
  source: WarehouseGstProfile,
  dest: WarehouseGstProfile,
  lines: TransferLineInput[],
): TransferTaxSummary {
  const doc = resolveTransferDocumentType(source, dest);
  const isChallan = doc.documentType === ManufactureStockTransferDocType.DELIVERY_CHALLAN;

  const taxedLines: TransferLineTax[] = lines.map((line) => {
    const taxableValue = round2(line.quantity * line.unitCost);
    if (isChallan) {
      return {
        variantId: line.variantId,
        quantity: line.quantity,
        unitCost: line.unitCost,
        hsnCode: line.hsnCode ?? null,
        gstPercent: line.gstPercent,
        taxableValue,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        lineTotal: taxableValue,
        lotNo: line.lotNo ?? null,
        expiryDate: line.expiryDate ?? null,
        productionBatchId: line.productionBatchId ?? null,
      };
    }

    const gstAmount = round2(taxableValue * line.gstPercent / 100);
    const split = splitTaxAmount(gstAmount, doc.isInterState);
    const lineTotal = round2(taxableValue + gstAmount);

    return {
      variantId: line.variantId,
      quantity: line.quantity,
      unitCost: line.unitCost,
      hsnCode: line.hsnCode ?? null,
      gstPercent: line.gstPercent,
      taxableValue,
      cgstAmount: split.cgst,
      sgstAmount: split.sgst,
      igstAmount: split.igst,
      lineTotal,
      lotNo: line.lotNo ?? null,
      expiryDate: line.expiryDate ?? null,
      productionBatchId: line.productionBatchId ?? null,
    };
  });

  const taxableTotal = round2(taxedLines.reduce((s, l) => s + l.taxableValue, 0));
  const cgstTotal = round2(taxedLines.reduce((s, l) => s + l.cgstAmount, 0));
  const sgstTotal = round2(taxedLines.reduce((s, l) => s + l.sgstAmount, 0));
  const igstTotal = round2(taxedLines.reduce((s, l) => s + l.igstAmount, 0));
  const grandTotal = round2(taxedLines.reduce((s, l) => s + l.lineTotal, 0));
  const taxApplicable = !isChallan;
  const ewayBillRequired = isEwayBillRequired(grandTotal, doc.documentType);

  const complianceNotes: string[] = [];
  if (isChallan) {
    complianceNotes.push('Same GSTIN — Delivery Challan (no tax invoice).');
  } else {
    complianceNotes.push('Different GSTIN — Stock Transfer Invoice with GST.');
    complianceNotes.push(
      doc.isInterState
        ? 'Inter-state: IGST applicable on taxable value.'
        : 'Intra-state: CGST + SGST applicable.',
    );
  }
  if (ewayBillRequired) {
    complianceNotes.push('E-way bill required (consignment value ≥ ₹50,000).');
  } else if (isEwayBillThresholdMet(grandTotal) && isChallan) {
    complianceNotes.push(
      'E-way bill optional for same-GSTIN delivery challan (add before dispatch if you use one).',
    );
  }

  return {
    ...doc,
    lines: taxedLines,
    taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    grandTotal,
    ewayBillRequired,
    taxApplicable,
    complianceNotes,
  };
}
