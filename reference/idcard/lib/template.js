// ID card HTML template — every size is computed in millimetres so output is print-exact.
const QRCode = require('./resolve-dep')('qrcode');

const SIZES = {
  'cr80-portrait':   { w: 54,   h: 85.6, label: 'CR80 Portrait — 54 × 85.6 mm (standard PVC)' },
  'cr80-landscape':  { w: 85.6, h: 54,   label: 'CR80 Landscape — 85.6 × 54 mm (standard PVC)' },
  'cr100-portrait':  { w: 67,   h: 98.5, label: 'CR100 Portrait — 67 × 98.5 mm (large)' },
  'cr100-landscape': { w: 98.5, h: 67,   label: 'CR100 Landscape — 98.5 × 67 mm (large)' },
  'a7-portrait':     { w: 74,   h: 105,  label: 'A7 Portrait — 74 × 105 mm (event badge)' },
  'custom':          { w: 54,   h: 85.6, label: 'Custom size' },
};

const DEFAULTS = {
  orgName: 'Amoghnya Tech Solutions',
  orgTagline: 'Building smarter software',
  orgAddress: 'Plot 42, Gachibowli, Hyderabad, Telangana 500032',
  orgPhone: '+91 90000 12345',
  orgWebsite: 'www.example.com',
  name: 'Ravi Kumar',
  designation: 'Senior Developer',
  idNumber: 'EMP-2026-0142',
  department: 'Engineering',
  bloodGroup: 'B+',
  phone: '+91 98765 43210',
  email: 'ravi@example.com',
  dob: '12 Mar 1994',
  issueDate: '01 Nov 2026',
  validTill: '31 Oct 2028',
  emergencyContact: '+91 91234 56789',
  holderAddress: 'Flat 301, Madhapur, Hyderabad',
  extraFields: '',
  terms: 'This card is the property of the organisation and must be returned on request.\nCarry and display this card at all times on the premises.\nThe card is non-transferable. Report loss immediately.',
  qrText: '',
  photo: '', orgLogo: '', signature: '',
  primaryColor: '#0f3d6e',
  accentColor: '#f59e0b',
  size: 'cr80-portrait',
  customW: 54, customH: 85.6,
  bleed: 0,
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

function shade(hex, pct) { // pct <0 darker, >0 lighter
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(pct < 0 ? c * (1 + pct) : c + (255 - c) * pct)));
  const r = f(n >> 16), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function avatar(name, color) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><rect width="100" height="120" fill="${shade(color, 0.85)}"/><circle cx="50" cy="46" r="22" fill="${shade(color, 0.55)}"/><path d="M10 120c4-26 20-38 40-38s36 12 40 38z" fill="${shade(color, 0.55)}"/><text x="50" y="54" font-family="Inter,Arial" font-size="20" font-weight="700" text-anchor="middle" fill="${color}">${esc(initials(name))}</text></svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

function resolveSize(d) {
  if (d.size === 'custom') return { w: +d.customW || 54, h: +d.customH || 85.6 };
  return SIZES[d.size] || SIZES['cr80-portrait'];
}

function detailRows(d) {
  const rows = [
    ['ID No', d.idNumber], ['Department', d.department], ['Blood Group', d.bloodGroup],
    ['Phone', d.phone], ['Email', d.email], ['DOB', d.dob],
  ];
  String(d.extraFields || '').split('\n').forEach((line) => {
    const i = line.indexOf(':');
    if (i > 0) rows.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
  });
  return rows.filter(([, v]) => v);
}

async function buildContext(input) {
  const d = { ...DEFAULTS, ...input };
  const { w, h } = resolveSize(d);
  const bleed = Math.max(0, +d.bleed || 0);
  const landscape = w > h;
  const k = Math.min(w, h) / 54;               // scale factor vs base design
  const m = (n) => (n * k).toFixed(3) + 'mm';  // scaled millimetres
  const qrPayload = d.qrText || [d.name, d.idNumber, d.orgName, d.phone].filter(Boolean).join(' | ');
  const qr = await QRCode.toDataURL(qrPayload, { margin: 0, width: 600, color: { dark: '#111111', light: '#ffffff' } });
  return { d, w, h, bleed, landscape, m, qr, dark: shade(d.primaryColor, -0.35), light: shade(d.primaryColor, 0.9),
    photo: d.photo || avatar(d.name, d.primaryColor), rows: detailRows(d) };
}

