import {
  buildFgUnitLabelEscPos,
  DEFAULT_FG_LABEL_LAYOUT,
  type FgLabelLayout,
  type FgUnitLabelData,
} from '@gumasta/thermal-print';

export type FgUnitLabelPayload = FgUnitLabelData;

export function buildFgUnitLabelEscPosBuffer(
  data: FgUnitLabelPayload,
  copies = 1,
  layout: FgLabelLayout = DEFAULT_FG_LABEL_LAYOUT,
): Buffer {
  return Buffer.from(buildFgUnitLabelEscPos(data, copies, layout));
}
