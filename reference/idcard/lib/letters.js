// Offer letter + Appointment letter (A4) — same brand colours/logo as the ID card.
// renderLetterHtml(type, data) -> HTML; header/footer are added at PDF time (generator.js).

const LETTER_DEFAULTS = {
  // Organisation
  orgName: 'Amoghnya Tech Solutions Pvt. Ltd.',
  orgTagline: 'Building smarter software',
  orgAddress: 'Plot 42, Gachibowli, Hyderabad, Telangana 500032',
  orgPhone: '+91 90000 12345',
  orgEmail: 'hr@example.com',
  orgWebsite: 'www.example.com',
  orgCin: '', orgGstin: '',
  orgLogo: '',
  primaryColor: '#0f3d6e',
  accentColor: '#f59e0b',
  // Letter
  refNo: 'ATS/HR/2026/0142',
  letterDate: '01 Nov 2026',
  // Candidate
  salutation: 'Mr.',
  candidateName: 'Ravi Kumar',
  candidateAddress: 'Flat 301, Sai Residency, Madhapur, Hyderabad 500081',
  candidateEmail: 'ravi@example.com',
  employeeId: 'EMP-2026-0142',
  // Job
  designation: 'Senior Developer',
  department: 'Engineering',
  grade: '',
  reportingTo: 'Engineering Manager',
  workLocation: 'Hyderabad',
  employmentType: 'Full-time, permanent',
  joiningDate: '01 Dec 2026',
  offerValidTill: '15 Nov 2026',
  // Compensation (annual CTC, INR)
  ctc: 900000,
  basicPct: 40,        // % of CTC
  hraPct: 40,          // % of Basic (50 for Delhi/Mumbai/Kolkata/Chennai)
  pfEnabled: true,
  pfCapped: true,      // employer PF on ₹15,000 wage ceiling (₹1,800/month)
  gratuityEnabled: true,
  ptMonthly: 200,      // Professional tax (Telangana: ₹200 above ₹20,000/month)
  showTakeHome: true,
  components: null,    // optional override: [{ label, annual }]
  // Terms
  probationMonths: 6,
  noticeProbation: '15 days',
  noticeConfirmed: '60 days',
  workingHours: '9:30 AM to 6:30 PM, Monday to Saturday (48 hours per week)',
  leavePolicy: '12 Casual/Sick leaves and 15 Earned leaves per year, plus declared public holidays, as per the Company leave policy',
  joiningDocuments: 'Relieving letter and last 3 months payslips from previous employer\nEducational certificates (originals for verification)\nPAN card and Aadhaar card copies\nTwo passport-size photographs\nBank account details (cancelled cheque)',
  extraClauses: '',
  // Signatory
  signatoryName: 'Priya Sharma',
  signatoryTitle: 'Head – Human Resources',
  signature: '',
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const initials = (s) => String(s || '?').replace(/pvt\.?|ltd\.?|private|limited/gi, '').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

function shade(hex, pct) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(pct < 0 ? c * (1 + pct) : c + (255 - c) * pct)));
  return '#' + ((1 << 24) + (f(n >> 16) << 16) + (f((n >> 8) & 255) << 8) + f(n & 255)).toString(16).slice(1);
}

// Indian numbering words: 12,50,000 -> "Twelve Lakh Fifty Thousand"
function inWords(num) {
  let n = Math.round(Math.abs(num));
  if (n === 0) return 'Zero';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
  const three = (x) => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' + two(x % 100) : '') : two(x));
  const out = [];
  const cr = Math.floor(n / 1e7); n %= 1e7;
  const lk = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (cr) out.push(inWords(cr) + ' Crore');
  if (lk) out.push(two(lk) + ' Lakh');
  if (th) out.push(two(th) + ' Thousand');
  if (n) out.push(three(n));
  return out.join(' ');
}

