/* ---------- realistic product packs (fallback when product has no photo) ----------
   Uses the shared gradient library (#gHoney, #gGlass, …) defined once at the top of <body>. */
const art={
  honey:(c='#E08A08')=>`<svg viewBox="0 0 100 120"><ellipse cx="50" cy="112" rx="33" ry="4.5" fill="#2A170A" opacity=".25" filter="url(#fBlur2)"/>
    <path d="M24 30h52q8 0 8 8v60q0 12-12 12H28q-12 0-12-12V38q0-8 8-8z" fill="url(#gHoney)"/>
    <path d="M24 30h52q8 0 8 8v60q0 12-12 12H28q-12 0-12-12V38q0-8 8-8z" fill="${c}" opacity=".22"/>
    <path d="M17 41q33 4 66 0" stroke="#FFD878" stroke-width="2.4" fill="none" opacity=".75"/>
    <path d="M24 30h52q8 0 8 8v60q0 12-12 12H28q-12 0-12-12V38q0-8 8-8z" fill="url(#gGlass)"/>
    <path d="M21.5 46v46" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/><path d="M78.5 48v38" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>
    <rect x="22" y="57" width="56" height="33" rx="3" fill="url(#gKraft)"/><rect x="22" y="57" width="56" height="33" rx="3" fill="none" stroke="#B98B4E" stroke-width=".8"/>
    <path d="M50 61l7 4v8l-7 4-7-4v-8z" fill="#3A2210"/><path d="M50 64.5l4 2.3v4.4L50 73.5l-4-2.3v-4.4z" fill="#F4A916"/>
    <text x="50" y="83.5" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="7.4" fill="#3A2210">HexBee</text>
    <text x="50" y="88" text-anchor="middle" font-family="Manrope,sans-serif" font-weight="800" font-size="3.4" fill="#8A5A2B" letter-spacing=".6">PURE RAW HONEY</text>
    <rect x="20" y="14" width="60" height="18" rx="4" fill="url(#gLid)"/>
    <path d="M25 18v10M31 18v10M37 18v10M43 18v10M49 18v10M55 18v10M61 18v10M67 18v10M73 18v10" stroke="#000" stroke-opacity=".2" stroke-width="1.2"/>
    <rect x="22" y="15.5" width="56" height="2.6" rx="1.3" fill="#fff" opacity=".28"/>
    <path d="M66 31q3.4 0 3.4 5v8q0 4.6-2.8 4.6T64 44v-8q0-5 2-5z" fill="url(#gHoneyV)"/><circle cx="66.2" cy="36" r=".9" fill="#fff" opacity=".7"/></svg>`,
  ghee:(c='#F2CD5C')=>`<svg viewBox="0 0 100 120"><ellipse cx="50" cy="112" rx="36" ry="4.5" fill="#2A170A" opacity=".25" filter="url(#fBlur2)"/>
    <path d="M19 34h62q7 0 7 7v57q0 12-12 12H24q-12 0-12-12V41q0-7 7-7z" fill="url(#gGhee)"/>
    <path d="M19 34h62q7 0 7 7v57q0 12-12 12H24q-12 0-12-12V41q0-7 7-7z" fill="${c}" opacity=".25"/>
    <path d="M19 34h62q7 0 7 7v57q0 12-12 12H24q-12 0-12-12V41q0-7 7-7z" fill="url(#pGrain)"/>
    <path d="M19 34h62q7 0 7 7v57q0 12-12 12H24q-12 0-12-12V41q0-7 7-7z" fill="url(#gGlass)"/>
    <path d="M17 46v48" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/><path d="M83 48v40" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>
    <rect x="18" y="56" width="64" height="34" rx="3" fill="#FFF8E7"/><rect x="20" y="58" width="60" height="30" rx="2" fill="none" stroke="#B7472A" stroke-width="1"/>
    <text x="50" y="70" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="9.5" fill="#B7472A">A2 GHEE</text>
    <text x="50" y="77" text-anchor="middle" font-family="Manrope,sans-serif" font-weight="800" font-size="3.6" fill="#6B3F1D" letter-spacing=".5">BILONA · GIR COW</text>
    <path d="M50 79.5l3.5 2v4L50 87.5l-3.5-2v-4z" fill="#3A2210"/>
    <rect x="15" y="16" width="70" height="20" rx="4" fill="url(#gRedLid)"/>
    <path d="M20 20v12M27 20v12M34 20v12M41 20v12M48 20v12M55 20v12M62 20v12M69 20v12M76 20v12" stroke="#000" stroke-opacity=".18" stroke-width="1.2"/>
    <rect x="17" y="17.5" width="66" height="2.8" rx="1.4" fill="#fff" opacity=".3"/><rect x="14" y="33" width="72" height="3.4" rx="1.4" fill="url(#gBrass)"/></svg>`,
  oil:(c='#D9A520')=>`<svg viewBox="0 0 100 120"><ellipse cx="50" cy="113" rx="26" ry="4" fill="#2A170A" opacity=".25" filter="url(#fBlur2)"/>
    <path d="M42 18h16v11q16 7 16 24v48q0 10-10 10H36q-10 0-10-10V53q0-17 16-24z" fill="#FFF6DE" opacity=".55"/>
    <path d="M28 44q22 4 44 0v57q0 10-10 10H38q-10 0-10-10z" fill="url(#gOil)"/>
    <path d="M28 44q22 4 44 0v57q0 10-10 10H38q-10 0-10-10z" fill="${c}" opacity=".3"/>
    <path d="M28 44q22 4 44 0" stroke="#FCE59A" stroke-width="1.6" fill="none" opacity=".8"/>
    <path d="M42 18h16v11q16 7 16 24v48q0 10-10 10H36q-10 0-10-10V53q0-17 16-24z" fill="url(#gGlass)"/>
    <path d="M42 18h16v11q16 7 16 24v48q0 10-10 10H36q-10 0-10-10V53q0-17 16-24z" fill="none" stroke="#D9C7A4" stroke-width=".8"/>
    <path d="M30.5 54v42" stroke="#fff" stroke-width="3.6" stroke-linecap="round" opacity=".55"/><path d="M45 21v8" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".5"/>
    <rect x="29" y="62" width="42" height="30" rx="3" fill="url(#gKraft)"/><rect x="29" y="62" width="42" height="30" rx="3" fill="none" stroke="#B98B4E" stroke-width=".8"/>
    <path d="M50 65q7 5 0 13-7-8 0-13z" fill="#4E7A2A"/><path d="M50 66v11" stroke="#2F5A1A" stroke-width=".6"/>
    <text x="50" y="84.5" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="800" font-size="5.6" fill="#3A2210">HexBee</text>
    <text x="50" y="89" text-anchor="middle" font-family="Manrope,sans-serif" font-weight="800" font-size="3" fill="#8A5A2B" letter-spacing=".5">WOOD-PRESSED</text>
    <path d="M41 30q9 4 18 0" stroke="#C9A46A" stroke-width="2" fill="none"/><path d="M58 31l6 9" stroke="#C9A46A" stroke-width="1.2"/><rect x="61" y="38" width="9" height="7" rx="1" fill="url(#gKraft)" transform="rotate(14 65 41)"/>
    <rect x="40" y="5" width="20" height="15" rx="3" fill="url(#gCap)"/><path d="M44 8v9M48 8v9M52 8v9M56 8v9" stroke="#000" stroke-opacity=".2" stroke-width="1"/><rect x="41.5" y="6" width="17" height="2" rx="1" fill="#fff" opacity=".3"/></svg>`
};
