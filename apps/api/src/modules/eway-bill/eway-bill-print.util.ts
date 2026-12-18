const GST_STATE_NAMES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
};

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function inr(n: number) {
  return new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
}

function stateName(code: string | number | null | undefined): string {
  const key = String(code ?? '').trim().padStart(2, '0').slice(0, 2);
  return GST_STATE_NAMES[key] ?? `State ${key || '—'}`;
}

function formatNicDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function formatNicDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

function displayHsn(hsn?: string | number | null): string {
  const raw = String(hsn ?? '').replace(/\D/g, '');
  if (!raw) return '—';
  return raw.padStart(6, '0').slice(0, 8);
}

export type EwayBillPrintInput = {
  ewayBillNo: string;
  validUpto?: string | null;
  generatedAt?: string;
  mockMode?: boolean;
  sandbox?: boolean;
  generatedByGstin: string;
  generatedByName?: string | null;
  enteredBy?: string | null;
  legalName: string;
  gstin: string;
  docNo: string;
  docDate: string;
  docType?: string | null;
  supplyType?: string | null;
  subSupplyType?: string | null;
  transactionType?: string | null;
  reasonForTransport?: string | null;
  vehicleNo?: string | null;
  transDistance?: string | number | null;
  transMode?: string | null;
  transporterName?: string | null;
  transporterId?: string | null;
  transDocNo?: string | null;
  from: {
    name: string;
    gstin: string;
    address: string;
    place: string;
    pincode: string | number;
    stateCode: string | number;
  };
  to: {
    name: string;
    gstin: string;
    address: string;
    place: string;
    pincode: string | number;
    stateCode: string | number;
  };
  lines: Array<{
    productName: string;
    hsnCode?: string | number | null;
    quantity: number;
    uom?: string | null;
    taxableValue: number;
    cgstRate?: number;
    sgstRate?: number;
    igstRate?: number;
    cessRate?: number;
  }>;
  totals: {
    taxableTotal: number;
    cgstTotal: number;
    sgstTotal: number;
    igstTotal: number;
    cessTotal?: number;
    grandTotal: number;
  };
};

function row(label: string, value: string, extraClass = '') {
  return `<tr class="${extraClass}">
    <td class="lbl">${esc(label)}</td>
    <td class="val" colspan="3">${value}</td>
  </tr>`;
}

function rowPair(label1: string, val1: string, label2: string, val2: string) {
  return `<tr>
    <td class="lbl">${esc(label1)}</td>
    <td class="val">${val1}</td>
    <td class="lbl">${esc(label2)}</td>
    <td class="val">${val2}</td>
  </tr>`;
}