function css(c) {
  const { w, h, bleed, m, d, dark, light } = c;
  return `
  @page { size: ${w + 2 * bleed}mm ${h + 2 * bleed}mm; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Inter, 'Noto Sans', 'Noto Sans Telugu', 'DejaVu Sans', Arial, sans-serif; color: #1c2430; }
  .sheet { width: ${w + 2 * bleed}mm; height: ${h + 2 * bleed}mm; position: relative; overflow: hidden; background: #fff; page-break-after: always; break-after: page; }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .trim { position: absolute; left: ${bleed}mm; top: ${bleed}mm; width: ${w}mm; height: ${h}mm; display: flex; flex-direction: column; }
  .bg { position: absolute; inset: 0; }
  .p { --p: ${d.primaryColor}; --a: ${d.accentColor}; --dk: ${dark}; --lt: ${light}; }
  .logo { width: ${m(8)}; height: ${m(8)}; border-radius: 50%; background: #fff; display: grid; place-items: center; overflow: hidden; flex: none;
          font-weight: 800; font-size: ${m(3)}; color: var(--p); box-shadow: 0 0 0 ${m(0.5)} rgba(255,255,255,.35); }
  .logo img { width: 100%; height: 100%; object-fit: contain; }
  .org { font-weight: 800; font-size: ${m(3)}; line-height: 1.1; color: #fff; letter-spacing: .01em; }
  .tag { font-size: ${m(1.7)}; color: rgba(255,255,255,.8); margin-top: ${m(0.4)}; }
  .photo { object-fit: cover; background: #eee; border: ${m(0.8)} solid #fff; border-radius: ${m(2.5)};
           box-shadow: 0 ${m(0.6)} ${m(2)} rgba(0,0,0,.22); }
  .name { font-weight: 800; font-size: ${m(4)}; line-height: 1.1; color: var(--dk); }
  .role { font-weight: 700; font-size: ${m(2)}; letter-spacing: .14em; text-transform: uppercase; color: var(--a); margin-top: ${m(0.8)}; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: ${m(1.4)} ${m(2)}; }
  .lbl { font-size: ${m(1.55)}; text-transform: uppercase; letter-spacing: .08em; color: #7a8594; }
  .val { font-size: ${m(2.15)}; font-weight: 600; color: #1c2430; margin-top: ${m(0.2)}; word-break: break-word; line-height: 1.15; }
  .wide { grid-column: 1 / -1; }
  .foot { background: var(--p); color: #fff; font-size: ${m(1.8)}; font-weight: 600; display: flex; align-items: center; justify-content: space-between;
          padding: 0 ${m(3)}; height: ${m(5.5)}; position: relative; }
  .foot::before { content: ''; position: absolute; left: 0; right: 0; top: 0; height: ${m(0.9)}; background: var(--a); }
  .h2 { font-weight: 800; font-size: ${m(2.2)}; text-transform: uppercase; letter-spacing: .12em; color: var(--p); }
  .terms { font-size: ${m(1.65)}; line-height: 1.4; color: #3b4552; padding-left: ${m(2.6)}; }
  .terms li { margin-bottom: ${m(0.5)}; }
  .qr { width: ${m(17)}; height: ${m(17)}; padding: ${m(1.2)}; background: #fff; border: ${m(0.35)} solid #dfe4ea; border-radius: ${m(1.6)}; }
  .qr img { width: 100%; height: 100%; display: block; image-rendering: pixelated; }
  .small { font-size: ${m(1.6)}; color: #5b6573; line-height: 1.35; }
  .sig { height: ${m(6)}; display: flex; align-items: flex-end; justify-content: center; }
  .sig img { max-height: 100%; max-width: ${m(22)}; }
  .sigline { border-top: ${m(0.3)} solid #9aa4b1; padding-top: ${m(0.6)}; font-size: ${m(1.5)}; color: #5b6573; text-align: center; width: ${m(22)}; }
  .pill { display: inline-block; background: var(--lt); color: var(--dk); font-weight: 700; font-size: ${m(1.7)};
          border-radius: 99px; padding: ${m(0.6)} ${m(2)}; }`;
}

const logoHtml = (c) => `<div class="logo">${c.d.orgLogo ? `<img src="${c.d.orgLogo}">` : esc(initials(c.d.orgName))}</div>`;
const termsHtml = (c) => `<ol class="terms">${String(c.d.terms || '').split('\n').filter(Boolean).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>`;
const sigHtml = (c) => `<div style="display:flex;flex-direction:column;align-items:center"><div class="sig">${c.d.signature ? `<img src="${c.d.signature}">` : ''}</div><div class="sigline">Authorised Signatory</div></div>`;
const gridHtml = (c, max) => `<div class="grid">${c.rows.slice(0, max).map(([l, v]) =>
  `<div class="${String(v).length > 18 ? 'wide' : ''}"><div class="lbl">${esc(l)}</div><div class="val">${esc(v)}</div></div>`).join('')}</div>`;