/** CTC breakup (annual + monthly). Returns { earnings, employer, gross, ctc, deductions, takeHome } */
function computeSalary(d) {
  const ctc = +d.ctc || 0;
  if (Array.isArray(d.components) && d.components.length) {
    const earnings = d.components.map((c) => ({ label: c.label, annual: +c.annual || 0 }));
    const gross = earnings.reduce((s, c) => s + c.annual, 0);
    return { earnings, employer: [], gross, ctc: gross, deductions: [], takeHome: null };
  }
  const basic = ctc * (+d.basicPct || 40) / 100;
  const hra = basic * (+d.hraPct || 0) / 100;
  const pf = d.pfEnabled ? Math.min(basic * 0.12, d.pfCapped ? 21600 : Infinity) : 0;
  const gratuity = d.gratuityEnabled ? basic * 0.0481 : 0;
  const special = Math.max(0, ctc - basic - hra - pf - gratuity);
  const earnings = [
    { label: 'Basic Salary', annual: basic },
    { label: 'House Rent Allowance (HRA)', annual: hra },
    { label: 'Special Allowance', annual: special },
  ];
  const employer = [];
  if (pf) employer.push({ label: 'Employer PF Contribution (12%)', annual: pf });
  if (gratuity) employer.push({ label: 'Gratuity (4.81% of Basic)', annual: gratuity });
  const gross = basic + hra + special;
  const deductions = [];
  if (pf) deductions.push({ label: 'Employee PF (12%)', annual: pf });
  if (+d.ptMonthly && gross / 12 > 20000) deductions.push({ label: 'Professional Tax', annual: +d.ptMonthly * 12 });
  const takeHome = gross - deductions.reduce((s, x) => s + x.annual, 0);
  return { earnings, employer, gross, ctc: gross + pf + gratuity, deductions, takeHome };
}

function css(d) {
  const p = d.primaryColor, a = d.accentColor, dk = shade(p, -0.35), lt = shade(p, 0.92);
  return `
  @page { size: A4; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Inter, 'Noto Sans', 'Noto Sans Telugu', 'DejaVu Sans', Arial, sans-serif; color: #1f2733; font-size: 9.8pt; line-height: 1.55; background: #fff; }
  @media screen { body { background: #e9ecf1; padding: 24px 0; } .doc { box-shadow: 0 10px 40px rgba(15,30,60,.18); margin: 0 auto; min-height: 297mm; } }
  .doc { width: 210mm; background: #fff; padding: 12mm 20mm 14mm; }
  @media print { .doc { padding: 0 20mm; } }
  .lh { display: flex; align-items: center; justify-content: space-between; gap: 8mm; padding-bottom: 5mm; border-bottom: 0.6mm solid ${p}; position: relative; }
  .lh::after { content: ''; position: absolute; right: 0; bottom: -0.6mm; width: 28%; height: 0.6mm; background: ${a}; }
  .brand { display: flex; align-items: center; gap: 4mm; }
  .logo { width: 15mm; height: 15mm; border-radius: 50%; background: linear-gradient(135deg, ${p}, ${dk}); color: #fff; display: grid; place-items: center; font-weight: 800; font-size: 15pt; overflow: hidden; flex: none; }
  .logo img { width: 100%; height: 100%; object-fit: contain; background: #fff; }
  .org { font-size: 15pt; font-weight: 800; color: ${dk}; line-height: 1.15; letter-spacing: -.01em; }
  .tag { font-size: 8.5pt; color: #7a8594; }
  .contact { text-align: right; max-width: 74mm; font-size: 8.2pt; color: #5b6573; line-height: 1.5; }
  .meta { display: flex; justify-content: space-between; margin-top: 6mm; font-size: 9.5pt; }
  .meta b { color: ${dk}; }
  .to { margin-top: 6mm; }
  .to .nm { font-weight: 700; font-size: 10.5pt; }
  .to .sub { color: #4b5563; }
  .subject { margin: 5mm 0 4mm; padding: 2.6mm 4mm; background: ${lt}; border-left: 1.2mm solid ${p}; font-weight: 700; color: ${dk}; border-radius: 0 1.5mm 1.5mm 0; }
  p { margin: 0 0 3mm; text-align: justify; }
  .kv { display: grid; grid-template-columns: 42mm 1fr; border: 0.3mm solid #dfe4ea; border-radius: 2mm; overflow: hidden; margin: 2mm 0 5mm; }
  .kv div { padding: 1.4mm 3.5mm; border-bottom: 0.3mm solid #eef1f5; }
  .kv div:nth-last-child(-n+2) { border-bottom: 0; }
  .kv .k { background: #f6f8fb; color: #5b6573; font-size: 9pt; }
  .kv .v { font-weight: 600; }
  h3 { font-size: 10.5pt; color: ${dk}; margin: 5mm 0 2mm; display: flex; gap: 2.5mm; align-items: baseline; break-after: avoid; }
  h3 .n { color: ${a}; font-weight: 800; min-width: 6mm; }
  .clause { break-inside: avoid; }
  .clause p { padding-left: 8.5mm; }
  ul.docs { margin: 1mm 0 4mm 6mm; }
  ul.docs li { margin-bottom: 1mm; }
  .sign { margin-top: 6mm; break-inside: avoid; }
  .sign .sig { height: 12mm; display: flex; align-items: flex-end; }
  .sign .sig img { max-height: 15mm; max-width: 50mm; }
  .sign .nm { font-weight: 700; margin-top: 1mm; }
  .accept { margin-top: 6mm; border: 0.35mm dashed #b8c1cc; border-radius: 2.5mm; padding: 5mm 6mm; break-inside: avoid; }
  .accept h4 { font-size: 10pt; color: ${dk}; margin-bottom: 2mm; text-transform: uppercase; letter-spacing: .08em; }
  .lines { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8mm; margin-top: 10mm; }
  .lines div { border-top: 0.3mm solid #8b95a3; padding-top: 1.2mm; font-size: 8.5pt; color: #5b6573; }
  .annex { break-before: page; }
  .annex-h { font-size: 13pt; font-weight: 800; color: ${dk}; margin-bottom: 1mm; }
  .annex-s { color: #5b6573; font-size: 9pt; margin-bottom: 5mm; }
  table { width: 100%; border-collapse: collapse; font-size: 9.6pt; margin-bottom: 4mm; }
  th { background: ${p}; color: #fff; text-align: left; padding: 2.4mm 3.5mm; font-weight: 600; }
  th.r, td.r { text-align: right; font-variant-numeric: tabular-nums; }
  td { padding: 2.1mm 3.5mm; border-bottom: 0.3mm solid #eef1f5; }
  tr.sec td { background: #f6f8fb; font-weight: 700; color: ${dk}; font-size: 8.8pt; text-transform: uppercase; letter-spacing: .06em; }
  tr.tot td { font-weight: 700; border-top: 0.4mm solid #cfd6df; }
  tr.ctc td { background: ${lt}; font-weight: 800; color: ${dk}; font-size: 10.4pt; border-bottom: 0; }
  .note { font-size: 8.5pt; color: #6b7685; line-height: 1.5; }
  .note li { margin: 0 0 1mm 4mm; }`;
}

