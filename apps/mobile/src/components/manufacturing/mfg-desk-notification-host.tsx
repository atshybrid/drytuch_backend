import { useEffect } from 'react';
import { useAuth } from '../../lib/auth-context';
import { ensureCafeNotificationPermission, setupCafeNotifications } from '../../lib/cafe-notifications';
import { ensureMfgNotifeeChannels } from '../../lib/mfg-notifee-desk';
import { useMfgNotificationNavigation } from '../../hooks/use-mfg-notification-navigation';
import { ManagerHandoverPendingPoller } from './manager-handover-pending-poller';
import { MfgBillerDeskPoller } from './mfg-biller-desk-poller';
import { MfgExpensePendingPoller } from './mfg-expense-pending-poller';
import { MfgHrInboxPoller } from './mfg-hr-inbox-poller';
import { MfgOwnerPendingPoller } from './mfg-owner-pending-poller';

/** Manufacturing branch desk: permissions, pollers, tap-to-navigate for local alerts. */
export function MfgDeskNotificationHost() {
  const { user } = useAuth();

  useMfgNotificationNavigation();

  useEffect(() => {
    if (!user?.id) return;
    setupCafeNotifications();
    void ensureCafeNotificationPermission();
    void ensureMfgNotifeeChannels();
  }, [user?.id]);

  return (
    <>
      <MfgOwnerPendingPoller />
      <MfgHrInboxPoller />
      <MfgBillerDeskPoller />
      <ManagerHandoverPendingPoller />
      <MfgExpensePendingPoller />
    </>
  );
}