// ---------- PORTRAIT ----------
function frontPortrait(c) {
  const { m, d, bleed } = c;
  const band = 23;
  return `<div class="sheet p">
    <div class="bg" style="height:calc(${m(band)} + ${bleed}mm);background:linear-gradient(135deg,var(--p),var(--dk));"></div>
    <div class="bg" style="height:calc(${m(band)} + ${bleed}mm);background:radial-gradient(circle at 100% 0,rgba(255,255,255,.14) 0 ${m(16)},transparent ${m(16.2)}),radial-gradient(circle at 0 100%,rgba(255,255,255,.08) 0 ${m(10)},transparent ${m(10.2)});"></div>
    <div class="bg" style="top:calc(${m(band - 3)} + ${bleed}mm);height:${m(6)};background:var(--a);transform:skewY(-6deg);transform-origin:left;"></div>
    <div class="bg" style="top:calc(${m(band - 1.5)} + ${bleed}mm);bottom:0;background:#fff;transform:skewY(-6deg);transform-origin:left;"></div>
    <div class="trim">
      <div style="display:flex;align-items:center;gap:${m(2)};padding:${m(3.2)} ${m(3.5)} 0;position:relative">
        ${logoHtml(c)}<div><div class="org">${esc(d.orgName)}</div>${d.orgTagline ? `<div class="tag">${esc(d.orgTagline)}</div>` : ''}</div>
      </div>
      <div style="display:flex;justify-content:center;margin-top:${m(3.5)};position:relative">
        <img class="photo" src="${c.photo}" style="width:${m(22)};height:${m(26)}">
      </div>
      <div style="text-align:center;padding:${m(2.2)} ${m(3)} 0;position:relative">
        <div class="name">${esc(d.name)}</div><div class="role">${esc(d.designation)}</div>
      </div>
      <div style="padding:${m(3)} ${m(4)} 0;flex:1;overflow:hidden;position:relative">${gridHtml(c, 6)}</div>
      <div class="foot"><span>${esc(d.idNumber)}</span><span>Valid till ${esc(d.validTill)}</span></div>
    </div>
    ${bleedFill(c)}
  </div>`;
}

function backPortrait(c) {
  const { m, d } = c;
  return `<div class="sheet p">
    <div class="bg" style="background:linear-gradient(180deg,var(--lt),#fff 35%);"></div>
    <div class="trim">
      <div style="height:${m(2.2)};background:linear-gradient(90deg,var(--p) 70%,var(--a) 70%)"></div>
      <div style="padding:${m(3.2)} ${m(3.5)} 0;flex:1;display:flex;flex-direction:column;gap:${m(2)};overflow:hidden">
        <div><div class="h2">Terms &amp; Conditions</div><div style="margin-top:${m(1.2)}">${termsHtml(c)}</div></div>
        <div style="display:flex;gap:${m(2.5)};align-items:center">
          <div class="qr" style="width:${m(21)};height:${m(21)}"><img src="${c.qr}"></div>
          <div class="small" style="flex:1">
            ${d.emergencyContact ? `<div class="lbl">Emergency</div><div class="val" style="margin-bottom:${m(1)}">${esc(d.emergencyContact)}</div>` : ''}
            ${d.issueDate ? `<div class="lbl">Issued</div><div class="val">${esc(d.issueDate)}</div>` : ''}
          </div>
        </div>
        <div class="small"><b style="color:#1c2430">If found, please return to:</b><br>${esc(d.orgName)}<br>${esc(d.orgAddress)}</div>
        <div style="margin-top:auto;padding-bottom:${m(2)}">${sigHtml(c)}</div>
      </div>
      <div class="foot"><span>${esc(d.orgPhone)}</span><span>${esc(d.orgWebsite)}</span></div>
    </div>
    ${bleedFill(c)}
  </div>`;
}

