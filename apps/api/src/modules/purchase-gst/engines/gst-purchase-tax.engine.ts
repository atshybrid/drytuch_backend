import { GstReturnClassification } from '@gumasta/database';
import {
  isInterState,
  round2,
  splitTaxAmount,
} from '../../manufacturing/manufacturing-gst-report.util';
import { determineItcEligible } from './gst-itc.engine';
import { taxabilityGstRate } from './gst-product-classification.engine';
import { determineRcmApplicable } from './gst-rcm.engine';
import { resolveGstr2bStatus, resolveReturnClassification } from './gst-return-mapping.engine';
import type {
  PurchaseHeaderTaxResult,
  PurchaseLineTaxInput,
  ProductGstSnapshot,
  PurchaseLineTaxResult,
  SupplierGstContext,
  TaxRuleSnapshot,
} from './gst-types';

export type ComputePurchaseTaxInput = {
  lines: PurchaseLineTaxInput[];
  productClassifications: ProductGstSnapshot[];
  supplier: SupplierGstContext;
  taxRules: (TaxRuleSnapshot | null)[];
  companyState: string | null;
  companyGstin: string | null;
  placeOfSupplyStateCode: string | null;
  forceRcm?: boolean;
};

function aggregateClassification(lines: PurchaseLineTaxResult[]): GstReturnClassification {
  const priority = [
    GstReturnClassification.RCM_INWARD,
    GstReturnClassification.NORMAL_REGISTERED_INWARD,
    GstReturnClassification.NORMAL_UNREGISTERED_INWARD,
    GstReturnClassification.EXEMPT_INWARD,
    GstReturnClassification.NIL_RATED_INWARD,
    GstReturnClassification.NON_GST_INWARD,
  ];
  for (const p of priority) {
    if (lines.some((l) => l.returnClassification === p)) return p;
  }
  return lines[0]?.returnClassification ?? GstReturnClassification.NORMAL_UNREGISTERED_INWARD;
}

export function computePurchaseLineTax(
  line: PurchaseLineTaxInput,
  product: ProductGstSnapshot,
  supplier: SupplierGstContext,
  taxRule: TaxRuleSnapshot | null,
  companyState: string | null,
  companyGstin: string | null,
  placeOfSupplyStateCode: string | null,
  forceRcm?: boolean,
): PurchaseLineTaxResult {
  const taxableValue = round2(line.quantity * line.rate);
  const gstRatePercent = taxabilityGstRate(product.taxability, product.gstRatePercent);
  const supplierGstCharged = round2(line.supplierGstCharged ?? 0);

  const interstate = isInterState(
    companyState,
    supplier.stateName,
    companyGstin,
    supplier.gstin,
  ) || Boolean(
    placeOfSupplyStateCode &&
    companyGstin &&
    placeOfSupplyStateCode !== companyGstin.slice(0, 2),
  );

  const applicableGst = round2(taxableValue * gstRatePercent / 100);
  const normalSplit = splitTaxAmount(supplierGstCharged > 0 ? supplierGstCharged : applicableGst, interstate);
  const cessAmount = round2(taxableValue * product.cessRatePercent / 100);

  const rcmApplicable = determineRcmApplicable({
    product,
    supplier,
    taxRule,
    forceRcm,
    supplierGstCharged,
  });

  const rcmSplit = rcmApplicable
    ? splitTaxAmount(applicableGst, interstate)
    : { igst: 0, cgst: 0, sgst: 0 };

  const { classification, gstr3bTableMapping } = resolveReturnClassification({
    taxability: product.taxability,
    rcmApplicable,
    supplier,
    taxRule,
  });

  const itcEligible = determineItcEligible({
    supplier,
    taxability: product.taxability,
    rcmApplicable,
    taxRuleItcEligible: taxRule?.itcEligible ?? classification === GstReturnClassification.RCM_INWARD,
    gstAmount: supplierGstCharged > 0 ? supplierGstCharged : applicableGst,
    rcmGstAmount: rcmSplit.igst + rcmSplit.cgst + rcmSplit.sgst,
  });

  return {
    taxableValue,
    gstRatePercent,
    taxability: product.taxability,
    hsnCode: product.hsnCode,
    igstAmount: rcmApplicable ? 0 : normalSplit.igst,
    cgstAmount: rcmApplicable ? 0 : normalSplit.cgst,
    sgstAmount: rcmApplicable ? 0 : normalSplit.sgst,
    cessAmount,
    supplierGstCharged,
    rcmApplicable,
    rcmIgstAmount: rcmSplit.igst,
    rcmCgstAmount: rcmSplit.cgst,
    rcmSgstAmount: rcmSplit.sgst,
    itcEligible,
    returnClassification: classification,
    gstr3bTableMapping,
    taxRuleId: taxRule?.id ?? product.taxRuleId ?? null,
    taxRuleVersion: taxRule?.version ?? product.taxRuleVersion ?? null,
  };
}

