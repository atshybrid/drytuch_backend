export type GenealogyStepKind =
  | 'GRN'
  | 'HONEY_CAN'
  | 'RAW_LOT'
  | 'TANK_POUR'
  | 'TANK_LOT'
  | 'PACKING_RUN'
  | 'FG_BATCH'
  | 'WORK_ORDER'
  | 'SALES_DISPATCH';

export type GenealogyMetric = { label: string; value: string };

export type GenealogyStep = {
  order: number;
  kind: GenealogyStepKind;
  title: string;
  refNo: string;
  description?: string;
  date?: string | null;
  status?: string | null;
  entityId?: string;
  metrics?: GenealogyMetric[];
  children?: GenealogyStep[];
};

export type GenealogyPath = 'HONEY' | 'WORK_ORDER' | 'MIXED' | 'UNKNOWN';

export type GenealogyResult = {
  anchor: { kind: GenealogyStepKind | 'RAW_LOT'; id: string; refNo: string; label: string };
  direction: 'BACKWARD' | 'FORWARD';
  path: GenealogyPath;
  summary: string;
  steps: GenealogyStep[];
  stats: {
    sourceCount: number;
    hopCount: number;
    salesDispatchCount: number;
  };
};