// ---------- LANDSCAPE ----------
function frontLandscape(c) {
  const { m, d, w, bleed } = c;
  const panel = w * 0.36;
  return `<div class="sheet p">
    <div class="bg" style="width:calc(${panel}mm + ${bleed}mm);background:linear-gradient(160deg,var(--p),var(--dk));"></div>
    <div class="bg" style="width:calc(${panel}mm + ${bleed}mm);background:radial-gradient(circle at 0 0,rgba(255,255,255,.12) 0 ${m(18)},transparent ${m(18.2)});"></div>
    <div class="bg" style="left:calc(${panel}mm + ${bleed}mm);width:${m(1.2)};background:var(--a);"></div>
    <div class="trim" style="flex-direction:row">
      <div style="width:${panel}mm;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${m(2.2)};position:relative">
        <img class="photo" src="${c.photo}" style="width:${m(21)};height:${m(25)}">
        <div class="pill" style="background:rgba(255,255,255,.16);color:#fff">${esc(d.idNumber)}</div>
      </div>
      <div style="flex:1;display:flex;flex-direction:column;padding:${m(3.2)} ${m(3.5)} ${m(2.6)} ${m(4.5)};overflow:hidden">
        <div style="display:flex;align-items:center;gap:${m(1.8)}">
          <div class="logo" style="background:var(--p);color:#fff;box-shadow:none">${d.orgLogo ? `<img src="${d.orgLogo}">` : esc(initials(d.orgName))}</div>
          <div><div class="org" style="color:var(--dk);font-size:${m(2.7)}">${esc(d.orgName)}</div>${d.orgTagline ? `<div class="tag" style="color:#7a8594">${esc(d.orgTagline)}</div>` : ''}</div>
        </div>
        <div style="margin-top:${m(3.2)}"><div class="name">${esc(d.name)}</div><div class="role">${esc(d.designation)}</div></div>
        <div style="margin-top:${m(2.8)};flex:1;overflow:hidden">${gridHtml(c, 4)}</div>
        <div class="small" style="font-size:${m(1.5)}">Valid till <b>${esc(d.validTill)}</b></div>
      </div>
    </div>
    ${bleedFill(c)}
  </div>`;
}

function backLandscape(c) {
  const { m, d } = c;
  return `<div class="sheet p">
    <div class="bg" style="background:linear-gradient(135deg,#fff 55%,var(--lt));"></div>
    <div class="trim">
      <div style="height:${m(2)};background:linear-gradient(90deg,var(--p) 75%,var(--a) 75%)"></div>
      <div style="flex:1;display:flex;gap:${m(3.5)};padding:${m(3)} ${m(3.5)};overflow:hidden">
        <div style="flex:1;display:flex;flex-direction:column;gap:${m(2)};overflow:hidden">
          <div><div class="h2">Terms &amp; Conditions</div><div style="margin-top:${m(1)}">${termsHtml(c)}</div></div>
          <div class="small" style="margin-top:auto"><b style="color:#1c2430">If found, please return to:</b><br>${esc(d.orgName)}, ${esc(d.orgAddress)}<br>${esc(d.orgPhone)} · ${esc(d.orgWebsite)}</div>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:space-between">
          <div class="qr"><img src="${c.qr}"></div>
          ${d.emergencyContact ? `<div class="small" style="text-align:center"><div class="lbl">Emergency</div><div class="val">${esc(d.emergencyContact)}</div></div>` : ''}
          ${sigHtml(c)}
        </div>
      </div>
    </div>
    ${bleedFill(c)}
  </div>`;
}

// Optional crop marks when bleed > 0 (drawn in the bleed area only)
function bleedFill(c) {
  if (!c.bleed) return '';
  const b = c.bleed, L = Math.min(b, 3), W = c.w, H = c.h;
  const mk = (x, y, ww, hh) => `<div style="position:absolute;left:${x}mm;top:${y}mm;width:${ww}mm;height:${hh}mm;background:#000"></div>`;
  return [
    mk(b - 0.1, 0, 0.2, L * 0.8), mk(b + W - 0.1, 0, 0.2, L * 0.8),
    mk(b - 0.1, b + H + b - L * 0.8, 0.2, L * 0.8), mk(b + W - 0.1, b + H + b - L * 0.8, 0.2, L * 0.8),
    mk(0, b - 0.1, L * 0.8, 0.2), mk(0, b + H - 0.1, L * 0.8, 0.2),
    mk(b + W + b - L * 0.8, b - 0.1, L * 0.8, 0.2), mk(b + W + b - L * 0.8, b + H - 0.1, L * 0.8, 0.2),
  ].join('');
}

/**
 * Build a full HTML document.
 * @param {object|object[]} data  one card or an array of cards (batch)
 * @param {'front'|'back'|'both'} side
 */
async function renderHtml(data, side = 'both') {
  const list = Array.isArray(data) ? data : [data];
  let style = '', pages = '';
  for (const item of list) {
    const c = await buildContext(item);
    if (!style) style = css(c);
    const front = c.landscape ? frontLandscape(c) : frontPortrait(c);
    const back = c.landscape ? backLandscape(c) : backPortrait(c);
    if (side === 'front' || side === 'both') pages += front;
    if (side === 'back' || side === 'both') pages += back;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>${style}</style></head><body>${pages}</body></html>`;
}

module.exports = { renderHtml, buildContext, resolveSize, SIZES, DEFAULTS };
