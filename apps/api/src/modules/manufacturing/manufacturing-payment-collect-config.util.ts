export type CashfreePgCredentials = {
  sandbox: boolean;
  clientId: string;
  clientSecret: string;
};

export type RazorpayPgCredentials = {
  keyId: string;
  keySecret: string;
  webhookSecret?: string;
};

export type CollectProvider = 'RAZORPAY' | 'CASHFREE' | 'MANUAL';

export type MfgPaymentCollectConfig = {
  /** Primary / factory default Cashfree PG (branch counter collect). */
  cashfree?: CashfreePgCredentials;
  /** Sandbox-only keys for “Generate test QR” when factory keys are production. */
  cashfreeSandboxTest?: CashfreePgCredentials;
  /** Child GST companies — key = legalEntityId */
  legalEntities?: Record<string, CashfreePgCredentials>;
  /** When true, all branches use `cashfree` keys (ignore per-entity overrides). */
  useOneCashfreeForAll?: boolean;
  /** Factory Razorpay keys (branch POS primary). */
  razorpay?: RazorpayPgCredentials;
  /** Child GST company Razorpay keys — key = legalEntityId */
  razorpayLegalEntities?: Record<string, RazorpayPgCredentials>;
  /** When true (default), every branch uses factory Razorpay keys. */
  useOneRazorpayForAll?: boolean;
  /** Branch POS: Cashfree dynamic UPI QR. When false, manual UPI ref / pending approval only. */
  upiDynamicQrEnabled?: boolean;
  /** Branch POS: Cashfree payment link + webhook (when S2S QR unavailable). */
  upiPaymentLinkEnabled?: boolean;
  /** Master switch — when false, desk uses manual UPI only (keys ignored for collection). */
  paymentGatewayEnabled?: boolean;
  /** Explicit gateway for branch POS. When unset, auto-pick from saved keys. */
  collectProvider?: CollectProvider;
  /** Step 3 fallback toggle on settings UI. */
  manualUpiEnabled?: boolean;
  s2sApproved?: boolean;
  webhookLastHitAt?: string;
  keyVerifyStatus?: { production?: string; sandbox?: string };
  pgTestOrders?: Record<string, { status: string; keyset?: string }>;
};

function pickRazorpay(o: Record<string, unknown> | undefined): RazorpayPgCredentials | undefined {
  if (!o) return undefined;
  const keyId = typeof o.keyId === 'string' ? o.keyId.trim() : '';
  const keySecret = typeof o.keySecret === 'string' ? o.keySecret.trim() : '';
  const webhookSecret = typeof o.webhookSecret === 'string' ? o.webhookSecret.trim() : '';
  if (!keyId) return undefined;
  return {
    keyId,
    keySecret,
    ...(webhookSecret ? { webhookSecret } : {}),
  };
}

export function razorpayKeyMode(keyId: string): 'test' | 'live' | null {
  if (keyId.startsWith('rzp_live')) return 'live';
  if (keyId.startsWith('rzp_test')) return 'test';
  return null;
}

/** Factory keys, or child-company keys when “one account for all” is off. */
export function resolveStoredRazorpay(
  config: MfgPaymentCollectConfig,
  legalEntityId?: string | null,
): RazorpayPgCredentials | undefined {
  const oneForAll = config.useOneRazorpayForAll !== false;
  if (!oneForAll) {
    const leId = legalEntityId?.trim();
    const le = leId ? config.razorpayLegalEntities?.[leId] : undefined;
    if (le?.keyId && le.keySecret) return le;
  }
  if (config.razorpay?.keyId && config.razorpay.keySecret) return config.razorpay;
  return undefined;
}

function pickCred(o: Record<string, unknown> | undefined): CashfreePgCredentials | undefined {
  if (!o) return undefined;
  const clientId = typeof o.clientId === 'string' ? o.clientId.trim() : '';
  const clientSecret = typeof o.clientSecret === 'string' ? o.clientSecret.trim() : '';
  if (!clientId) return undefined;
  return {
    sandbox: o.sandbox !== false,
    clientId,
    clientSecret,
  };
}

