/** Lightweight RAG corpus — keyword retrieval (no vector DB). Manufacturing ERP glossary + intents. */
export type AgentKnowledgeChunk = {
  id: string;
  /** Space-separated phrases; matched as substrings on normalized question */
  phrases: string;
  metric:
    | 'sales'
    | 'profit'
    | 'gst'
    | 'expense'
    | 'attendance'
    | 'discount'
    | 'low'
    | 'entity'
    | 'stock'
    | 'wholesale'
    | 'packing'
    | 'payroll'
    | 'help'
    | 'cash_examination';
  snippet: string;
};

export const AGENT_KNOWLEDGE_CHUNKS: AgentKnowledgeChunk[] = [
  {
    id: 'sales-retail',
    phrases: 'retail bill pos counter sale ammak ammakam అమ్మక sales revenue turnover bills',
    metric: 'sales',
    snippet: 'Retail branch sales come from POS bills (manufacture retail sale). Period totals are IST calendar dates.',
  },
  {
    id: 'profit-pnl',
    phrases: 'profit margin net gross లాభ p&l pnl loss',
    metric: 'profit',
    snippet: 'Gross profit uses transfer/COGS where available; net profit subtracts branch expenses in the period.',
  },
  {
    id: 'gst-output',
    phrases: 'gst tax gstr output collected పన్ను filing 3b',
    metric: 'gst',
    snippet: 'Desk shows output GST collected on retail bills. Full payable needs GSTR reconciliation and input credit.',
  },
  {
    id: 'expense',
    phrases: 'expense spend ఖర్చ cost operating',
    metric: 'expense',
    snippet: 'Branch operating expenses in the period reduce net profit on the desk P&L.',
  },
  {
    id: 'attendance',
    phrases: 'attendance hajaru హాజరు punch check in staff present absent leave',
    metric: 'attendance',
    snippet: 'HR attendance marks per employee per work date (manufacture employee attendance).',
  },
  {
    id: 'cash-examination',
    phrases:
      'cash examination physical safe ledger employee mistake dispute count నగదు పరిశీలన లెడ్జర్ తేడా',
    metric: 'cash_examination',
    snippet:
      'Cash examination compares branch cash ledger (cash in safe) to physical count declared by manager. Use agent flow: branch → staff list with mobile → physical ₹ → verdict. PDF: Accounts → Cash examination.',
  },
  {
    id: 'discount',
    phrases: 'discount coupon code offer scheme employee wise customer wise branch discount reporter',
    metric: 'discount',
    snippet:
      'Discount reporter uses retail bills with discount codes — branch, employee (sold by), customer, and code totals.',
  },
  {
    id: 'low-branch',
    phrases: 'low least weak minimum తక్కువ worst branch ranking',
    metric: 'low',
    snippet: 'Lowest sales branches ranked by gross sales in the selected period.',
  },
  {
    id: 'entity-child',
    phrases: 'child company gst company legal entity brand పిల్ల entity wise',
    metric: 'entity',
    snippet: 'Each retail branch maps to a legal entity (GST company). Desk can filter one child company.',
  },
  {
    id: 'stock-fg',
    phrases: 'stock inventory fg batch lot tank sealed outlet fifo low stock cases',
    metric: 'stock',
    snippet:
      'Finished goods use production batch numbers (e.g. A4H4N3A) at outlets; bulk honey uses tank lots TL-YYYY-####. Use Trade hub / inventory for live FG stock.',
  },
  {
    id: 'wholesale-supply',
    phrases: 'wholesale supply bill distributor depot transfer out',
    metric: 'wholesale',
    snippet: 'Wholesale supply bills are separate from retail POS. Use Sales → Supply / Trade hub for wholesale totals.',
  },
  {
    id: 'packing-plant',
    phrases: 'packing run bottle plant honey raw sealed tank finishing',
    metric: 'packing',
    snippet: 'Plant flow: raw honey → sealed tank lots → packing runs → FG batches. Dashboard shows plant honey in/out.',
  },
  {
    id: 'payroll',
    phrases: 'salary payroll wage hr employee pay slip',
    metric: 'payroll',
    snippet: 'Payroll and salary live under People → HR. Desk focuses on branch sales P&L and attendance counts.',
  },
  {
    id: 'help-nav',
    phrases: 'how what where menu navigate help',
    metric: 'help',
    snippet:
      'Ask in English or Telugu for today sales, GST, profit, attendance, discounts, or child company list. Download CSV/PDF from the agent page.',
  },
];
