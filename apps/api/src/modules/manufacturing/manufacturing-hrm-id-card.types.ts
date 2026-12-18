export type EmployeeIdCardInput = {
  companyName: string;
  companyTagline?: string;
  branchName: string;
  branchCode?: string;
  fullName: string;
  employeeCode: string;
  /** Printed on card as idNumber (org + branch + seq). */
  idCardDisplayNumber?: string;
  employeeId?: string;
  designation?: string;
  department?: string;
  mobile?: string;
  email?: string;
  dateOfBirth?: string;
  photoUrl?: string;
  logoUrl?: string;
  signatureUrl?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyAddress?: string;
  /** Employee home / postal address (offer & appointment “To” block). */
  employeeAddress?: string;
  emergencyContact?: string;
  emergencyMobile?: string;
  issuedAt: string;
  validUntil?: string;
  placementLabel?: string;
  signatoryName?: string;
  orientation?: 'vertical' | 'horizontal';
  qrVerifyUrl?: string;
  qrFrontDataUrl?: string;
  qrBackDataUrl?: string;
  primaryColor?: string;
  accentColor?: string;
  termsText?: string;
  extraFieldLines?: string[];
};