export function readPaymentCollectConfig(financeConfig: unknown): MfgPaymentCollectConfig {
  const root =
    financeConfig && typeof financeConfig === 'object'
      ? (financeConfig as Record<string, unknown>)
      : {};
  const pc =
    root.paymentCollect && typeof root.paymentCollect === 'object'
      ? (root.paymentCollect as Record<string, unknown>)
      : {};

  const legalEntities: Record<string, CashfreePgCredentials> = {};
  const leRaw = pc.legalEntities;
  if (leRaw && typeof leRaw === 'object') {
    for (const [id, v] of Object.entries(leRaw as Record<string, unknown>)) {
      const cred =
        v && typeof v === 'object' ? pickCred(v as Record<string, unknown>) : undefined;
      if (cred?.clientId) legalEntities[id] = cred;
    }
  }

  const cashfree = pickCred(
    pc.cashfree && typeof pc.cashfree === 'object'
      ? (pc.cashfree as Record<string, unknown>)
      : undefined,
  );

  const cashfreeSandboxTest = pickCred(
    pc.cashfreeSandboxTest && typeof pc.cashfreeSandboxTest === 'object'
      ? (pc.cashfreeSandboxTest as Record<string, unknown>)
      : undefined,
  );

  const razorpay = pickRazorpay(
    pc.razorpay && typeof pc.razorpay === 'object'
      ? (pc.razorpay as Record<string, unknown>)
      : undefined,
  );
  const razorpayLegalEntities: Record<string, RazorpayPgCredentials> = {};
  const rzpLeRaw = pc.razorpayLegalEntities;
  if (rzpLeRaw && typeof rzpLeRaw === 'object') {
    for (const [id, v] of Object.entries(rzpLeRaw as Record<string, unknown>)) {
      const cred =
        v && typeof v === 'object' ? pickRazorpay(v as Record<string, unknown>) : undefined;
      if (cred?.keyId) razorpayLegalEntities[id] = cred;
    }
  }
  const useOneRazorpayForAll = pc.useOneRazorpayForAll !== false;

  const useOneCashfreeForAll = pc.useOneCashfreeForAll === true;

  const upiDynamicQrEnabled = pc.upiDynamicQrEnabled !== false;
  const upiPaymentLinkEnabled = pc.upiPaymentLinkEnabled !== false;
  const paymentGatewayEnabled = pc.paymentGatewayEnabled !== false;
  const collectProvider =
    pc.collectProvider === 'RAZORPAY' ||
    pc.collectProvider === 'CASHFREE' ||
    pc.collectProvider === 'MANUAL'
      ? pc.collectProvider
      : undefined;
  const manualUpiEnabled = pc.manualUpiEnabled !== false;
  const s2sApproved = pc.s2sApproved === true;
  const webhookLastHitAt =
    typeof pc.webhookLastHitAt === 'string' ? pc.webhookLastHitAt : undefined;
  const keyVerifyStatus =
    pc.keyVerifyStatus && typeof pc.keyVerifyStatus === 'object'
      ? (pc.keyVerifyStatus as { production?: string; sandbox?: string })
      : undefined;
  const pgTestOrders =
    pc.pgTestOrders && typeof pc.pgTestOrders === 'object'
      ? (pc.pgTestOrders as Record<string, { status: string; keyset?: string }>)
      : undefined;

  return {
    ...(cashfree ? { cashfree } : {}),
    ...(cashfreeSandboxTest ? { cashfreeSandboxTest } : {}),
    ...(Object.keys(legalEntities).length ? { legalEntities } : {}),
    ...(useOneCashfreeForAll ? { useOneCashfreeForAll: true } : {}),
    ...(razorpay ? { razorpay } : {}),
    ...(Object.keys(razorpayLegalEntities).length ? { razorpayLegalEntities } : {}),
    useOneRazorpayForAll,
    upiDynamicQrEnabled,
    upiPaymentLinkEnabled,
    paymentGatewayEnabled,
    ...(collectProvider ? { collectProvider } : {}),
    manualUpiEnabled,
    s2sApproved,
    ...(webhookLastHitAt ? { webhookLastHitAt } : {}),
    ...(keyVerifyStatus ? { keyVerifyStatus } : {}),
    ...(pgTestOrders ? { pgTestOrders } : {}),
  };
}

