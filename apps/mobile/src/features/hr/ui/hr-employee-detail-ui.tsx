import React from 'react';
import { ActivityIndicator, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { MfgIcon, type MfgIconName } from '../../../components/mfg-icons';
import { MaterialIcon } from '../../../components/material-icon';
import { imageSourceUri } from '../../../lib/media-url';
import { formatInr } from '../../../lib/format';
import type { HrDocChecklistRow } from '../hr-employee-documents';
import type { DocType } from '../types';
import { B, tabular } from '../theme';

export type EmployeeDetailView = {
  id: string;
  fullName: string;
  employeeCode: string;
  mobile?: string;
  email?: string;
  department?: string;
  designation?: string;
  roleCode?: string;
  workPlacement?: string;
  company?: string;
  outlet?: string;
  shift?: string;
  joinedAt?: string;
  isActive: boolean;
  faceStatus?: 'ACTIVE' | 'PENDING' | null;
  photoUrl?: string;
  hasProfilePhoto?: boolean;
  pendingFaceEnrollmentId?: string | null;
  wageType?: string;
  monthlySalary?: number | null;
  dailyWage?: number | null;
  salaryBasic?: number | null;
  salaryHra?: number | null;
  salaryTa?: number | null;
  tdsRatePct?: number | null;
  payStructure?: PayStructureView;
  monthEarnings?: MonthEarningsView;
  attendanceMonth?: AttendanceMonthView;
  payLedger?: PayLedgerView;
  salaryAdvances?: SalaryAdvanceView[];
  pendingDeductions?: PendingDeductionView[];
};

export type PayStructureView = {
  basic: number | null;
  hra: number | null;
  ta: number | null;
  da: number | null;
  monthly: number | null;
  daily: number | null;
  inferred: boolean;
};

export type MonthEarningsView = {
  from: string;
  to: string;
  periodDays: number;
  netPay: number;
  grossEarned: number;
  tds: number;
  incentives: number;
  deductions: number;
  pfDeduction?: number;
  esiDeduction?: number;
  fineDeduction?: number;
  advanceRecovery?: number;
  advanceInterest?: number;
  advanceOutstanding?: number;
  otherDeduction?: number;
  paidDays: number;
  isEstimate: boolean;
};

export type PayLedgerView = {
  pfEnabled: boolean;
  esiEnabled: boolean;
  advanceOutstanding: number;
  pendingOtherDeductions: number;
};

export type SalaryAdvanceView = {
  id: string;
  amount: number;
  recovered: number;
  balance: number;
  reason?: string;
  date?: string;
  status?: string;
};

export type PendingDeductionView = {
  id: string;
  type: string;
  amount: number;
  balance: number;
  reason?: string;
};

export type AttendanceMonthView = {
  fullDays: number;
  halfDays: number;
  leaveDays: number;
  absentDays: number;
  paidDays: number;
};

const PLACEMENT_LABEL: Record<string, string> = {
  HQ_GROUP: 'Group HQ',
  UNIT_ADMIN: 'Child company admin',
  PLANT: 'Factory / plant',
  TRADE_BRANCH: 'Retail outlet',
  FIELD: 'Field staff',
  WAREHOUSE: 'Warehouse',
};

export function titleCasePersonName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w))
    .join(' ');
}

