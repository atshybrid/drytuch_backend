import {
  GstReturnClassification,
  GstTaxability,
  Gstr2bStatus,
  RegistrationType,
  SupplierType,
} from '@gumasta/database';

export type SupplierGstContext = {
  supplierId?: string | null;
  supplierName?: string | null;
  supplierType: SupplierType | null;
  registrationType: RegistrationType;
  gstin: string | null;
  pan: string | null;
  stateCode: string | null;
  stateName: string | null;
};

export type ProductGstSnapshot = {
  classificationId?: string | null;
  hsnCode: string;
  gstRatePercent: number;
  taxability: GstTaxability;
  cessRatePercent: number;
  defaultRcmApplicable: boolean;
  taxRuleId?: string | null;
  taxRuleVersion?: number | null;
};

export type TaxRuleSnapshot = {
  id: string;
  code: string;
  version: number;
  rcmApplicable: boolean;
  itcEligible: boolean;
  returnClassification: GstReturnClassification;
  gstr3bTableMapping: string | null;
};

export type PurchaseLineTaxInput = {
  productName: string;
  quantity: number;
  rate: number;
  /** Supplier invoice GST charged (if any) — never assumed from supplier type */
  supplierGstCharged?: number;
  /** Force RCM override from user (must still pass rule validation) */
  forceRcm?: boolean;
};

export type PurchaseLineTaxResult = {
  taxableValue: number;
  gstRatePercent: number;
  taxability: GstTaxability;
  hsnCode: string;
  igstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  cessAmount: number;
  supplierGstCharged: number;
  rcmApplicable: boolean;
  rcmIgstAmount: number;
  rcmCgstAmount: number;
  rcmSgstAmount: number;
  itcEligible: boolean;
  returnClassification: GstReturnClassification;
  gstr3bTableMapping: string | null;
  taxRuleId: string | null;
  taxRuleVersion: number | null;
};

export type PurchaseHeaderTaxResult = {
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  isReverseCharge: boolean;
  returnClassification: GstReturnClassification;
  gstr3bTableMapping: string | null;
  gstr2bStatus: Gstr2bStatus;
  itcEligible: boolean;
  itcIgstAmount: number;
  itcCgstAmount: number;
  itcSgstAmount: number;
  rcmTaxableValue: number;
  rcmIgstAmount: number;
  rcmCgstAmount: number;
  rcmSgstAmount: number;
  taxRuleId: string | null;
  taxRuleVersion: number | null;
  lines: PurchaseLineTaxResult[];
};