function letterhead(d) {
  const reg = [d.orgCin && `CIN: ${esc(d.orgCin)}`, d.orgGstin && `GSTIN: ${esc(d.orgGstin)}`].filter(Boolean).join(' · ');
  return `<div class="lh">
    <div class="brand"><div class="logo">${d.orgLogo ? `<img src="${d.orgLogo}">` : esc(initials(d.orgName))}</div>
      <div><div class="org">${esc(d.orgName)}</div>${d.orgTagline ? `<div class="tag">${esc(d.orgTagline)}</div>` : ''}</div></div>
    <div class="contact">${esc(d.orgAddress)}<br>${[d.orgPhone, d.orgEmail].filter(Boolean).map(esc).join(' · ')}<br>${esc(d.orgWebsite)}${reg ? `<br>${reg}` : ''}</div>
  </div>`;
}

function addressBlock(d) {
  return `<div class="meta"><div>Ref: <b>${esc(d.refNo)}</b></div><div>Date: <b>${esc(d.letterDate)}</b></div></div>
  <div class="to"><div class="sub">To,</div><div class="nm">${esc(d.salutation)} ${esc(d.candidateName)}</div>
    <div class="sub">${esc(d.candidateAddress)}${d.candidateEmail ? `<br>${esc(d.candidateEmail)}` : ''}</div></div>`;
}

function signBlock(d) {
  return `<div class="sign">For <b>${esc(d.orgName)}</b>
    <div class="sig">${d.signature ? `<img src="${d.signature}">` : ''}</div>
    <div class="nm">${esc(d.signatoryName)}</div><div class="sub" style="color:#5b6573">${esc(d.signatoryTitle)}</div></div>`;
}