export function computePurchaseTax(input: ComputePurchaseTaxInput): PurchaseHeaderTaxResult {
  const lineResults: PurchaseLineTaxResult[] = input.lines.map((line, i) =>
    computePurchaseLineTax(
      line,
      input.productClassifications[i],
      input.supplier,
      input.taxRules[i] ?? null,
      input.companyState,
      input.companyGstin,
      input.placeOfSupplyStateCode,
      input.forceRcm,
    ),
  );

  const subtotal = round2(lineResults.reduce((s, l) => s + l.taxableValue, 0));
  const supplierTax = round2(lineResults.reduce((s, l) => s + l.supplierGstCharged, 0));
  const rcmTax = round2(
    lineResults.reduce((s, l) => s + l.rcmIgstAmount + l.rcmCgstAmount + l.rcmSgstAmount, 0),
  );
  const normalTax = round2(
    lineResults.reduce((s, l) => s + l.igstAmount + l.cgstAmount + l.sgstAmount, 0),
  );
  const taxAmount = round2(supplierTax + rcmTax + normalTax);
  const grandTotal = round2(subtotal + taxAmount);

  const isReverseCharge = lineResults.some((l) => l.rcmApplicable);
  const returnClassification = aggregateClassification(lineResults);
  const gstr3bTableMapping = lineResults.find((l) => l.gstr3bTableMapping)?.gstr3bTableMapping ?? null;

  const itcIgst = round2(lineResults.filter((l) => l.itcEligible).reduce((s, l) => {
    const amt = l.rcmApplicable ? l.rcmIgstAmount : l.igstAmount;
    return s + amt;
  }, 0));
  const itcCgst = round2(lineResults.filter((l) => l.itcEligible).reduce((s, l) => {
    const amt = l.rcmApplicable ? l.rcmCgstAmount : l.cgstAmount;
    return s + amt;
  }, 0));
  const itcSgst = round2(lineResults.filter((l) => l.itcEligible).reduce((s, l) => {
    const amt = l.rcmApplicable ? l.rcmSgstAmount : l.sgstAmount;
    return s + amt;
  }, 0));

  const rcmTaxableValue = round2(
    lineResults.filter((l) => l.rcmApplicable).reduce((s, l) => s + l.taxableValue, 0),
  );
  const rcmIgst = round2(lineResults.reduce((s, l) => s + l.rcmIgstAmount, 0));
  const rcmCgst = round2(lineResults.reduce((s, l) => s + l.rcmCgstAmount, 0));
  const rcmSgst = round2(lineResults.reduce((s, l) => s + l.rcmSgstAmount, 0));

  const itcEligible = lineResults.some((l) => l.itcEligible);
  const gstr2bStatus = resolveGstr2bStatus({
    classification: returnClassification,
    supplierGstin: input.supplier.gstin,
  });

  const headerRule = lineResults.find((l) => l.taxRuleId);

  return {
    subtotal,
    taxAmount,
    grandTotal,
    isReverseCharge,
    returnClassification,
    gstr3bTableMapping,
    gstr2bStatus,
    itcEligible,
    itcIgstAmount: itcIgst,
    itcCgstAmount: itcCgst,
    itcSgstAmount: itcSgst,
    rcmTaxableValue,
    rcmIgstAmount: rcmIgst,
    rcmCgstAmount: rcmCgst,
    rcmSgstAmount: rcmSgst,
    taxRuleId: headerRule?.taxRuleId ?? null,
    taxRuleVersion: headerRule?.taxRuleVersion ?? null,
    lines: lineResults,
  };
}