function formatMobile(m?: string): string {
  const d = (m ?? '').replace(/\D/g, '');
  if (d.length === 10) return `${d.slice(0, 5)} ${d.slice(5)}`;
  return m?.trim() || '—';
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return iso;
  const dt = new Date(`${d}T12:00:00+05:30`);
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function roleShort(code?: string): string {
  if (!code) return '';
  return code.replace(/^MFG_/, '').replace(/_/g, ' ');
}

export function mapApiEmployeeToDetail(raw: Record<string, unknown>): EmployeeDetailView {
  const shift = raw.shift as { name?: string } | null | undefined;
  const branch = raw.primaryRetailBranch as { name?: string } | null | undefined;
  const num = (k: string) => {
    const v = raw[k];
    return v != null && v !== '' ? Number(v) : null;
  };
  const fs = raw.faceEnrollmentStatus;
  const payStructureRaw = raw.payStructure as Record<string, unknown> | undefined;
  const monthRaw = raw.monthEarnings as Record<string, unknown> | undefined;
  const attRaw = raw.attendanceMonth as Record<string, unknown> | undefined;
  const ledgerRaw = raw.payLedger as Record<string, unknown> | undefined;
  const advancesRaw = (raw.advances as Array<Record<string, unknown>> | undefined) ?? [];
  const deductionsRaw = (raw.deductions as Array<Record<string, unknown>> | undefined) ?? [];
  const parsePayStructure = (): PayStructureView | undefined => {
    if (payStructureRaw) {
      return {
        basic: payStructureRaw.basic != null ? Number(payStructureRaw.basic) : null,
        hra: payStructureRaw.hra != null ? Number(payStructureRaw.hra) : null,
        ta: payStructureRaw.ta != null ? Number(payStructureRaw.ta) : null,
        da: payStructureRaw.da != null ? Number(payStructureRaw.da) : null,
        monthly: payStructureRaw.monthly != null ? Number(payStructureRaw.monthly) : null,
        daily: payStructureRaw.daily != null ? Number(payStructureRaw.daily) : null,
        inferred: Boolean(payStructureRaw.inferred),
      };
    }
    const monthly = num('monthlySalary');
    const basic = num('salaryBasic');
    const hra = num('salaryHra');
    const ta = num('salaryTa');
    if (monthly != null && monthly > 0 && basic == null && hra == null && ta == null) {
      const b = Math.round(monthly * 0.5);
      const h = Math.round(monthly * 0.25);
      const t = Math.round(monthly * 0.1);
      return {
        monthly,
        daily: num('dailyWage'),
        basic: b,
        hra: h,
        ta: t,
        da: Math.max(0, monthly - b - h - t),
        inferred: true,
      };
    }
    return undefined;
  };
  return {
    id: String(raw.id),
    fullName: titleCasePersonName(String(raw.fullName ?? 'Employee')),
    employeeCode: String(raw.employeeCode ?? '—'),
    mobile: raw.mobile ? String(raw.mobile) : undefined,
    email: raw.email ? String(raw.email) : undefined,
    department: String(raw.departmentName ?? raw.department ?? '').trim() || undefined,
    designation: String(raw.designationName ?? raw.designation ?? '').trim() || undefined,
    roleCode: raw.roleCode ? String(raw.roleCode) : undefined,
    workPlacement: raw.workPlacement ? String(raw.workPlacement) : undefined,
    company: raw.legalEntityName ? String(raw.legalEntityName) : undefined,
    outlet: branch?.name ? String(branch.name) : undefined,
    shift: shift?.name ? String(shift.name) : undefined,
    joinedAt: raw.joinedAt ? String(raw.joinedAt) : undefined,
    isActive: raw.isActive !== false,
    faceStatus: fs === 'ACTIVE' || fs === 'PENDING' ? fs : null,
    photoUrl: imageSourceUri(raw.profilePhotoUrl as string, raw.facePhotoUrl as string),
    hasProfilePhoto: Boolean(raw.profilePhotoUrl),
    pendingFaceEnrollmentId: raw.pendingFaceEnrollmentId ? String(raw.pendingFaceEnrollmentId) : null,
    wageType: raw.wageType ? String(raw.wageType) : undefined,
    monthlySalary: num('monthlySalary'),
    dailyWage: num('dailyWage'),
    salaryBasic: num('salaryBasic'),
    salaryHra: num('salaryHra'),
    salaryTa: num('salaryTa'),
    tdsRatePct: num('tdsRatePct'),
    payStructure: parsePayStructure(),
    monthEarnings: monthRaw
      ? {
          from: String(monthRaw.from ?? ''),
          to: String(monthRaw.to ?? ''),
          periodDays: Number(monthRaw.periodDays ?? 0),
          netPay: Number(monthRaw.netPay ?? 0),
          grossEarned: Number(monthRaw.grossEarned ?? 0),
          tds: Number(monthRaw.tds ?? 0),
          incentives: Number(monthRaw.incentives ?? 0),
          deductions: Number(monthRaw.deductions ?? 0),
          pfDeduction: Number(monthRaw.pfDeduction ?? 0),
          esiDeduction: Number(monthRaw.esiDeduction ?? 0),
          fineDeduction: Number(monthRaw.fineDeduction ?? 0),
          advanceRecovery: Number(monthRaw.advanceRecovery ?? 0),
          advanceInterest: Number(monthRaw.advanceInterest ?? 0),
          advanceOutstanding: Number(monthRaw.advanceOutstanding ?? 0),
          otherDeduction: Number(monthRaw.otherDeduction ?? 0),
          paidDays: Number(monthRaw.paidDays ?? 0),
          isEstimate: Boolean(monthRaw.isEstimate),
        }
      : undefined,
    attendanceMonth: attRaw
      ? {
          fullDays: Number(attRaw.fullDays ?? 0),
          halfDays: Number(attRaw.halfDays ?? 0),
          leaveDays: Number(attRaw.leaveDays ?? 0),
          absentDays: Number(attRaw.absentDays ?? 0),
          paidDays: Number(attRaw.paidDays ?? 0),
        }
      : undefined,
    payLedger: ledgerRaw
      ? {
          pfEnabled: Boolean(ledgerRaw.pfEnabled),
          esiEnabled: Boolean(ledgerRaw.esiEnabled),
          advanceOutstanding: Number(ledgerRaw.advanceOutstanding ?? 0),
          pendingOtherDeductions: Number(ledgerRaw.pendingOtherDeductions ?? 0),
        }
      : undefined,
    salaryAdvances: advancesRaw.map((a) => {
      const amount = Number(a.amount ?? 0);
      const recovered = Number(a.recoveredAmount ?? 0);
      return {
        id: String(a.id),
        amount,
        recovered,
        balance: Math.max(0, amount - recovered),
        reason: a.reason ? String(a.reason) : undefined,
        date: a.advanceDate ? String(a.advanceDate).slice(0, 10) : undefined,
        status: a.status ? String(a.status) : undefined,
      };
    }),
    pendingDeductions: deductionsRaw.map((d) => {
      const amount = Number(d.amount ?? 0);
      const recovered = Number(d.recoveredAmount ?? 0);
      return {
        id: String(d.id),
        type: String(d.deductionType ?? 'OTHER').replace(/_/g, ' '),
        amount,
        balance: Math.max(0, amount - recovered),
        reason: d.reason ? String(d.reason) : undefined,
      };
    }),
  };
}

export function HrEmployeeDetailNav({ onBack }: { onBack: () => void }) {
  return (
    <Pressable onPress={onBack} style={styles.backBtn} accessibilityLabel="Back">
      <Text style={styles.backArrow}>←</Text>
    </Pressable>
  );
}

export function HrEmployeeHero({
  emp,
  canEdit,
  onPhotoPress,
  onIdCard,
}: {
  emp: EmployeeDetailView;
  canEdit?: boolean;
  onPhotoPress?: () => void;
  onIdCard?: () => void;
}) {
  const initials = emp.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
  const subtitle = emp.designation || roleShort(emp.roleCode) || 'Employee';
  const placement = emp.workPlacement ? PLACEMENT_LABEL[emp.workPlacement] ?? emp.workPlacement : null;

  return (
    <View style={styles.hero}>
      <View style={styles.heroTop}>
        <Pressable
          onPress={canEdit && onPhotoPress ? onPhotoPress : undefined}
          disabled={!canEdit || !onPhotoPress}
          style={({ pressed }) => [styles.photoRing, pressed && canEdit && { opacity: 0.92 }]}
          accessibilityRole={canEdit ? 'button' : undefined}
          accessibilityLabel={canEdit ? 'Update profile photo for ID card' : undefined}
        >
          {emp.photoUrl ? (
            <Image source={{ uri: emp.photoUrl }} style={styles.photo} />
          ) : (
            <View style={styles.photoFallback}>
              <Text style={styles.photoInitials}>{initials || '?'}</Text>
            </View>
          )}
          {canEdit ? (
            <View style={styles.photoEditBadge}>
              <MaterialIcon name="camera" size={14} color={B.onGreen} />
            </View>
          ) : null}
          {emp.faceStatus === 'ACTIVE' ? (
            <View style={styles.faceVerified}>
              <MfgIcon name="check" size={14} color={B.onGreen} />
            </View>
          ) : emp.faceStatus === 'PENDING' ? (
            <View style={styles.facePending}>
              <Text style={styles.facePendingText}>!</Text>
            </View>
          ) : null}
        </Pressable>
        <View style={styles.heroText}>
          <Text style={styles.heroName} numberOfLines={2}>
            {emp.fullName}
          </Text>
          <View style={styles.codeRow}>
            <View style={styles.idBlock}>
              <Text style={styles.idEyebrow}>Employee ID</Text>
              <Text style={[styles.idCodeValue, tabular]} numberOfLines={1}>
                {emp.employeeCode}
              </Text>
            </View>
            {!emp.isActive ? (
              <View style={styles.inactivePill}>
                <Text style={styles.inactivePillText}>Inactive</Text>
              </View>
            ) : (
              <View style={styles.activePill}>
                <Text style={styles.activePillText}>Active</Text>
              </View>
            )}
          </View>
          <Text style={styles.heroRole} numberOfLines={2}>
            {subtitle}
          </Text>
          {canEdit && !emp.hasProfilePhoto ? (
            <Text style={styles.photoHint}>Add profile photo for ID card</Text>
          ) : null}
        </View>
      </View>
      <View style={styles.heroMeta}>
        {emp.outlet ? <MetaChip icon="map" text={emp.outlet} /> : null}
        {emp.company ? <MetaChip icon="bank" text={emp.company} /> : null}
        {placement ? <MetaChip icon="business" text={placement} /> : null}
        {emp.faceStatus === 'PENDING' ? (
          <View style={styles.warnChip}>
            <Text style={styles.warnChipText}>Face pending</Text>
          </View>
        ) : null}
      </View>
      {onIdCard && emp.isActive !== false ? (
        <Pressable
          onPress={onIdCard}
          style={({ pressed }) => [styles.heroIdCardBtn, pressed && { opacity: 0.92 }]}
          accessibilityRole="button"
          accessibilityLabel="Generate or preview ID card"
        >
          <MfgIcon name="card" size={20} color={B.greenDark} />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroIdCardTitle}>ID card</Text>
            <Text style={styles.heroIdCardSub}>Preview · PDF · verify QR</Text>
          </View>
          <MfgIcon name="chevron-right" size={20} color={B.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function MetaChip({ icon, text }: { icon: MfgIconName; text: string }) {
  return (
    <View style={styles.metaChip}>
      <MfgIcon name={icon} size={14} color={B.green} />
      <Text style={styles.metaChipText} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

export function HrDetailSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionCard}>{children}</View>
    </View>
  );
}

export function HrDetailRow({
  icon,
  label,
  value,
  last,
}: {
  icon: MfgIconName;
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <View style={[styles.detailRow, !last && styles.detailRowBorder]}>
      <View style={styles.detailIcon}>
        <MfgIcon name={icon} size={16} color={B.green} />
      </View>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={[styles.detailValue, tabular]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

export function HrEmployeeOverviewTab({ emp }: { emp: EmployeeDetailView }) {
  return (
    <>
      <HrDetailSection title="Contact">
        <HrDetailRow icon="person" label="Mobile" value={formatMobile(emp.mobile)} />
        <HrDetailRow icon="document" label="Email" value={emp.email?.trim() || '—'} last />
      </HrDetailSection>
      <HrDetailSection title="Work">
        <HrDetailRow icon="document" label="Department" value={emp.department || '—'} />
        <HrDetailRow icon="people" label="Designation" value={emp.designation || '—'} />
        <HrDetailRow icon="shield" label="App role" value={roleShort(emp.roleCode) || '—'} />
        <HrDetailRow icon="clock" label="Shift" value={emp.shift || '—'} />
        <HrDetailRow icon="map" label="Outlet" value={emp.outlet || 'HQ / field'} />
        <HrDetailRow icon="bank" label="Company" value={emp.company || '—'} last />
      </HrDetailSection>
      <HrDetailSection title="Tenure">
        <HrDetailRow icon="calendar" label="Joined" value={formatDate(emp.joinedAt)} last />
      </HrDetailSection>
    </>
  );
}

function faceEnrollButtonLabel(faceStatus?: 'ACTIVE' | 'PENDING' | null): string {
  return faceStatus === 'ACTIVE' ? 'Retake face' : 'Face enroll';
}

function faceStatusCaption(faceStatus?: 'ACTIVE' | 'PENDING' | null): string {
  if (faceStatus === 'ACTIVE') return 'Active — staff can use face check-in where enabled.';
  if (faceStatus === 'PENDING') return 'Pending HR approval before branch face punch works.';
  return 'Not enrolled — capture face for attendance.';
}

export function HrEmployeeFaceSection({
  emp,
  canManageFace,
  canReviewFace,
  onFaceEnroll,
  onApproveFace,
  onRejectFace,
}: {
  emp: EmployeeDetailView;
  canManageFace: boolean;
  canReviewFace: boolean;
  onFaceEnroll?: () => void;
  onApproveFace?: () => void;
  onRejectFace?: () => void;
}) {
  const showReview =
    Boolean(emp.pendingFaceEnrollmentId) && canReviewFace && onApproveFace && onRejectFace;
  const showEnroll = canManageFace && emp.isActive && onFaceEnroll;

  if (!showReview && !showEnroll) return null;

  return (
    <HrDetailSection title="Face attendance">
      <Text style={styles.sectionHint}>{faceStatusCaption(emp.faceStatus)}</Text>
      {showReview ? (
        <View style={styles.faceReviewCard}>
          <Text style={styles.faceReviewTitle}>HR approval required</Text>
          <Text style={styles.faceReviewBody}>Approve before staff can use face check-in at branch.</Text>
          <View style={styles.faceReviewActions}>
            <Pressable onPress={onRejectFace} style={styles.faceRejectBtn}>
              <Text style={styles.faceRejectText}>Reject</Text>
            </Pressable>
            <Pressable onPress={onApproveFace} style={styles.faceApproveBtn}>
              <Text style={styles.faceApproveText}>Approve face</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {showEnroll ? (
        <Pressable
          onPress={onFaceEnroll}
          style={[
            styles.secondaryBtn,
            emp.faceStatus !== 'ACTIVE' && styles.faceEnrollHighlight,
            showReview ? { marginTop: 12 } : null,
          ]}
        >
          <MaterialIcon name="face-recognition" size={20} color={emp.faceStatus === 'ACTIVE' ? B.greenDark : B.amber} />
          <Text style={styles.secondaryBtnText}>{faceEnrollButtonLabel(emp.faceStatus)}</Text>
        </Pressable>
      ) : null}
    </HrDetailSection>
  );
}

function monthPeriodLabel(from: string): string {
  if (!from || from.length < 7) return 'This month';
  const dt = new Date(`${from.slice(0, 10)}T12:00:00+05:30`);
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function AttStat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.attStat}>
      <Text style={[styles.attStatValue, tabular]}>{value}</Text>
      <Text style={styles.attStatLabel}>{label}</Text>
    </View>
  );
}

function PayDeductionRow({ label, amount }: { label: string; amount: number }) {
  if (amount <= 0) return null;
  return (
    <View style={styles.dedRow}>
      <Text style={styles.dedLabel}>{label}</Text>
      <Text style={[styles.dedValue, tabular]}>−{formatInr(amount)}</Text>
    </View>
  );
}

export function HrEmployeePayTab({
  emp,
  canEdit,
  onEdit,
  onRecordAdvance,
  onOfferLetter,
  onAppointmentLetter,
  canLetters,
}: {
  emp: EmployeeDetailView;
  canEdit: boolean;
  onEdit: () => void;
  onRecordAdvance?: () => void;
  onOfferLetter?: () => void;
  onAppointmentLetter?: () => void;
  canLetters?: boolean;
}) {
  const ps = emp.payStructure;
  const me = emp.monthEarnings;
  const att = emp.attendanceMonth;
  const isMonthly = emp.wageType !== 'DAILY' && ((ps?.monthly ?? emp.monthlySalary) != null || emp.wageType === 'MONTHLY');
  const ctcMonthly = ps?.monthly ?? emp.monthlySalary ?? null;
  const headline = isMonthly
    ? ctcMonthly != null
      ? formatInr(ctcMonthly)
      : '—'
    : (ps?.daily ?? emp.dailyWage) != null
      ? `${formatInr(ps?.daily ?? emp.dailyWage ?? 0)}/day`
      : '—';

  const basic = ps?.basic ?? emp.salaryBasic;
  const hra = ps?.hra ?? emp.salaryHra;
  const ta = ps?.ta ?? emp.salaryTa;
  const da = ps?.da ?? null;
  const ledger = emp.payLedger;
  const openAdvances = (emp.salaryAdvances ?? []).filter((a) => a.balance > 0);
  const pendingDeds = (emp.pendingDeductions ?? []).filter((d) => d.balance > 0);

  const monthDeductionRows = me
    ? [
        { label: 'TDS', amount: me.tds },
        { label: 'PF (employee)', amount: me.pfDeduction ?? 0 },
        { label: 'ESI (employee)', amount: me.esiDeduction ?? 0 },
        { label: 'Salary advance recovery', amount: me.advanceRecovery ?? 0 },
        { label: 'Advance interest', amount: me.advanceInterest ?? 0 },
        { label: 'Fines / penalties', amount: me.fineDeduction ?? 0 },
        { label: 'Other deductions', amount: me.otherDeduction ?? 0 },
      ].filter((r) => r.amount > 0)
    : [];

  return (
    <>
      {me ? (
        <View style={styles.earnHero}>
          <Text style={styles.earnHeroEyebrow}>
            {monthPeriodLabel(me.from)}
            {me.isEstimate ? ' · estimated' : ' · payroll calc'}
          </Text>
          <Text style={styles.earnHeroLabel}>Earned so far (net)</Text>
          <Text style={[styles.earnHeroAmount, tabular]}>{formatInr(me.netPay)}</Text>
          <View style={styles.earnRow}>
            <Text style={styles.earnMeta}>
              Gross {formatInr(me.grossEarned)}
              {me.incentives > 0 ? ` · +${formatInr(me.incentives)} inc.` : ''}
            </Text>
          </View>
          {(me.tds > 0 || me.deductions > 0) && monthDeductionRows.length === 0 ? (
            <Text style={styles.earnMeta}>
              {me.tds > 0 ? `TDS ${formatInr(me.tds)}` : ''}
              {me.deductions > 0 ? ` · Deductions ${formatInr(me.deductions)}` : ''}
            </Text>
          ) : null}
          <Text style={styles.earnMeta}>
            {me.paidDays} paid day{me.paidDays === 1 ? '' : 's'} of {me.periodDays} in period
          </Text>
        </View>
      ) : null}

      {me && monthDeductionRows.length > 0 ? (
        <HrDetailSection title="This month — deductions (MTD)">
          <View style={styles.dedCard}>
            {monthDeductionRows.map((r) => (
              <PayDeductionRow key={r.label} label={r.label} amount={r.amount} />
            ))}
            {me.deductions > 0 ? (
              <View style={[styles.dedRow, styles.dedTotalRow]}>
                <Text style={styles.dedTotalLabel}>Total deductions</Text>
                <Text style={[styles.dedTotalValue, tabular]}>{formatInr(me.deductions)}</Text>
              </View>
            ) : null}
          </View>
        </HrDetailSection>
      ) : null}

      {att ? (
        <HrDetailSection title="Attendance this month">
          <View style={styles.attGrid}>
            <AttStat label="Present" value={att.fullDays} />
            <AttStat label="Half day" value={att.halfDays} />
            <AttStat label="Leave" value={att.leaveDays} />
            <AttStat label="Absent" value={att.absentDays} />
          </View>
          <View style={styles.paidDaysBanner}>
            <Text style={styles.paidDaysLabel}>Paid days (for salary)</Text>
            <Text style={[styles.paidDaysValue, tabular]}>{att.paidDays}</Text>
          </View>
          {att.paidDays === 0 ? (
            <Text style={styles.attEmptyHint}>
              No paid days this month yet — earned amount stays ₹0 until check-in/out or HR marks attendance.
            </Text>
          ) : null}
        </HrDetailSection>
      ) : null}

      <View style={styles.payHero}>
        <Text style={styles.payHeroLabel}>{isMonthly ? 'Monthly CTC (gross)' : 'Daily wage rate'}</Text>
        <Text style={[styles.payHeroAmount, tabular]}>{headline}</Text>
        {emp.tdsRatePct != null && emp.tdsRatePct > 0 ? (
          <Text style={styles.payHeroSub}>TDS {emp.tdsRatePct}% on payroll</Text>
        ) : null}
        {ledger?.pfEnabled || ledger?.esiEnabled ? (
          <Text style={styles.payHeroSub}>
            {[ledger.pfEnabled ? 'PF on' : null, ledger.esiEnabled ? 'ESI on' : null].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>

      {(ledger?.advanceOutstanding ?? 0) > 0 || openAdvances.length > 0 ? (
        <HrDetailSection title="Salary advance">
          {(ledger?.advanceOutstanding ?? 0) > 0 ? (
            <View style={styles.advanceBanner}>
              <Text style={styles.advanceBannerLabel}>Outstanding balance</Text>
              <Text style={[styles.advanceBannerAmount, tabular]}>
                {formatInr(ledger?.advanceOutstanding ?? 0)}
              </Text>
              <Text style={styles.advanceBannerHint}>Recovered automatically in payroll (cap per month).</Text>
            </View>
          ) : null}
          {openAdvances.slice(0, 5).map((a, i) => (
            <View key={a.id} style={[styles.advanceRow, i < openAdvances.length - 1 && styles.detailRowBorder]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.advanceRowTitle}>
                  {formatInr(a.amount)} advance{a.date ? ` · ${formatDate(a.date)}` : ''}
                </Text>
                {a.reason ? (
                  <Text style={styles.advanceRowSub} numberOfLines={2}>
                    {a.reason}
                  </Text>
                ) : null}
                <Text style={[styles.advanceRowSub, tabular]}>
                  Recovered {formatInr(a.recovered)} · Balance {formatInr(a.balance)}
                </Text>
              </View>
            </View>
          ))}
          {canEdit && onRecordAdvance ? (
            <Pressable onPress={onRecordAdvance} style={styles.secondaryBtn}>
              <MfgIcon name="add" size={20} color={B.greenDark} />
              <Text style={styles.secondaryBtnText}>Record new advance</Text>
            </Pressable>
          ) : null}
        </HrDetailSection>
      ) : canEdit && onRecordAdvance ? (
        <HrDetailSection title="Salary advance">
          <Text style={styles.sectionHint}>No open advance. Record when staff takes salary advance.</Text>
          <Pressable onPress={onRecordAdvance} style={styles.secondaryBtn}>
            <MfgIcon name="add" size={20} color={B.greenDark} />
            <Text style={styles.secondaryBtnText}>Record advance</Text>
          </Pressable>
        </HrDetailSection>
      ) : null}

      {pendingDeds.length > 0 ? (
        <HrDetailSection title="Pending deductions">
          {pendingDeds.slice(0, 6).map((d, i) => (
            <View key={d.id} style={[styles.advanceRow, i < pendingDeds.length - 1 && styles.detailRowBorder]}>
              <Text style={styles.advanceRowTitle}>{d.type}</Text>
              {d.reason ? <Text style={styles.advanceRowSub}>{d.reason}</Text> : null}
              <Text style={[styles.advanceRowSub, tabular]}>Balance {formatInr(d.balance)}</Text>
            </View>
          ))}
        </HrDetailSection>
      ) : null}

      {isMonthly ? (
        <HrDetailSection title="Salary break-up (monthly)">
          {ps?.inferred ? (
            <Text style={styles.inferredHint}>Typical split (50/25/10) — edit compensation to lock exact amounts.</Text>
          ) : null}
          <HrDetailRow icon="cash" label="Basic" value={basic != null ? formatInr(basic) : '—'} />
          <HrDetailRow icon="cash" label="HRA" value={hra != null ? formatInr(hra) : '—'} />
          <HrDetailRow icon="cash" label="TA" value={ta != null ? formatInr(ta) : '—'} />
          <HrDetailRow icon="cash" label="DA" value={da != null ? formatInr(da) : '—'} last />
        </HrDetailSection>
      ) : null}

      {canEdit ? (
        <Pressable onPress={onEdit} style={styles.primaryBtn}>
          <MfgIcon name="document" size={20} color={B.onGreen} />
          <Text style={styles.primaryBtnText}>Edit compensation</Text>
        </Pressable>
      ) : null}

      {canLetters && (onOfferLetter || onAppointmentLetter) ? (
        <HrDetailSection title="HR letters">
          <Text style={styles.sectionHint}>Offer before joining · appointment after acceptance. Preview matches PDF.</Text>
          <View style={styles.actionGrid}>
            {onOfferLetter ? (
              <ActionTile icon="document" label="Offer letter" onPress={onOfferLetter} />
            ) : null}
            {onAppointmentLetter ? (
              <ActionTile icon="document" label="Appointment letter" onPress={onAppointmentLetter} />
            ) : null}
          </View>
        </HrDetailSection>
      ) : null}
    </>
  );
}

export function HrEmployeeLeaveTab({
  balances,
}: {
  balances: Array<{ id: string; name: string; remaining: number; allotted: number }>;
}) {
  if (!balances.length) {
    return (
      <View style={styles.emptyCard}>
        <MfgIcon name="calendar" size={28} color={B.muted} />
        <Text style={styles.emptyTitle}>No leave balances</Text>
        <Text style={styles.emptyBody}>Run leave policy init from web HR settings if this is a new hire.</Text>
      </View>
    );
  }
  return (
    <View style={styles.leaveGrid}>
      {balances.map((b) => {
        const pct = b.allotted > 0 ? Math.min(100, Math.round((b.remaining / b.allotted) * 100)) : 0;
        return (
          <View key={b.id} style={styles.leaveCard}>
            <Text style={styles.leaveName} numberOfLines={1}>
              {b.name}
            </Text>
            <Text style={[styles.leaveRemain, tabular]}>
              {Math.round(b.remaining)}
              <Text style={styles.leaveUnit}> days left</Text>
            </Text>
            <View style={styles.leaveTrack}>
              <View style={[styles.leaveFill, { width: `${pct}%` }]} />
            </View>
            <Text style={[styles.leaveSub, tabular]}>
              {Math.round(b.allotted)} allotted · {Math.round(b.allotted - b.remaining)} used
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function HrEmployeeDocsTab({
  checklist,
  canEdit,
  uploadingKey,
  onUploadDoc,
  onRemoveDoc,
  onPreviewDoc,
  onIdCard,
}: {
  checklist: HrDocChecklistRow[];
  canEdit: boolean;
  uploadingKey: string | null;
  onUploadDoc: (key: DocType) => void;
  onRemoveDoc: (id: string) => void;
  onPreviewDoc: (row: HrDocChecklistRow) => void;
  onIdCard?: () => void;
}) {
  const done = checklist.filter((c) => c.status === 'on_file').length;
  const total = checklist.length;

  return (
    <>
      <View style={styles.docsProgress}>
        <Text style={styles.docsProgressLabel}>KYC & ID card</Text>
        <Text style={[styles.docsProgressValue, tabular]}>
          {done}/{total} on file
        </Text>
      </View>

      {onIdCard ? (
      <Pressable onPress={onIdCard} style={styles.idCardBtn}>
        <MfgIcon name="card" size={22} color={B.greenDark} />
        <View style={{ flex: 1 }}>
          <Text style={styles.idCardBtnTitle}>Generate / download ID card</Text>
          <Text style={styles.idCardBtnSub}>Fresh CR80 PDF or verify QR from latest profile</Text>
        </View>
        <MfgIcon name="chevron-right" size={20} color={B.muted} />
      </Pressable>
      ) : null}

      <View style={styles.sectionCard}>
        {checklist.map((row, i) => {
          const busy = uploadingKey === row.key;
          const isPending = row.status === 'missing';
          const onFile = row.status === 'on_file' || row.status === 'expired';
          const statusLabel =
            row.status === 'on_file' ? 'On file' : row.status === 'expired' ? 'Expired' : 'Missing';
          const statusColor =
            row.status === 'on_file' ? B.green : row.status === 'expired' ? B.amber : B.muted;
          return (
            <View key={row.key} style={[styles.docCheckRow, i < checklist.length - 1 && styles.detailRowBorder]}>
              <Pressable
                style={{ flex: 1, minWidth: 0 }}
                onPress={onFile ? () => onPreviewDoc(row) : undefined}
                disabled={!onFile}
              >
                <Text style={styles.docTitle}>{row.label}</Text>
                {row.hint && isPending ? (
                  <Text style={styles.docHint} numberOfLines={2}>
                    {row.hint}
                  </Text>
                ) : null}
                <View style={styles.docStatusRow}>
                  <View style={[styles.docStatusDot, { backgroundColor: statusColor }]} />
                  <Text style={[styles.docType, { color: statusColor, fontWeight: '700' }]}>{statusLabel}</Text>
                  {onFile ? <Text style={styles.docPreviewHint}> · Tap to view</Text> : null}
                </View>
              </Pressable>
              {canEdit ? (
                <View style={styles.docActions}>
                  {busy ? <ActivityIndicator size="small" color={B.green} /> : null}
                  <Pressable
                    onPress={() => onUploadDoc(row.key)}
                    disabled={busy}
                    style={[styles.docUploadBtn, isPending && styles.docUploadBtnPrimary]}
                  >
                    <Text style={[styles.docUploadBtnText, isPending && styles.docUploadBtnTextOn]}>
                      {isPending ? 'Upload' : 'Re-upload'}
                    </Text>
                  </Pressable>
                  {row.canRemove && row.latestId && onFile ? (
                    <Pressable onPress={() => onRemoveDoc(row.latestId!)} disabled={busy}>
                      <Text style={styles.docRemove}>Remove</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </>
  );
}

export function HrEmployeeActions({
  canEdit,
  onEdit,
  onInvite,
  onIdCard,
  onExit,
  onDeactivate,
}: {
  canEdit: boolean;
  onEdit: () => void;
  onInvite: () => void;
  onIdCard?: () => void;
  onExit: () => void;
  onDeactivate: () => void;
}) {
  if (!canEdit) return null;
  return (
    <HrDetailSection title="Actions">
      <View style={styles.actionGrid}>
        <ActionTile icon="document" label="Edit profile" onPress={onEdit} />
        {onIdCard ? <ActionTile icon="card" label="ID card PDF" onPress={onIdCard} /> : null}
        <ActionTile icon="person" label="App invite" onPress={onInvite} />
        <ActionTile icon="logout" label="Resignation / exit" onPress={onExit} />
      </View>
      <Pressable onPress={onDeactivate} style={styles.destructiveBtn}>
        <MfgIcon name="alert" size={18} color={B.amber} />
        <Text style={styles.destructiveText}>Deactivate employee</Text>
      </Pressable>
    </HrDetailSection>
  );
}

function ActionTile({
  icon,
  label,
  onPress,
}: {
  icon: MfgIconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.actionTile, pressed && { opacity: 0.92 }]}>
      <View style={styles.actionIconWrap}>
        <MfgIcon name={icon} size={20} color={B.greenDark} />
      </View>
      <Text style={styles.actionLabel} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: B.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: B.line,
    marginBottom: 12,
  },
  backArrow: { fontSize: 22, fontWeight: '600', color: B.ink, marginTop: -2 },
  hero: {
    backgroundColor: B.greenDark,
    borderRadius: 22,
    padding: 16,
    marginBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: B.greenDark,
        shadowOpacity: 0.25,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      },
      android: { elevation: 4 },
    }),
  },
  heroTop: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  photoRing: { position: 'relative' },
  photo: {
    width: 72,
    height: 72,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  photoFallback: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  photoInitials: { fontSize: 22, fontWeight: '800', color: B.greenDark },
  faceVerified: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: B.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: B.greenDark,
  },
  photoEditBadge: {
    position: 'absolute',
    bottom: -2,
    left: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: B.copper,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: B.surface,
  },
  facePending: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: B.amber,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: B.greenDark,
  },
  facePendingText: { fontSize: 14, fontWeight: '900', color: B.onGreen },
  photoHint: { marginTop: 6, fontSize: 12, fontWeight: '700', color: B.amberSoft },
  heroText: { flex: 1, minWidth: 0 },
  heroName: { fontSize: 20, fontWeight: '800', color: B.onGreen, lineHeight: 26 },
  codeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, alignItems: 'flex-end' },
  idBlock: {
    flex: 1,
    minWidth: 120,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  idEyebrow: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.72)',
  },
  idCodeValue: {
    marginTop: 2,
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.06,
    color: '#fff',
  },
  codePill: {
    fontSize: 11,
    fontWeight: '800',
    color: B.greenDark,
    backgroundColor: B.greenSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  activePill: { backgroundColor: 'rgba(127,224,166,0.25)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  activePillText: { fontSize: 10, fontWeight: '800', color: B.live },
  inactivePill: { backgroundColor: 'rgba(0,0,0,0.2)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  inactivePillText: { fontSize: 10, fontWeight: '800', color: B.onGreen, opacity: 0.85 },
  heroRole: { marginTop: 8, fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.88)' },
  heroMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  metaChipText: { fontSize: 11, fontWeight: '700', color: B.onGreen, flexShrink: 1 },
  warnChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: B.amberSoft },
  warnChipText: { fontSize: 11, fontWeight: '800', color: B.amber },
  section: { marginBottom: 14 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: B.muted,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 8,
    marginLeft: 4,
  },
  sectionCard: {
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    overflow: 'hidden',
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14 },
  detailRowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: B.line },
  detailIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailLabel: { width: 88, fontSize: 13, fontWeight: '600', color: B.muted },
  detailValue: { flex: 1, fontSize: 14, fontWeight: '700', color: B.ink, textAlign: 'right' },
  payHero: {
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    padding: 18,
    marginBottom: 14,
    alignItems: 'center',
  },
  payHeroLabel: { fontSize: 12, fontWeight: '700', color: B.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  payHeroAmount: { marginTop: 6, fontSize: 32, fontWeight: '800', color: B.greenDark },
  payHeroSub: { marginTop: 6, fontSize: 12, color: B.muted },
  sectionHint: {
    fontSize: 13,
    color: B.muted,
    lineHeight: 18,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  dedCard: { paddingHorizontal: 14, paddingVertical: 4 },
  dedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: B.line,
  },
  dedLabel: { fontSize: 14, fontWeight: '600', color: B.ink, flex: 1, paddingRight: 8 },
  dedValue: { fontSize: 14, fontWeight: '800', color: B.amber },
  dedTotalRow: { borderBottomWidth: 0, marginTop: 4 },
  dedTotalLabel: { fontSize: 13, fontWeight: '800', color: B.muted, textTransform: 'uppercase' },
  dedTotalValue: { fontSize: 16, fontWeight: '800', color: B.ink },
  advanceBanner: {
    margin: 14,
    marginBottom: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: B.amberSoft,
    borderWidth: 1,
    borderColor: B.amber,
  },
  advanceBannerLabel: { fontSize: 12, fontWeight: '700', color: B.muted },
  advanceBannerAmount: { marginTop: 4, fontSize: 24, fontWeight: '800', color: B.ink },
  advanceBannerHint: { marginTop: 6, fontSize: 12, color: B.muted, lineHeight: 16 },
  advanceRow: { paddingVertical: 12, paddingHorizontal: 14 },
  advanceRowTitle: { fontSize: 14, fontWeight: '800', color: B.ink },
  advanceRowSub: { marginTop: 4, fontSize: 12, fontWeight: '600', color: B.muted },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    margin: 14,
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: B.green,
    backgroundColor: B.greenSoft,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: '800', color: B.greenDark },
  faceEnrollHighlight: {
    borderColor: B.amber,
    backgroundColor: B.amberSoft,
  },
  earnHero: {
    backgroundColor: B.greenDark,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  earnHeroEyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.75)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  earnHeroLabel: { marginTop: 6, fontSize: 13, fontWeight: '600', color: 'rgba(255,255,255,0.9)' },
  earnHeroAmount: { marginTop: 4, fontSize: 34, fontWeight: '800', color: B.onGreen },
  earnRow: { marginTop: 8 },
  earnMeta: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: 4 },
  attGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 10,
    gap: 8,
  },
  attStat: {
    width: '47%',
    backgroundColor: B.bg,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  attStatValue: { fontSize: 22, fontWeight: '800', color: B.greenDark },
  attStatLabel: { marginTop: 4, fontSize: 11, fontWeight: '700', color: B.muted },
  paidDaysBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: B.line,
    backgroundColor: B.greenSoft,
  },
  paidDaysLabel: { fontSize: 13, fontWeight: '700', color: B.greenDark },
  paidDaysValue: { fontSize: 20, fontWeight: '800', color: B.greenDark },
  attEmptyHint: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 18,
    color: B.muted,
    fontWeight: '500',
  },
  inferredHint: {
    fontSize: 11,
    color: B.muted,
    fontWeight: '600',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 4,
  },
  leaveGrid: { gap: 10 },
  leaveCard: {
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
  },
  leaveName: { fontSize: 14, fontWeight: '800', color: B.ink },
  leaveRemain: { marginTop: 6, fontSize: 26, fontWeight: '800', color: B.greenDark },
  leaveUnit: { fontSize: 14, fontWeight: '600', color: B.muted },
  leaveTrack: { height: 6, borderRadius: 3, backgroundColor: B.track, marginTop: 10, overflow: 'hidden' },
  leaveFill: { height: '100%', backgroundColor: B.green, borderRadius: 3 },
  leaveSub: { marginTop: 8, fontSize: 11, fontWeight: '600', color: B.muted },
  emptyCard: {
    backgroundColor: B.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.line,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: B.ink },
  emptyBody: { fontSize: 13, color: B.muted, textAlign: 'center', lineHeight: 18 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: B.green,
    borderRadius: 16,
    minHeight: 50,
    marginBottom: 14,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '800', color: B.onGreen },
  faceReviewCard: {
    backgroundColor: B.amberSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.amber,
    padding: 14,
    marginBottom: 14,
  },
  faceReviewTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  faceReviewBody: { marginTop: 6, fontSize: 13, lineHeight: 18, color: B.muted },
  faceReviewActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  faceRejectBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: B.amber,
    alignItems: 'center',
  },
  faceRejectText: { fontSize: 14, fontWeight: '800', color: B.amber },
  faceApproveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: B.green,
    alignItems: 'center',
  },
  faceApproveText: { fontSize: 14, fontWeight: '800', color: B.onGreen },
  docsProgress: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  docsProgressLabel: { fontSize: 13, fontWeight: '700', color: B.muted },
  docsProgressValue: { fontSize: 15, fontWeight: '800', color: B.greenDark },
  heroIdCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: B.line,
    backgroundColor: B.surface,
  },
  heroIdCardTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  heroIdCardSub: { fontSize: 12, color: B.muted, marginTop: 2 },
  idCardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: B.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.line,
    padding: 14,
    marginBottom: 14,
  },
  idCardBtnTitle: { fontSize: 15, fontWeight: '800', color: B.ink },
  idCardBtnSub: { fontSize: 12, color: B.muted, marginTop: 2 },
  docCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  docHint: { fontSize: 11, color: B.muted, marginTop: 4, lineHeight: 15 },
  docStatusRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, flexWrap: 'wrap' },
  docStatusDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  docPreviewHint: { fontSize: 11, color: B.green, fontWeight: '600' },
  docActions: { alignItems: 'flex-end', gap: 6, maxWidth: 110 },
  docUploadBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: B.greenSoft,
  },
  docUploadBtnPrimary: { backgroundColor: B.green },
  docUploadBtnText: { fontSize: 12, fontWeight: '800', color: B.greenDark },
  docUploadBtnTextOn: { color: B.onGreen },
  docRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  docIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docTitle: { fontSize: 14, fontWeight: '800', color: B.ink },
  docType: { fontSize: 11, fontWeight: '600', color: B.muted, marginTop: 2 },
  docRemove: { fontSize: 12, fontWeight: '800', color: B.amber },
  actionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, paddingBottom: 4 },
  actionTile: {
    width: '47%',
    backgroundColor: B.bg,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: B.line,
    minHeight: 88,
  },
  actionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: B.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  actionLabel: { fontSize: 13, fontWeight: '800', color: B.ink },
  destructiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    margin: 12,
    marginTop: 4,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: B.amberSoft,
  },
  destructiveText: { fontSize: 14, fontWeight: '800', color: B.amber },
});
