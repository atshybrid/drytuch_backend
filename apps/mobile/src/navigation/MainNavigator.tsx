import React, { useMemo } from 'react';
import { useAuth } from '../lib/auth-context';
import { ErpTabs } from './ErpTabs';
import { SalonTabs } from './SalonTabs';
import { StoreDeskRoot } from '../features/store-admin/StoreDeskRoot';
import { PlatformTabs } from './PlatformTabs';
import { WorkspaceTabs } from './WorkspaceTabs';
import { CafeStack } from './CafeStack';
import { BranchProvider } from '../lib/branch-context';
import { BranchStack } from './BranchStack';
import { FieldProvider } from '../lib/field-context';
import { FieldStack } from './FieldStack';
import { DepotProvider } from '../lib/depot-context';
import { DepotStack } from './DepotStack';
import { AuditorProvider } from '../lib/auditor-context';
import { AuditorStack } from './AuditorStack';
import {
  getUserPermissions,
  mfgIsFieldDeskUser,
  mfgIsBranchManager,
  mfgIsBranchAuditorUser,
  mfgIsTradeDepotDeskUser,
} from '../lib/branch-permissions';
import { sessionFingerprint } from '../lib/session-fingerprint';
import { MfgLoaderProvider } from '../lib/mfg-loader-context';

export function MainNavigator() {
  const { appMode, user } = useAuth();
  const sessionKey = useMemo(() => sessionFingerprint(user), [user]);
  const permissions = getUserPermissions(user);
  const useFieldDesk =
    appMode === 'manufacturing' && mfgIsFieldDeskUser(user, permissions) && !mfgIsBranchManager(permissions);
  const useDepotDesk =
    appMode === 'manufacturing' &&
    mfgIsTradeDepotDeskUser(user, permissions) &&
    !mfgIsBranchManager(permissions) &&
    !mfgIsFieldDeskUser(user, permissions);
  const useAuditorDesk =
    appMode === 'manufacturing' &&
    mfgIsBranchAuditorUser(user, permissions) &&
    !mfgIsBranchManager(permissions) &&
    !mfgIsFieldDeskUser(user, permissions) &&
    !useDepotDesk;

  switch (appMode) {
    case 'platform':
      return <PlatformTabs />;
    case 'manufacturing':
      return (
        <MfgLoaderProvider key={sessionKey}>
          {useAuditorDesk ? (
            <AuditorProvider>
              <AuditorStack />
            </AuditorProvider>
          ) : useFieldDesk ? (
            <FieldProvider>
              <FieldStack />
            </FieldProvider>
          ) : useDepotDesk ? (
            <DepotProvider>
              <DepotStack />
            </DepotProvider>
          ) : (
            <BranchProvider>
              <BranchStack />
            </BranchProvider>
          )}
        </MfgLoaderProvider>
      );
    case 'cafe':
      return <CafeStack key={sessionKey} />;
    case 'salon':
      return <SalonTabs />;
    case 'store':
      return <StoreDeskRoot key={sessionKey} />;
    case 'workspace':
      return <WorkspaceTabs />;
    case 'erp':
    default:
      return <ErpTabs />;
  }
}