function acceptBlock(d, text) {
  return `<div class="accept"><h4>Acceptance</h4><p style="margin:0">${text}</p>
    <div class="lines"><div>Signature</div><div>Name: ${esc(d.candidateName)}</div><div>Date</div></div></div>`;
}

function annexure(d, s, title) {
  const row = (r) => `<tr><td>${esc(r.label)}</td><td class="r">${inr(r.annual / 12)}</td><td class="r">${inr(r.annual)}</td></tr>`;
  const sum = (arr) => arr.reduce((t, x) => t + x.annual, 0);
  let body = `<tr class="sec"><td colspan="3">A. Earnings</td></tr>${s.earnings.map(row).join('')}
    <tr class="tot"><td>Gross Salary (A)</td><td class="r">${inr(s.gross / 12)}</td><td class="r">${inr(s.gross)}</td></tr>`;
  if (s.employer.length) body += `<tr class="sec"><td colspan="3">B. Employer Contributions</td></tr>${s.employer.map(row).join('')}
    <tr class="tot"><td>Total (B)</td><td class="r">${inr(sum(s.employer) / 12)}</td><td class="r">${inr(sum(s.employer))}</td></tr>`;
  body += `<tr class="ctc"><td>Cost to Company${s.employer.length ? ' (A + B)' : ''}</td><td class="r">${inr(s.ctc / 12)}</td><td class="r">${inr(s.ctc)}</td></tr>`;

  let take = '';
  if (d.showTakeHome && s.takeHome != null) {
    take = `<table style="margin-top:6mm"><thead><tr><th>Indicative Monthly Take-home</th><th class="r">Monthly</th><th class="r">Annual</th></tr></thead><tbody>
      <tr><td>Gross Salary</td><td class="r">${inr(s.gross / 12)}</td><td class="r">${inr(s.gross)}</td></tr>
      ${s.deductions.map((r) => `<tr><td>Less: ${esc(r.label)}</td><td class="r">− ${inr(r.annual / 12)}</td><td class="r">− ${inr(r.annual)}</td></tr>`).join('')}
      <tr class="ctc"><td>Net Take-home (before income tax)</td><td class="r">${inr(s.takeHome / 12)}</td><td class="r">${inr(s.takeHome)}</td></tr></tbody></table>`;
  }
  return `<div class="annex">
    <div class="annex-h">${title}</div>
    <div class="annex-s">Compensation structure for ${esc(d.salutation)} ${esc(d.candidateName)} · ${esc(d.designation)}${d.grade ? ` (${esc(d.grade)})` : ''} · effective ${esc(d.joiningDate)}</div>
    <table><thead><tr><th>Component</th><th class="r">Monthly</th><th class="r">Annual</th></tr></thead><tbody>${body}</tbody></table>
    <div style="margin:-1mm 0 2mm;font-size:9.2pt">Annual CTC in words: <b>Rupees ${inWords(s.ctc)} Only</b></div>
    ${take}
    <ul class="note" style="margin-top:5mm">
      <li>Income tax (TDS) will be deducted as per applicable law and the tax regime you choose.</li>
      ${d.pfEnabled ? `<li>Provident Fund as per the EPF &amp; MP Act, 1952${d.pfCapped ? ', calculated on the statutory wage ceiling of ₹15,000 per month' : ''}.</li>` : ''}
      ${d.gratuityEnabled ? '<li>Gratuity is payable as per the Payment of Gratuity Act, 1972, on completion of eligible service.</li>' : ''}
      <li>Salary details are confidential and must not be disclosed to anyone.</li>
    </ul>
  </div>`;
}