export function mergePaymentCollectIntoFinanceConfig(
  financeConfig: unknown,
  patch: {
    cashfree?: Partial<CashfreePgCredentials> & { clearSecret?: boolean };
    cashfreeSandboxTest?: Partial<CashfreePgCredentials> & { clearSecret?: boolean };
    legalEntityId?: string;
    legalEntityCashfree?: Partial<CashfreePgCredentials> & { clearSecret?: boolean };
    useOneCashfreeForAll?: boolean;
    razorpay?: Partial<RazorpayPgCredentials> & { clearSecret?: boolean; clearWebhookSecret?: boolean };
    razorpayLegalEntityId?: string;
    legalEntityRazorpay?: Partial<RazorpayPgCredentials> & {
      clearSecret?: boolean;
      clearWebhookSecret?: boolean;
    };
    useOneRazorpayForAll?: boolean;
    upiDynamicQrEnabled?: boolean;
    upiPaymentLinkEnabled?: boolean;
    paymentGatewayEnabled?: boolean;
    collectProvider?: CollectProvider;
    manualUpiEnabled?: boolean;
    s2sApproved?: boolean;
    webhookLastHitAt?: string;
    keyVerifyStatus?: { production?: string; sandbox?: string };
    pgTestOrders?: Record<string, { status: string; keyset?: string }>;
  },
): Record<string, unknown> {
  const root =
    financeConfig && typeof financeConfig === 'object'
      ? { ...(financeConfig as Record<string, unknown>) }
      : {};
  const existing = readPaymentCollectConfig(root);
  const pc: MfgPaymentCollectConfig = {
    cashfree: existing.cashfree,
    cashfreeSandboxTest: existing.cashfreeSandboxTest,
    legalEntities: { ...(existing.legalEntities ?? {}) },
    useOneCashfreeForAll: existing.useOneCashfreeForAll,
    razorpay: existing.razorpay,
    razorpayLegalEntities: { ...(existing.razorpayLegalEntities ?? {}) },
    useOneRazorpayForAll: existing.useOneRazorpayForAll,
    upiDynamicQrEnabled: existing.upiDynamicQrEnabled,
    upiPaymentLinkEnabled: existing.upiPaymentLinkEnabled,
    paymentGatewayEnabled: existing.paymentGatewayEnabled,
    collectProvider: existing.collectProvider,
    manualUpiEnabled: existing.manualUpiEnabled,
    s2sApproved: existing.s2sApproved,
    webhookLastHitAt: existing.webhookLastHitAt,
    keyVerifyStatus: existing.keyVerifyStatus,
    pgTestOrders: existing.pgTestOrders,
  };

  if (patch.cashfree) {
    const prev = pc.cashfree ?? { sandbox: true, clientId: '', clientSecret: '' };
    const next: CashfreePgCredentials = {
      sandbox: patch.cashfree.sandbox ?? prev.sandbox,
      clientId: patch.cashfree.clientId?.trim() || prev.clientId,
      clientSecret:
        patch.cashfree.clearSecret
          ? ''
          : patch.cashfree.clientSecret?.trim()
            ? patch.cashfree.clientSecret.trim()
            : prev.clientSecret,
    };
    if (next.clientId) pc.cashfree = next;
  }

  if (patch.cashfreeSandboxTest) {
    const prev = pc.cashfreeSandboxTest ?? { sandbox: true, clientId: '', clientSecret: '' };
    const next: CashfreePgCredentials = {
      sandbox: true,
      clientId: patch.cashfreeSandboxTest.clientId?.trim() || prev.clientId,
      clientSecret:
        patch.cashfreeSandboxTest.clearSecret
          ? ''
          : patch.cashfreeSandboxTest.clientSecret?.trim()
            ? patch.cashfreeSandboxTest.clientSecret.trim()
            : prev.clientSecret,
    };
    if (next.clientId) pc.cashfreeSandboxTest = next;
  }

  if (patch.useOneCashfreeForAll !== undefined) {
    pc.useOneCashfreeForAll = patch.useOneCashfreeForAll;
  }

  if (patch.useOneRazorpayForAll !== undefined) {
    pc.useOneRazorpayForAll = patch.useOneRazorpayForAll;
  }

  if (patch.razorpay) {
    const prev = pc.razorpay ?? { keyId: '', keySecret: '' };
    const next: RazorpayPgCredentials = {
      keyId: patch.razorpay.keyId?.trim() || prev.keyId,
      keySecret: patch.razorpay.clearSecret
        ? ''
        : patch.razorpay.keySecret?.trim()
          ? patch.razorpay.keySecret.trim()
          : prev.keySecret,
    };
    const webhook = patch.razorpay.clearWebhookSecret
      ? ''
      : patch.razorpay.webhookSecret?.trim()
        ? patch.razorpay.webhookSecret.trim()
        : prev.webhookSecret;
    if (webhook) next.webhookSecret = webhook;
    if (next.keyId) pc.razorpay = next;
  }

  if (patch.razorpayLegalEntityId && patch.legalEntityRazorpay) {
    const id = patch.razorpayLegalEntityId.trim();
    const prev = pc.razorpayLegalEntities?.[id] ?? { keyId: '', keySecret: '' };
    const next: RazorpayPgCredentials = {
      keyId: patch.legalEntityRazorpay.keyId?.trim() || prev.keyId,
      keySecret: patch.legalEntityRazorpay.clearSecret
        ? ''
        : patch.legalEntityRazorpay.keySecret?.trim()
          ? patch.legalEntityRazorpay.keySecret.trim()
          : prev.keySecret,
    };
    const webhook = patch.legalEntityRazorpay.clearWebhookSecret
      ? ''
      : patch.legalEntityRazorpay.webhookSecret?.trim()
        ? patch.legalEntityRazorpay.webhookSecret.trim()
        : prev.webhookSecret;
    if (webhook) next.webhookSecret = webhook;
    if (next.keyId) {
      pc.razorpayLegalEntities = pc.razorpayLegalEntities ?? {};
      pc.razorpayLegalEntities[id] = next;
    }
  }

  if (patch.upiDynamicQrEnabled !== undefined) {
    pc.upiDynamicQrEnabled = patch.upiDynamicQrEnabled;
  }

  if (patch.upiPaymentLinkEnabled !== undefined) {
    pc.upiPaymentLinkEnabled = patch.upiPaymentLinkEnabled;
  }

  if (patch.paymentGatewayEnabled !== undefined) {
    pc.paymentGatewayEnabled = patch.paymentGatewayEnabled;
  }

  if (patch.collectProvider !== undefined) {
    pc.collectProvider = patch.collectProvider;
  }

  if (patch.manualUpiEnabled !== undefined) {
    pc.manualUpiEnabled = patch.manualUpiEnabled;
  }

  if (patch.s2sApproved !== undefined) {
    pc.s2sApproved = patch.s2sApproved;
  }

  if (patch.webhookLastHitAt !== undefined) {
    pc.webhookLastHitAt = patch.webhookLastHitAt;
  }

  if (patch.keyVerifyStatus !== undefined) {
    pc.keyVerifyStatus = patch.keyVerifyStatus;
  }

  if (patch.pgTestOrders !== undefined) {
    pc.pgTestOrders = patch.pgTestOrders;
  }

  if (patch.legalEntityId && patch.legalEntityCashfree) {
    const id = patch.legalEntityId.trim();
    const prev = pc.legalEntities?.[id] ?? { sandbox: true, clientId: '', clientSecret: '' };
    const next: CashfreePgCredentials = {
      sandbox: patch.legalEntityCashfree.sandbox ?? prev.sandbox,
      clientId: patch.legalEntityCashfree.clientId?.trim() || prev.clientId,
      clientSecret:
        patch.legalEntityCashfree.clearSecret
          ? ''
          : patch.legalEntityCashfree.clientSecret?.trim()
            ? patch.legalEntityCashfree.clientSecret.trim()
            : prev.clientSecret,
    };
    if (next.clientId) {
      pc.legalEntities = pc.legalEntities ?? {};
      pc.legalEntities[id] = next;
    }
  }

  const out: Record<string, unknown> = { ...root };
  const serialized: Record<string, unknown> = {};
  if (pc.cashfree?.clientId) serialized.cashfree = pc.cashfree;
  if (pc.cashfreeSandboxTest?.clientId) serialized.cashfreeSandboxTest = pc.cashfreeSandboxTest;
  if (pc.legalEntities && Object.keys(pc.legalEntities).length) {
    serialized.legalEntities = pc.legalEntities;
  }
  if (pc.useOneCashfreeForAll) serialized.useOneCashfreeForAll = true;
  if (pc.razorpay?.keyId) serialized.razorpay = pc.razorpay;
  if (pc.razorpayLegalEntities && Object.keys(pc.razorpayLegalEntities).length) {
    serialized.razorpayLegalEntities = pc.razorpayLegalEntities;
  }
  serialized.useOneRazorpayForAll = pc.useOneRazorpayForAll !== false;
  if (pc.upiDynamicQrEnabled === false) serialized.upiDynamicQrEnabled = false;
  if (pc.upiPaymentLinkEnabled === false) serialized.upiPaymentLinkEnabled = false;
  if (pc.paymentGatewayEnabled === false) serialized.paymentGatewayEnabled = false;
  if (pc.collectProvider) serialized.collectProvider = pc.collectProvider;
  if (pc.manualUpiEnabled === false) serialized.manualUpiEnabled = false;
  if (pc.s2sApproved) serialized.s2sApproved = true;
  if (pc.webhookLastHitAt) serialized.webhookLastHitAt = pc.webhookLastHitAt;
  if (pc.keyVerifyStatus) serialized.keyVerifyStatus = pc.keyVerifyStatus;
  if (pc.pgTestOrders) serialized.pgTestOrders = pc.pgTestOrders;
  out.paymentCollect = serialized;
  return out;
}

