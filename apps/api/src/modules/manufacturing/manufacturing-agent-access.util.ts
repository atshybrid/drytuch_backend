/** Which JWT permissions unlock each agent topic (any one match). */

const MANAGE_ALL = ['manufacture.manage'];

const AGENT_ENTRY_PERMISSIONS = [
  'manufacture.reports',
  'manufacture.read',
  'manufacture.manage',
  'manufacture.hrm.read',
  'manufacture.hrm.manage',
  'manufacture.branch.sales',
  'manufacture.branch.manage',
];

const TOPIC_PERMISSIONS: Record<string, string[]> = {
  help: AGENT_ENTRY_PERMISSIONS,
  scope: AGENT_ENTRY_PERMISSIONS,
  period: AGENT_ENTRY_PERMISSIONS,
  attendance: [
    'manufacture.hrm.read',
    'manufacture.hrm.manage',
    ...MANAGE_ALL,
    'manufacture.reports',
    'manufacture.branch.manage',
  ],
  sales: [
    'manufacture.reports',
    'manufacture.read',
    ...MANAGE_ALL,
    'manufacture.branch.sales',
  ],
  profit: ['manufacture.reports', 'manufacture.read', ...MANAGE_ALL],
  gst: ['manufacture.reports', 'manufacture.read', ...MANAGE_ALL],
  expense: ['manufacture.reports', 'manufacture.read', ...MANAGE_ALL],
  discount: [
    'manufacture.reports',
    ...MANAGE_ALL,
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  ],
  low_sales: ['manufacture.reports', 'manufacture.read', ...MANAGE_ALL],
  by_entity: ['manufacture.reports', 'manufacture.read', ...MANAGE_ALL],
  overview: ['manufacture.reports', 'manufacture.read', ...MANAGE_ALL],
  cash_examination: [
    'manufacture.ledger',
    'manufacture.reports',
    ...MANAGE_ALL,
    'manufacture.branch.manage',
  ],
  branch_payment_sales: [
    'manufacture.reports',
    'manufacture.read',
    ...MANAGE_ALL,
    'manufacture.branch.sales',
    'manufacture.branch.manage',
  ],
};

function hasAny(perms: string[], required: string[]) {
  const set = new Set(perms);
  return required.some((p) => set.has(p));
}

export function agentTopicFromMetric(metricHint: string | null | undefined, focus?: string) {
  if (focus && focus in TOPIC_PERMISSIONS) return focus;
  if (!metricHint) return 'help';
  const map: Record<string, string> = {
    attendance: 'attendance',
    sales: 'sales',
    profit: 'profit',
    gst: 'gst',
    expense: 'expense',
    discount: 'discount',
    low: 'low_sales',
    entity: 'by_entity',
    help: 'help',
    cash_examination: 'cash_examination',
  };
  return map[metricHint] ?? 'overview';
}

export function canAccessAgentTopic(
  userPermissions: string[] | undefined,
  topicKey: string,
): boolean {
  const perms = userPermissions ?? [];
  const required = TOPIC_PERMISSIONS[topicKey] ?? TOPIC_PERMISSIONS.overview;
  return hasAny(perms, required);
}

export function agentTopicDeniedMessage(topicKey: string, telugu: boolean): string {
  const labels: Record<string, { en: string; te: string }> = {
    attendance: {
      en: 'attendance / HR',
      te: 'హాజరు (HR)',
    },
    sales: { en: 'sales & bills', te: 'అమ్మకాలు' },
    profit: { en: 'profit', te: 'లాభం' },
    gst: { en: 'GST', te: 'GST' },
    discount: { en: 'discount report', te: 'discount report' },
    by_entity: { en: 'child company P&L', te: 'child company వివరాలు' },
    low_sales: { en: 'branch rankings', te: 'branch rankings' },
    overview: { en: 'full business desk', te: 'పూర్తి business desk' },
  };
  const label = labels[topicKey] ?? labels.overview;
  if (telugu) {
    return `మీ role కి **${label.te}** topic access లేదు. HR/owner ని సంప్రదించండి లేదా మీకు \`manufacture.hrm.read\` / \`manufacture.reports\` permission ఇవ్వండి.`;
  }
  return `Your role does not include **${label.en}** in the business agent. Ask your admin for the right manufacturing permission (e.g. manufacture.hrm.read or manufacture.reports).`;
}

export { AGENT_ENTRY_PERMISSIONS };