function offerLetter(d, s) {
  const docs = lines(d.joiningDocuments);
  return `${letterhead(d)}${addressBlock(d)}
  <div class="subject">Subject: Offer of Employment — ${esc(d.designation)}</div>
  <p>Dear ${esc(d.candidateName.split(' ')[0])},</p>
  <p>With reference to your application and the subsequent interviews, we are pleased to offer you the position of <b>${esc(d.designation)}</b> at <b>${esc(d.orgName)}</b>. We were impressed with your background and believe you will be a valuable addition to our team.</p>
  <div class="kv">
    <div class="k">Designation</div><div class="v">${esc(d.designation)}${d.grade ? ` (${esc(d.grade)})` : ''}</div>
    <div class="k">Department</div><div class="v">${esc(d.department)}</div>
    <div class="k">Reporting to</div><div class="v">${esc(d.reportingTo)}</div>
    <div class="k">Work location</div><div class="v">${esc(d.workLocation)}</div>
    <div class="k">Employment type</div><div class="v">${esc(d.employmentType)}</div>
    <div class="k">Date of joining</div><div class="v">${esc(d.joiningDate)}</div>
    <div class="k">Annual CTC</div><div class="v">${inr(s.ctc)} <span style="font-weight:400;color:#5b6573">(Rupees ${inWords(s.ctc)} Only)</span></div>
    <div class="k">Probation</div><div class="v">${esc(d.probationMonths)} months</div>
  </div>
  <p>The detailed break-up of your compensation is given in <b>Annexure A</b>. A formal Letter of Appointment containing the full terms and conditions of employment will be issued to you on joining.</p>
  <p>This offer is subject to satisfactory verification of your educational qualifications, previous employment and background, and to your being medically fit. Any information found to be incorrect may lead to withdrawal of this offer or termination of employment.</p>
  ${docs.length ? `<p style="margin-bottom:1mm">Please bring the following documents on your date of joining:</p><ul class="docs">${docs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  <p>This offer is valid until <b>${esc(d.offerValidTill)}</b>. Please confirm your acceptance by signing and returning a copy of this letter on or before that date, after which the offer will lapse automatically.</p>
  <p>We look forward to welcoming you to the team.</p>
  ${signBlock(d)}
  ${acceptBlock(d, `I have read and understood the terms of this offer and accept the position of <b>${esc(d.designation)}</b>. I will join on <b>${esc(d.joiningDate)}</b>.`)}
  ${annexure(d, s, 'Annexure A — Compensation Details')}`;
}

function appointmentLetter(d, s) {
  const pm = +d.probationMonths || 0;
  const clauses = [
    ['Appointment', `You are appointed as <b>${esc(d.designation)}</b>${d.grade ? ` in grade <b>${esc(d.grade)}</b>` : ''} in the <b>${esc(d.department)}</b> department with effect from <b>${esc(d.joiningDate)}</b>${d.employeeId ? `. Your Employee ID is <b>${esc(d.employeeId)}</b>` : ''}. You will report to the ${esc(d.reportingTo)} or any other person designated by the Company.`],
    ['Place of Work', `Your place of work will be <b>${esc(d.workLocation)}</b>. The Company may transfer you to any of its offices, plants, sites, departments or associate concerns in India, depending on business needs.`],
    ['Probation &amp; Confirmation', pm ? `You will be on probation for <b>${pm} months</b> from your date of joining. The Company may extend probation based on your performance. Your appointment will be confirmed in writing on satisfactory completion of probation; until such written confirmation, you will continue to be on probation.` : 'Your appointment is confirmed from your date of joining.'],
    ['Compensation', `Your annual Cost to Company will be <b>${inr(s.ctc)}</b> (Rupees ${inWords(s.ctc)} Only), as detailed in <b>Annexure A</b>. Salary is paid monthly to your bank account and is subject to statutory deductions. Revisions are at the Company's discretion based on performance and policy.`],
    ['Working Hours', `Your working hours will be ${esc(d.workingHours)}. Depending on business needs, you may be required to work in shifts, beyond normal hours or on holidays, as per Company policy and applicable law.`],
    ['Leave', `You will be entitled to ${esc(d.leavePolicy)}.`],
    ['Notice Period &amp; Separation', `During probation, either party may end employment with <b>${esc(d.noticeProbation)}</b> written notice or salary in lieu. After confirmation, the notice period is <b>${esc(d.noticeConfirmed)}</b> or salary in lieu. Any adjustment of notice against leave is at the Company's discretion. You must complete a proper handover and exit process before being relieved.`],
    ['Confidentiality', 'You shall not disclose, during or after your employment, any confidential information of the Company, including business plans, pricing, customer and supplier data, processes, formulas, designs, software, and employee information, except as required for your duties.'],
    ['Intellectual Property', 'All work, inventions, designs, software, documents and other intellectual property created by you during your employment, in connection with the Company\'s business, shall be the exclusive property of the Company.'],
    ['Exclusive Service', 'You shall devote your full time and attention to the Company\'s work and shall not take up any other employment, business or consultancy, paid or unpaid, without prior written approval from the Company.'],
    ['Conduct &amp; Policies', 'You will follow the Company\'s code of conduct, safety rules, standing orders and policies as amended from time to time, including those relating to attendance, information security, prevention of sexual harassment (POSH) and anti-bribery.'],
    ['Termination', 'The Company may terminate your employment without notice in case of misconduct, dishonesty, breach of these terms, negligence, unauthorised absence for 8 or more consecutive days, or if any information furnished by you is found to be false.'],
    ['Company Property', 'On separation, you will return all Company property in your possession, including ID card, laptop, tools, documents and data. Your full and final settlement will be processed after clearance.'],
    ['Governing Law', 'This appointment is governed by the laws of India. Courts at Hyderabad, Telangana shall have exclusive jurisdiction over any dispute.'],
    ...lines(d.extraClauses).map((t) => { const i = t.indexOf(':'); return i > 0 ? [esc(t.slice(0, i)), esc(t.slice(i + 1).trim())] : ['Additional Term', esc(t)]; }),
  ];
  return `${letterhead(d)}${addressBlock(d)}
  <div class="subject">Subject: Letter of Appointment — ${esc(d.designation)}</div>
  <p>Dear ${esc(d.candidateName.split(' ')[0])},</p>
  <p>Further to your acceptance of our offer, we are pleased to appoint you in the services of <b>${esc(d.orgName)}</b> (the "Company") on the following terms and conditions:</p>
  ${clauses.map(([h, t], i) => `<div class="clause"><h3><span class="n">${i + 1}.</span>${h}</h3><p>${t}</p></div>`).join('')}
  <p style="margin-top:5mm">This letter, together with its annexure and the Company policies referred to above, forms the entire terms of your employment and supersedes the offer letter. Please sign and return the duplicate copy of this letter as a token of your acceptance.</p>
  <p>We wish you a long and rewarding career with us.</p>
  ${signBlock(d)}
  ${acceptBlock(d, 'I have read and understood the above terms and conditions of appointment, including Annexure A, and I accept them.')}
  ${annexure(d, s, 'Annexure A — Compensation Details')}`;
}