export function renderEwayBillPrintHtml(input: EwayBillPrintInput): string {
  const generatedAt = input.generatedAt ?? new Date().toISOString();
  const supplyType = input.supplyType ?? 'Outward';
  const subSupply = input.subSupplyType ?? input.reasonForTransport ?? 'Supply';
  const docType = input.docType ?? 'CHL';
  const transMode = input.transMode ?? 'Road';
  const generatedBy = `${esc(input.generatedByGstin)}${input.generatedByName ? ` — ${esc(input.generatedByName)}` : ''}`;
  const enteredBy = input.enteredBy
    ? `${esc(input.generatedByGstin)} — ${esc(input.enteredBy)}`
    : generatedBy;

  const fromState = stateName(input.from.stateCode);
  const toState = stateName(input.to.stateCode);
  const fromPlace = `${esc(input.from.place)}, ${esc(fromState)}, ${esc(String(input.from.pincode))}`;
  const toPlace = `${esc(input.to.place)}, ${esc(toState)}, ${esc(String(input.to.pincode))}`;

  const itemRows = input.lines
    .map((line, i) => {
      const cgst = line.cgstRate ?? 0;
      const sgst = line.sgstRate ?? 0;
      const igst = line.igstRate ?? 0;
      const taxLabel = igst > 0 ? `IGST ${igst}%` : `CGST ${cgst}% / SGST ${sgst}%`;
      return `<tr>
        <td class="c">${i + 1}</td>
        <td class="mono">${displayHsn(line.hsnCode)}</td>
        <td>${esc(line.productName)}</td>
        <td class="r">${line.quantity} ${esc(line.uom ?? 'NOS')}</td>
        <td class="r">${inr(line.taxableValue)}</td>
        <td class="r">${esc(taxLabel)}</td>
      </tr>`;
    })
    .join('');

  const cessTotal = input.totals.cessTotal ?? 0;
  const envTag = input.mockMode ? 'MOCK' : input.sandbox ? 'SANDBOX' : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>e-Way Bill ${esc(input.ewayBillNo)}</title>
  <style>
    @page { size: A4 portrait; margin: 8mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11px;
      color: #000;
      line-height: 1.3;
      background: #fff;
    }
    .sheet { border: 1px solid #000; }
    .gov-head {
      display: grid;
      grid-template-columns: 72px 1fr 96px;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      background: #1a4480;
      color: #fff;
      border-bottom: 2px solid #000;
    }
    .emblem {
      width: 56px; height: 56px; border: 2px solid #fff; border-radius: 50%;
      display: grid; place-items: center; font-size: 8px; font-weight: 700; text-align: center;
      line-height: 1.1;
    }
    .gov-title { text-align: center; }
    .gov-title h1 { margin: 0; font-size: 15px; font-weight: 700; letter-spacing: 0.02em; }
    .gov-title h2 { margin: 2px 0 0; font-size: 13px; font-weight: 700; }
    .gov-title p { margin: 2px 0 0; font-size: 10px; }
    #qr { width: 88px; height: 88px; background: #fff; padding: 2px; }
    .ewb-bar {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0;
      border-bottom: 1px solid #000;
      background: #f3f6fb;
    }
    .ewb-bar > div { padding: 6px 10px; border-right: 1px solid #000; }
    .ewb-bar > div:last-child { border-right: 0; }
    .ewb-no { font-size: 18px; font-weight: 700; letter-spacing: 0.06em; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-bottom: 1px solid #000;
      font-size: 10px;
    }
    .meta-grid > div {
      padding: 4px 10px;
      border-right: 1px solid #000;
      border-bottom: 1px solid #ddd;
    }
    .meta-grid > div:nth-child(odd) { border-right: 1px solid #000; }
    .meta-grid > div:nth-child(even) { border-right: 0; }
    .part-title {
      background: #d9e2f3;
      border-bottom: 1px solid #000;
      padding: 4px 10px;
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
    }
    table.form { width: 100%; border-collapse: collapse; }
    table.form td, table.form th {
      border: 1px solid #000;
      padding: 4px 6px;
      vertical-align: top;
    }
    table.form td.lbl {
      width: 22%;
      background: #eef2f8;
      font-weight: 600;
      font-size: 10px;
    }
    table.form td.val { font-size: 10px; }
    table.form td.c { width: 24px; text-align: center; background: #eef2f8; font-weight: 600; }
    table.form td.r { text-align: right; white-space: nowrap; }
    table.form td.mono { font-family: 'Courier New', monospace; }
    table.items th {
      background: #d9e2f3;
      font-size: 9px;
      font-weight: 700;
      text-align: center;
    }
    .totals td.lbl { width: 55%; }
    .totals td.val { text-align: right; font-weight: 600; }
    .totals tr.grand td { background: #eef2f8; font-weight: 700; }
    .footer {
      padding: 6px 10px 8px;
      font-size: 9px;
      color: #333;
      border-top: 1px solid #000;
      text-align: center;
    }
    .env-tag {
      display: inline-block;
      margin-left: 6px;
      padding: 1px 6px;
      border: 1px solid #b45309;
      color: #92400e;
      background: #fffbeb;
      font-size: 8px;
      font-weight: 700;
      letter-spacing: 0.06em;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="gov-head">
      <div class="emblem">GOI</div>
      <div class="gov-title">
        <h1>Government of India</h1>
        <h2>Form GST EWB-01</h2>
        <p>(See Rule 138)</p>
        <p style="margin-top:4px;font-size:11px;font-weight:700">e-Way Bill</p>
      </div>
      <div><canvas id="qr"></canvas></div>
    </div>

    <div class="ewb-bar">
      <div>
        <div style="font-size:10px;font-weight:600">e-Way Bill No.</div>
        <div class="ewb-no mono">${esc(input.ewayBillNo)}</div>
      </div>
      <div>
        <div style="font-size:10px;font-weight:600">E-Way Bill Date</div>
        <div style="font-size:12px;font-weight:700">${esc(formatNicDateTime(generatedAt))}</div>
      </div>
    </div>

    <div class="meta-grid">
      <div><strong>Generated By:</strong> ${generatedBy}</div>
      <div><strong>Valid From:</strong> ${esc(formatNicDateTime(generatedAt))}</div>
      <div><strong>Valid Until:</strong> ${esc(formatNicDateTime(input.validUpto))}</div>
      <div><strong>Approx. Distance:</strong> ${esc(String(input.transDistance ?? '0'))} KM</div>
    </div>

    <div class="part-title">Part A</div>
    <table class="form">
      ${row('1. GSTIN of Supplier', `<span class="mono">${esc(input.from.gstin)}</span>`)}
      ${row('2. Place of Dispatch', fromPlace)}
      ${row('3. GSTIN of Recipient', `<span class="mono">${esc(input.to.gstin)}</span>`)}
      ${row('4. Place of Delivery', toPlace)}
      ${rowPair(
        '5. Document No.',
        `<span class="mono">${esc(input.docNo)}</span>`,
        'Document Date',
        esc(formatNicDate(input.docDate)),
      )}
      ${rowPair(
        '6. Transaction Type',
        esc(supplyType),
        'Sub Type',
        esc(subSupply),
      )}
      ${row('7. Document Type', esc(docType))}
      ${row(
        '8. Bill From',
        `<strong>${esc(input.from.name)}</strong><br/>${esc(input.from.address)}<br/>${fromPlace}`,
      )}
      ${row(
        '9. Bill To',
        `<strong>${esc(input.to.name)}</strong><br/>${esc(input.to.address)}<br/>${toPlace}`,
      )}
    </table>

    <table class="form items" style="border-top:0">
      <thead>
        <tr>
          <th class="c">#</th>
          <th>HSN Code</th>
          <th>Product Name &amp; Description</th>
          <th>Quantity</th>
          <th>Taxable Amount (₹)</th>
          <th>Tax Rate</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>

    <table class="form totals" style="border-top:0">
      ${row('Total Taxable Amount', `₹ ${inr(input.totals.taxableTotal)}`)}
      ${row('CGST Amount', `₹ ${inr(input.totals.cgstTotal)}`)}
      ${row('SGST/UTGST Amount', `₹ ${inr(input.totals.sgstTotal)}`)}
      ${row('IGST Amount', `₹ ${inr(input.totals.igstTotal)}`)}
      ${row('Cess Amount', `₹ ${inr(cessTotal)}`)}
      <tr class="grand">
        <td class="lbl">Total Invoice / Document Value</td>
        <td class="val" colspan="3">₹ ${inr(input.totals.grandTotal)}</td>
      </tr>
      ${row('Reason for Transportation', esc(input.reasonForTransport ?? subSupply))}
      ${row('Transporter Name', esc(input.transporterName ?? '—'))}
      ${row('Transporter ID', esc(input.transporterId ?? '—'))}
    </table>

    <div class="part-title">Part B</div>
    <table class="form">
      ${rowPair('Mode of Transport', esc(transMode), 'Vehicle / Trans Doc No.', `<span class="mono">${esc(input.vehicleNo ?? input.transDocNo ?? '—')}</span>`)}
      ${row('From Place', esc(input.from.place))}
      ${rowPair('Entered Date', esc(formatNicDateTime(generatedAt)), 'Entered By', enteredBy)}
    </table>

    <div class="footer">
      This is a computer-generated e-Way Bill as per Form GST EWB-01
      ${envTag ? `<span class="env-tag">${envTag}</span>` : ''}
      ${input.mockMode ? ' — Not valid for transport' : ''}
      <br/>Generated via Gumasta ERP · ${esc(input.legalName)} (GSTIN ${esc(input.gstin)})
    </div>
  </div>

  <script src="https://cdn.jsdelivr.net/npm/qrcode@1.5.3/build/qrcode.min.js"></script>
  <script>
    (function () {
      var data = ${JSON.stringify(input.ewayBillNo)};
      var el = document.getElementById('qr');
      if (!el || typeof QRCode === 'undefined') return;
      QRCode.toCanvas(el, data, { width: 84, margin: 1 }, function () {});
    })();
  </script>
</body>
</html>`;
}
