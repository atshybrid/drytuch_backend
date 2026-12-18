import React from 'react';
import { Text, View } from 'react-native';
import { useAuth } from '../../lib/auth-context';
import { useBranch } from '../../lib/branch-context';
import { getUserPermissions, mfgIsFieldDeskUser, mfgIsBranchAuditorUser } from '../../lib/branch-permissions';
import { isHrAdminDeskUser } from '../../features/hr/permissions';
import { PrimaryButton, Screen } from '../../components/ui';
import { TRADE_DESK } from '../../theme/mfg-tokens';
import { spacing } from '../../theme/design-tokens';

/** Shown when login is valid but no retail outlet is linked to this user. */
export function BranchBranchGateScreen() {
  const { user, logout } = useAuth();
  const { refreshBranches, loading } = useBranch();
  const permissions = getUserPermissions(user);
  const looksFieldOrAuditor =
    mfgIsFieldDeskUser(user, permissions) || mfgIsBranchAuditorUser(user, permissions);
  const looksHrDesk = isHrAdminDeskUser(user);

  return (
    <Screen scroll>
      <View style={{ padding: spacing.xl, paddingTop: spacing.xxl }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: TRADE_DESK.text, marginBottom: spacing.sm }}>
          {looksHrDesk ? 'HR login not ready' : 'No branch assigned'}
        </Text>
        <Text style={{ color: TRADE_DESK.muted, lineHeight: 22, marginBottom: spacing.lg }}>
          {looksHrDesk
            ? `${user?.fullName ?? 'Your login'} should use the HR mobile desk (Payroll / Inbox tabs), not a shop outlet.`
            : `${user?.fullName ?? 'Your login'} is not linked to an active outlet on ${user?.tenant?.businessName ?? 'this company'}.`}
        </Text>
        {looksHrDesk ? (
          <Text style={{ color: TRADE_DESK.muted, lineHeight: 22, marginBottom: spacing.xl }}>
            On web (Manufacturing → Employees):{'\n'}
            • Role with manufacture.hrm.manage (e.g. MFG_HR_MANAGER){'\n'}
            • Mobile login ON · same mobile as this app{'\n'}
            • Employee record active — outlet staff assignment not required for HR{'\n\n'}
            Then tap Retry (re-login if permissions were just saved).
          </Text>
        ) : looksFieldOrAuditor ? (
          <Text style={{ color: TRADE_DESK.muted, lineHeight: 22, marginBottom: spacing.xl }}>
            Field sales and stock auditors do not use a shop outlet. Sign out, then sign in again after HR saves your
            profile.{'\n\n'}
            Ask HR on web (Manufacturing → Employees):{'\n'}
            • Preset Field sales or Branch stock auditor (not Counter / biller only){'\n'}
            • Mobile login ON, same number as this app{'\n'}
            • Field sales: legal entity + van warehouse assigned
          </Text>
        ) : (
          <Text style={{ color: TRADE_DESK.muted, lineHeight: 22, marginBottom: spacing.xl }}>
            Ask HR / branch manager to:{'\n'}
            • Create employee with this mobile ({(user as { mobile?: string } | null)?.mobile ?? user?.email ?? '—'})
            {'\n'}
            • Assign outlet staff role Sales (biller) or Manager{'\n'}
            • Enable app login and approve staff assignment{'\n\n'}
            If you are field sales or auditor, HR must use that preset — not a counter biller without outlet.
          </Text>
        )}
        <PrimaryButton label={loading ? 'Checking…' : 'Retry'} onPress={() => void refreshBranches()} disabled={loading} />
        <PrimaryButton label="Sign out" onPress={() => void logout()} />
      </View>
    </Screen>
  );
}
