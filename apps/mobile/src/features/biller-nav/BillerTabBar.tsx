import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { ManufacturingHandoffTabBar } from './ManufacturingHandoffTabBar';

export function BillerTabBar({
  onNewBill,
  ...props
}: BottomTabBarProps & { onNewBill: () => void }) {
  return (
    <ManufacturingHandoffTabBar
      {...props}
      profile="biller"
      onCenterPress={onNewBill}
      centerA11yLabel="New bill"
    />
  );
}
