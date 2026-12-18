export type VoiceDraftLineSnapshot = {
  menuItemId: string;
  itemName: string;
  quantity: number;
  unitPrice: number;
  gstPercent: number;
  lineSubtotal: number;
  taxAmount: number;
  lineTotal: number;
};

export type VoiceUndoSnapshot =
  | {
      kind: 'CLEAR_CART';
      lines: VoiceDraftLineSnapshot[];
    }
  | {
      kind: 'LINE';
      changes: Array<{
        menuItemId: string;
        before: VoiceDraftLineSnapshot | null;
      }>;
    };