export function maskPaymentCollectForApi(config: MfgPaymentCollectConfig) {
  const mask = (c: CashfreePgCredentials) => ({
    sandbox: c.sandbox,
    clientId: c.clientId,
    clientSecretConfigured: Boolean(c.clientSecret?.length),
  });
  const maskRzp = (c: RazorpayPgCredentials) => ({
    keyId: c.keyId,
    secretStored: Boolean(c.keySecret?.length),
    webhookSecretStored: Boolean(c.webhookSecret?.length),
    mode: razorpayKeyMode(c.keyId),
  });
  return {
    cashfree: config.cashfree ? mask(config.cashfree) : null,
    cashfreeSandboxTest: config.cashfreeSandboxTest ? mask(config.cashfreeSandboxTest) : null,
    legalEntities: Object.fromEntries(
      Object.entries(config.legalEntities ?? {}).map(([id, c]) => [id, mask(c)]),
    ),
    useOneCashfreeForAll: config.useOneCashfreeForAll === true,
    razorpay: config.razorpay ? maskRzp(config.razorpay) : null,
    razorpayLegalEntities: Object.fromEntries(
      Object.entries(config.razorpayLegalEntities ?? {}).map(([id, c]) => [id, maskRzp(c)]),
    ),
    useOneRazorpayForAll: config.useOneRazorpayForAll !== false,
    upiDynamicQrEnabled: config.upiDynamicQrEnabled !== false,
    upiPaymentLinkEnabled: config.upiPaymentLinkEnabled !== false,
    paymentGatewayEnabled: config.paymentGatewayEnabled !== false,
    collectProvider: config.collectProvider ?? null,
  };
}

export function uiCollectProvider(
  config: MfgPaymentCollectConfig,
  razorpayConfigured: boolean,
  cashfreeConfigured: boolean,
): 'razorpay' | 'cashfree' | 'manual' {
  if (config.collectProvider === 'RAZORPAY') return 'razorpay';
  if (config.collectProvider === 'CASHFREE') return 'cashfree';
  if (config.collectProvider === 'MANUAL' || config.paymentGatewayEnabled === false) return 'manual';
  if (razorpayConfigured) return 'razorpay';
  if (cashfreeConfigured) return 'cashfree';
  return 'manual';
}

export function deskCollectProvider(
  config: MfgPaymentCollectConfig,
  razorpayConfigured: boolean,
  cashfreeConfigured: boolean,
): CollectProvider {
  const ui = uiCollectProvider(config, razorpayConfigured, cashfreeConfigured);
  if (ui === 'razorpay') return 'RAZORPAY';
  if (ui === 'cashfree') return 'CASHFREE';
  return 'MANUAL';
}