const TYPES = { offer: { title: 'Offer Letter', fn: offerLetter }, appointment: { title: 'Appointment Letter', fn: appointmentLetter } };

function prepare(input) {
  const d = { ...LETTER_DEFAULTS, ...input };
  for (const k of ['pfEnabled', 'pfCapped', 'gratuityEnabled', 'showTakeHome']) d[k] = d[k] === true || d[k] === 'true' || d[k] === 'on';
  return d;
}

/** @param {'offer'|'appointment'} type  @param {object} data */
function renderLetterHtml(type, data) {
  const t = TYPES[type] || TYPES.offer;
  const d = prepare(data);
  const s = computeSalary(d);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${t.title} — ${esc(d.candidateName)}</title><style>${css(d)}</style></head>
  <body><div class="doc">${t.fn(d, s)}</div></body></html>`;
}

/** Puppeteer header/footer (shown on every PDF page). */
function pdfChrome(data) {
  const d = prepare(data);
  return {
    headerTemplate: `<div style="width:100%;height:3mm;margin-top:-1px;background:linear-gradient(90deg,${d.primaryColor} 72%,${d.accentColor} 72%);-webkit-print-color-adjust:exact"></div>`,
    footerTemplate: `<div style="width:100%;padding:0 20mm;font-family:Inter,Arial,sans-serif;font-size:7.5pt;color:#7a8594;display:flex;justify-content:space-between">
      <span>${esc(d.orgName)} · ${esc(d.orgAddress)}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
  };
}

module.exports = { renderLetterHtml, pdfChrome, computeSalary, inWords, LETTER_DEFAULTS, LETTER_TYPES: Object.keys(TYPES) };
