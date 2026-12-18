// @ts-nocheck
/* eslint-disable — copied from reference/hexbee/hexbee-store.html Film scene builders */
const SK='#B9784A';
/* ---- animation helpers (SMIL) ---- */
const rot=(a,b,cx,cy,d)=>`<animateTransform attributeName="transform" type="rotate" values="${a} ${cx} ${cy};${b} ${cx} ${cy};${a} ${cx} ${cy}" dur="${d}s" repeatCount="indefinite"/>`;
const spin=(cx,cy,d)=>`<animateTransform attributeName="transform" type="rotate" values="0 ${cx} ${cy};360 ${cx} ${cy}" dur="${d}s" repeatCount="indefinite"/>`;
const tr=(a,b,d)=>`<animateTransform attributeName="transform" type="translate" values="${a};${b};${a}" dur="${d}s" repeatCount="indefinite"/>`;
const kt=(dl,T)=>dl?`0;${(dl/T).toFixed(3)};1`:'0;1';
const seq=(type,a,b,d,dl=0)=>{const T=dl+d;return `<animateTransform attributeName="transform" type="${type}" values="${dl?a+';':''}${a};${b}" keyTimes="${kt(dl,T)}" dur="${T}s" begin="indefinite" fill="freeze"/>`};
const mv=(p,d,dl=0)=>{const T=dl+d;return `<animateMotion path="${p}" keyPoints="${dl?'0;0;1':'0;1'}" keyTimes="${kt(dl,T)}" calcMode="linear" dur="${T}s" begin="indefinite" fill="freeze"/>`};
const morph=(attr,a,b,d,dl=0)=>{const T=dl+d;return `<animate attributeName="${attr}" values="${dl?a+';':''}${a};${b}" keyTimes="${kt(dl,T)}" dur="${T}s" begin="indefinite" fill="freeze"/>`};
const loop=(p,d)=>`<animateMotion path="${p}" dur="${d}s" repeatCount="indefinite"/>`;
let seed=7;const rnd=()=>(seed=(seed*9301+49297)%233280)/233280;

/* ---- scenery parts ---- */
const sky=(k,a,b)=>`<defs><linearGradient id="sk${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="450" fill="url(#sk${k})"/>`;
const hills=(h1,h2,g)=>`<path d="M0 300Q130 225 270 282T540 268T800 258V450H0Z" fill="${h1}"/><path d="M0 335Q200 292 400 322T800 312V450H0Z" fill="${h2}"/><path d="M0 362Q400 342 800 360V450H0Z" fill="${g}"/>`;
const sun=(x,y,r)=>{let ry='';for(let i=0;i<12;i++){const a=i*Math.PI/6;ry+=`<path d="M${(x+Math.cos(a)*(r+8)).toFixed(1)} ${(y+Math.sin(a)*(r+8)).toFixed(1)}L${(x+Math.cos(a)*(r+20)).toFixed(1)} ${(y+Math.sin(a)*(r+20)).toFixed(1)}"/>`}
  return `<g class="rays" stroke="#FFD24A" stroke-width="4" stroke-linecap="round" opacity=".8">${ry}</g><circle cx="${x}" cy="${y}" r="${r}" fill="#FFD24A"/><circle cx="${x}" cy="${y}" r="${r*.72}" fill="#FFE58A"/>`};
const cloud=(x,y,s,d)=>`<g class="drift" style="animation-duration:${d}s"><g transform="translate(${x} ${y}) scale(${s})" fill="#fff" opacity=".92"><ellipse rx="40" ry="14"/><ellipse cx="-14" cy="-8" rx="20" ry="14"/><ellipse cx="14" cy="-12" rx="22" ry="16"/></g></g>`;
const birds=()=>`<g class="birds" stroke="#3A2210" stroke-width="2" fill="none" stroke-linecap="round"><path d="M300 70q6-6 12 0q6-6 12 0"/><path d="M330 92q5-5 10 0q5-5 10 0"/><path d="M276 98q4-4 8 0q4-4 8 0"/></g>`;
const tree=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><rect x="-6" y="-70" width="12" height="70" fill="#7A4A22"/><g class="sway" style="animation-duration:5s"><circle cy="-92" r="34" fill="#5E9E3A"/><circle cx="-24" cy="-70" r="24" fill="#4E8A30"/><circle cx="24" cy="-72" r="26" fill="#6AAE44"/></g></g>`;
const meadow=(n=30,y0=370,h=70)=>{seed=11;const cols=['#FFD23F','#FFFFFF','#E58FD3','#FF8A5B'];let s='';for(let i=0;i<n;i++){const x=Math.round(rnd()*820-10),y=Math.round(y0+rnd()*h),c=cols[i%4],r=2.5+(i%3);s+=`<path d="M${x} ${y}v10" stroke="#5E8E33" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x}" cy="${y}" r="${(r*.4).toFixed(1)}" fill="#F4A916"/>`}return s};
const sunflower=(x,y,s=1,dl=0)=>{let p='';for(let i=0;i<12;i++)p+=`<ellipse cy="-19" rx="6.5" ry="12" fill="${i%2?'#FFC21A':'#FFB000'}" transform="rotate(${i*30})"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="sway" style="animation-delay:-${dl}s"><path d="M0 0Q-5-50 0-100" stroke="#4E7A2A" stroke-width="5" fill="none"/><path d="M-1-40q-24-10-30 6 18 4 30-6z" fill="#5E8E33"/><path d="M0-64q24-10 30 6-18 4-30-6z" fill="#5E8E33"/><g transform="translate(0 -104)">${p}<circle r="13" fill="#6B3F1D"/><circle r="8" fill="#4A2A12"/></g></g></g>`};
const spark=(x,y,dl)=>`<g class="spark" style="animation-delay:${dl}s"><path d="M${x} ${y-16}l4 11 11 4-11 4-4 11-4-11-11-4 11-4z" fill="#FFF3B0"/><circle cx="${x+12}" cy="${y-10}" r="2.5" fill="#FFE07A"/><circle cx="${x-12}" cy="${y+8}" r="2" fill="#FFE07A"/></g>`;
const bee=(s=1)=>`<g transform="scale(${s})"><ellipse class="wing" cx="-3" cy="-9" rx="7" ry="9" fill="#fff" opacity=".85"/><ellipse class="wing" cx="5" cy="-8" rx="6" ry="8" fill="#fff" opacity=".7"/><ellipse rx="13" ry="9" fill="#F4A916"/><path d="M-6 -8v16M0 -9v18M6 -8v16" stroke="#3A2210" stroke-width="3"/><circle cx="13" cy="-1" r="4.5" fill="#3A2210"/><path d="M-13 0h-5" stroke="#3A2210" stroke-width="2"/></g>`;
const butterfly=(c='#FF8FB1')=>`<g><path class="bw1" d="M0 0q-10-12-14-2 4 8 14 2z" fill="${c}"/><path class="bw2" d="M0 0q10-12 14-2-4 8-14 2z" fill="${c}"/><path d="M0-4v8" stroke="#3A2210" stroke-width="2"/></g>`;
const hive=(x,y,s=1,open)=>`<g transform="translate(${x} ${y}) scale(${s})"><rect x="-52" y="-22" width="8" height="22" fill="#5A3A1E"/><rect x="44" y="-22" width="8" height="22" fill="#5A3A1E"/><rect x="-64" y="-28" width="128" height="7" fill="#8A5A2E"/><rect x="-60" y="-120" width="120" height="94" rx="5" fill="#D39A57"/><rect x="-60" y="-74" width="120" height="5" fill="#A8743E"/><path d="M-60 -108h120M-60 -58h120" stroke="#C08848" stroke-width="2"/><rect x="-24" y="-38" width="48" height="7" rx="3.5" fill="#2A170A"/>${open?`<rect x="-60" y="-124" width="120" height="6" fill="#B98240"/>`:`<rect x="-66" y="-134" width="132" height="16" rx="4" fill="#7A4A22"/><path d="M-72 -133L0 -150 72 -133Z" fill="#5E3A1A"/>`}</g>`;
const fence=(x0,x1,y)=>{let s='';for(let x=x0;x<=x1;x+=42)s+=`<rect x="${x}" y="${y-44}" width="7" height="46" rx="2" fill="#9C6A3E"/>`;return `<path d="M${x0} ${y-34}H${x1+7}M${x0} ${y-16}H${x1+7}" stroke="#B9824E" stroke-width="5"/>${s}`};
const room=(k,a,b,f,fy=372)=>`<defs><linearGradient id="rm${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="800" height="450" fill="url(#rm${k})"/><rect y="${fy}" width="800" height="${450-fy}" fill="${f}"/><path d="M0 ${fy}H800" stroke="rgba(58,34,16,.25)" stroke-width="3"/>`;
const win=(x,y,w,h)=>`<rect x="${x-8}" y="${y-8}" width="${w+16}" height="${h+16}" rx="6" fill="#8A5A2E"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#BFE6FF"/><circle cx="${x+w*.72}" cy="${y+h*.32}" r="${h*.14}" fill="#FFD24A"/><path d="M${x} ${y+h*.72}Q${x+w*.35} ${y+h*.45} ${x+w*.7} ${y+h*.66}T${x+w} ${y+h*.6}V${y+h}H${x}Z" fill="#8DBE5C"/><path d="M${x+w/2} ${y}V${y+h}M${x} ${y+h/2}H${x+w}" stroke="#8A5A2E" stroke-width="5"/>`;
const tag=(x,y,t)=>`<g><rect x="${x}" y="${y}" width="${t.length*7+22}" height="26" rx="13" fill="#3A2210"/><text x="${x+11}" y="${y+17.5}" font-size="11.5" font-weight="800" fill="#F4A916" font-family="Manrope,sans-serif">${t}</text></g>`;
const pot=(cx,top,w,fill='#B5562A')=>{const h=w*.2;return `<path d="M${cx-w*.5} ${top}Q${cx-w*.98} ${top+w*.14} ${cx-w*.9} ${top+w*.5}Q${cx-w*.8} ${top+w*.92} ${cx} ${top+w*.92}Q${cx+w*.8} ${top+w*.92} ${cx+w*.9} ${top+w*.5}Q${cx+w*.98} ${top+w*.14} ${cx+w*.5} ${top}Z" fill="${fill}"/><path d="M${cx-w*.82} ${top+w*.4}Q${cx} ${top+w*.56} ${cx+w*.82} ${top+w*.4}" stroke="#E9D7B8" stroke-width="3" fill="none"/><ellipse cx="${cx}" cy="${top}" rx="${w*.54}" ry="${h*.6}" fill="#7A3416"/>`};

/* ---- characters ---- */
function cow(x,y,s,o={}){
  const C=Object.assign({body:'#A8552A',dark:'#7A3A1B',head:'#B45E30',patch:'#F4E9DA',neck:'#96481F'},o.c||{});
  const f=o.flip?-1:1;
  const sw=(hx,ph)=>o.walk?`<animateTransform attributeName="transform" type="rotate" values="${ph?-16:16} ${hx} 100;${ph?16:-16} ${hx} 100;${ph?-16:16} ${hx} 100" dur=".8s" ${o.walkN?`repeatCount="${o.walkN}" begin="indefinite"`:'repeatCount="indefinite"'}/>`:'';
  const leg=(lx,fill,ph,far)=>`<g>${sw(lx+6,ph)}<rect x="${lx}" y="100" width="${far?11:12}" height="${far?52:54}" rx="5" fill="${fill}"/><rect x="${lx}" y="${far?146:148}" width="${far?11:12}" height="7" rx="2" fill="#2A170A"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${f*s} ${s})"><g transform="translate(-128 -156)">
  <g>${rot(-4,20,44,66,2.6)}<path d="M44 66q-14 22-10 54" stroke="${C.dark}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M33 116q-6 10-1 18 8-4 5-18z" fill="#2A170A"/></g>
  ${leg(66,C.dark,1,1)}${leg(162,C.dark,0,1)}
  <path d="M44 72q0-22 30-22h70q8-14 20-10 12 4 12 20v38q0 14-14 14H62q-18 0-18-16z" fill="${C.body}"/>
  <path d="M144 50q8-14 20-10 12 4 12 20z" fill="${C.neck}"/>
  ${C.patch?`<path d="M86 54q16-4 24 6t-4 22-24-2 4-26z" fill="${C.patch}"/><path d="M50 78q10-6 14 6t-6 14-10-6z" fill="${C.patch}"/>`:''}
  <path d="M62 104h96q-8 9-48 9t-48-9z" fill="${C.dark}" opacity=".45"/>
  ${o.udder===false?'':`<ellipse cx="96" cy="114" rx="13" ry="7" fill="#E9A99A"/><path d="M89 119v6M96 120v7M103 119v6" stroke="#D98C7C" stroke-width="3" stroke-linecap="round"/>`}
  ${leg(50,C.body,0,0)}${leg(146,C.body,1,0)}
  <g>${o.graze===false?'':rot(0,o.gz||16,172,60,o.gd||4.5)}
   <path d="M162 54q24-6 32 10l-6 32q-14 16-30 4z" fill="${C.body}"/>
   <path d="M166 90q8 26 22 6z" fill="${C.neck}"/>
   <path d="M192 50q-4-15-17-17" stroke="#EDE1CB" stroke-width="5" fill="none" stroke-linecap="round"/>
   <path d="M184 52q16-6 24 8l8 26q2 10-8 12-10 2-14-8l-12-26z" fill="${C.head}"/>
   ${C.patch?`<path d="M199 58q7 4 9 19-7-2-11-12z" fill="${C.patch}"/>`:''}
   <ellipse cx="210" cy="94" rx="8.5" ry="6.5" fill="#5A3A2A"/><circle cx="207" cy="93" r="1.4" fill="#1C0F06"/>
   <ellipse cx="194" cy="64" rx="2.8" ry="2.1" fill="#1C0F06"/><circle cx="195" cy="63.3" r=".8" fill="#fff"/>
   <g>${rot(0,-14,184,58,3.2)}<path d="M184 58q-17 2-21 24 11 0 23-15z" fill="${C.dark}"/></g>
   ${o.chew===false?'':`<g>${rot(-6,8,212,99,.5)}<path d="M214 99l12 4M213 101l9 9M212 98l13-2" stroke="#5E8E33" stroke-width="2.4" stroke-linecap="round"/></g>`}
   ${o.yoke?`<rect x="160" y="36" width="10" height="40" rx="3" fill="#6B3F1D"/><path d="M178 92q6 14 14 6" stroke="#B7472A" stroke-width="3" fill="none"/><circle cx="186" cy="104" r="5" fill="#E0B23A"/>`:''}
  </g></g></g>`;
}
const arm=(pts,c='#E8B04A',hand=SK,anim='')=>{const d='M'+pts.map(p=>p.join(' ')).join('L');const h=pts[pts.length-1];return `<g>${anim}<path d="${d}" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${h[0]}" cy="${h[1]}" r="4.6" fill="${hand}"/></g>`};
function farmer(x,y,s,arms='',o={}){
  const f=o.flip?-1:1,sh=o.shirt||'#E8B04A',tb=o.turban||'#FFFFFF';
  const head=`<rect x="-5" y="-122" width="10" height="10" fill="${SK}"/><circle cy="-134" r="14" fill="${SK}"/><path d="M12 -136l6 5-6 1z" fill="${SK}"/><circle cx="6" cy="-137" r="1.7" fill="#1C0F06"/>`;
  let body,top;
  if(o.woman){
    body=`<rect x="-14" y="-6" width="12" height="6" rx="2" fill="#4A2E1E"/><rect x="2" y="-6" width="12" height="6" rx="2" fill="#4A2E1E"/><path d="M-18 -92h36l9 87h-54z" fill="${sh}"/><path d="M-4 -88l-4 80M6 -88l6 80" stroke="rgba(0,0,0,.12)" stroke-width="2"/><path d="M-22 -12h48" stroke="${o.border||'#F4A916'}" stroke-width="4"/><path d="M-20 -112q20-9 40 0l1 22h-42z" fill="${o.blouse||'#7A2E5A'}"/><path d="M-20 -112q34 6 28 64l-12-3q4-38-16-61z" fill="${sh}"/>`;
    top=`<path d="M-14 -136q14-20 28-2-14-8-28 2z" fill="#1C0F06"/><circle cx="-14" cy="-131" r="7" fill="#1C0F06"/><circle cx="8" cy="-143" r="1.6" fill="#C8371D"/>`;
  }else{
    body=`<rect x="-12" y="-48" width="9" height="46" rx="4" fill="${SK}"/><rect x="3" y="-48" width="9" height="46" rx="4" fill="${SK}"/><rect x="-15" y="-5" width="14" height="5" rx="2" fill="#4A2E1E"/><rect x="2" y="-5" width="14" height="5" rx="2" fill="#4A2E1E"/><path d="M-19 -92h38l7 50h-52z" fill="#F4EEE2"/><path d="M0 -88v42" stroke="#DCD1BC" stroke-width="2"/><path d="M-22 -114q22-10 44 0l3 36h-50z" fill="${sh}"/><path d="M-18 -112l34 28" stroke="#B7472A" stroke-width="5" stroke-linecap="round"/>`;
    top=`<path d="M1 -127q6 4 12 0" stroke="#2A170A" stroke-width="3" fill="none" stroke-linecap="round"/>`+(o.veil
      ?`<path d="M-13 -142q13-24 26 0z" fill="#F2E6C9"/><ellipse cy="-142" rx="27" ry="6" fill="#EADBB8"/><path d="M-21 -141l4 27h34l4-27z" fill="#333" opacity=".28"/>`
      :`<path d="M-15 -139q1-16 15-16t15 16q-15-5-30 0z" fill="${tb}"/><path d="M-15 -140q-3 6 0 10" stroke="${tb}" stroke-width="4" stroke-linecap="round" fill="none"/>`);
  }
  return `<g transform="translate(${x} ${y}) scale(${f*s} ${s})">${o.backArm||''}${body}${head}${top}${arms}${o.extra||''}</g>`;
}
function farmerSit(x,y,s,arms='',o={}){
  const sh=o.shirt||'#E8B04A',tb=o.turban||'#fff';
  return `<g transform="translate(${x} ${y}) scale(${s})">${o.backArm||''}
  <path d="M-2 -26L24 -31L25 -4" stroke="#A86C42" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M-8 -28L14 -36L16 -4" stroke="${SK}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="10" y="-5" width="14" height="5" rx="2" fill="#4A2E1E"/><rect x="19" y="-5" width="14" height="5" rx="2" fill="#4A2E1E"/>
  <path d="M-26 -62h30l20 24-4 10h-46z" fill="#F4EEE2"/>
  <path d="M-26 -100q20-8 36 2l4 40h-44z" fill="${sh}"/><path d="M-22 -98l30 26" stroke="#B7472A" stroke-width="5" stroke-linecap="round"/>
  <g transform="translate(2 14)"><rect x="-5" y="-122" width="10" height="10" fill="${SK}"/><circle cy="-134" r="14" fill="${SK}"/><path d="M12 -136l6 5-6 1z" fill="${SK}"/><circle cx="6" cy="-137" r="1.7" fill="#1C0F06"/><path d="M1 -127q6 4 12 0" stroke="#2A170A" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-15 -139q1-16 15-16t15 16q-15-5-30 0z" fill="${tb}"/></g>
  ${arms}</g>`;
}

/* ---- packing line (shared by all three chapters) ---- */
function pkItem(kind,i,k){
  const id=`pk${k}_${i}`,dl=`animation-delay:-${i}s`;
  const S={
    honey:{body:'M4 10h42q4 0 4 4v38q0 8-8 8H8q-8 0-8-8V14q0-4 4-4z',fill:'#E8960E',hl:7,lid:'<rect x="1" y="0" width="48" height="11" rx="3" fill="#6B3F1D"/>',label:'<path d="M25 26l9 5v10l-9 5-9-5V31z" fill="#3A2210"/><text x="25" y="39.5" text-anchor="middle" font-size="6.5" font-weight="800" fill="#F4A916" font-family="Manrope,sans-serif">HB</text>'},
    ghee:{body:'M2 12h46q2 0 2 2v40q0 6-6 6H6q-6 0-6-6V14q0-2 2-2z',fill:'#F2C94C',hl:6,lid:'<rect x="-1" y="1" width="52" height="12" rx="3" fill="#B7472A"/>',label:'<rect x="4" y="28" width="42" height="16" rx="2" fill="#FFF7E0"/><text x="25" y="39.5" text-anchor="middle" font-size="8" font-weight="800" fill="#6B3F1D" font-family="Manrope,sans-serif">GHEE</text>'},
    oil:{body:'M20 4h10v8q11 5 11 16v26q0 6-6 6H15q-6 0-6-6V28q0-11 11-16z',fill:'#D9A520',hl:14,lid:'<rect x="18" y="-4" width="14" height="9" rx="2" fill="#4E7A2A"/>',label:'<rect x="11" y="32" width="28" height="16" rx="2" fill="#FFF7E0"/><path d="M25 35q5 4 0 10-5-6 0-10z" fill="#4E7A2A"/>'}
  }[kind];
  return `<g class="pk-move" style="${dl}"><g transform="translate(140 292)">
    <clipPath id="${id}"><path d="${S.body}"/></clipPath>
    <path d="${S.body}" fill="#FFF8EC" opacity=".8"/>
    <g clip-path="url(#${id})"><rect class="pk-fill" style="${dl}" x="-4" y="0" width="58" height="62" fill="${S.fill}"/></g>
    <path d="${S.body}" fill="none" stroke="#D9C7A4" stroke-width="1.5"/>
    <path d="M${S.hl} 22v26" stroke="#fff" stroke-width="3" opacity=".55" stroke-linecap="round"/>
    <g class="pk-label" style="${dl}">${S.label}</g><g class="pk-lid" style="${dl}">${S.lid}</g>
  </g></g>`;
}
function pack(kind,k){
  const col={honey:'#E8960E',ghee:'#F2C94C',oil:'#D9A520'}[kind];
  let src='',tg='';
  if(kind==='honey'){
    src=`<rect x="314" y="222" width="10" height="34" fill="#8C8F96"/><rect x="406" y="222" width="10" height="34" fill="#8C8F96"/>
      <rect x="300" y="104" width="130" height="122" rx="16" fill="#C7CBD2"/><ellipse cx="365" cy="104" rx="65" ry="12" fill="#E3E6EA"/>
      <circle cx="365" cy="166" r="38" fill="#2E3338"/><g>${spin(365,166,1.1)}<rect x="345" y="138" width="40" height="56" rx="3" fill="#F2A81C" stroke="#C46A05" stroke-width="3"/><path d="M349 152h32M349 166h32M349 180h32" stroke="#C46A05" stroke-width="2"/></g>
      <circle cx="365" cy="166" r="38" fill="none" stroke="#9AA0A8" stroke-width="5"/>
      <path d="M342 226h46l-16 12h-14z" fill="#9AA0A8"/><rect x="359" y="236" width="12" height="8" rx="2" fill="#6E7178"/>`;
    tg=tag(140,160,'COLD SPIN · NO HEAT');
  }else if(kind==='ghee'){
    src=`<rect x="160" y="246" width="120" height="9" rx="4" fill="#6B3F1D" transform="rotate(-5 220 250)"/><rect x="160" y="246" width="120" height="9" rx="4" fill="#8B5A2B" transform="rotate(5 220 250)"/>
      <g fill="#F28C28"><path class="f-flame" d="M195 248q-9-16 0-26 9 10 0 26z"/><path class="f-flame" style="animation-delay:.12s" d="M220 250q-12-22 0-34 12 12 0 34z"/><path class="f-flame" style="animation-delay:.24s" d="M245 248q-9-16 0-26 9 10 0 26z"/></g>
      <path d="M158 200h124q-6 30-62 30t-62-30z" fill="#2F2A26"/><ellipse cx="220" cy="200" rx="64" ry="9" fill="#3E3732"/><ellipse cx="220" cy="201" rx="57" ry="6.5" fill="#F2BE2E"/>
      <g fill="#fff" opacity=".7"><circle class="f-steam" cx="200" cy="186" r="8"/><circle class="f-steam" style="animation-delay:.9s" cx="222" cy="182" r="10"/><circle class="f-steam" style="animation-delay:1.8s" cx="242" cy="186" r="7"/></g>
      <path d="M310 122h110l-6 98q-2 8-10 8h-78q-8 0-10-8z" fill="#C99A3B"/><path d="M314 150h102M316 196h98" stroke="#A47A22" stroke-width="3"/>
      <ellipse cx="365" cy="122" rx="55" ry="9" fill="#E8C56A"/><ellipse cx="365" cy="123" rx="47" ry="6" fill="#F2C94C"/>
      <rect x="359" y="228" width="12" height="14" rx="2" fill="#8C6420"/>`;
    tg=tag(140,148,'WOOD-FIRE · SLOW COOKED');
  }else{
    src=`<rect x="314" y="222" width="10" height="34" fill="#8C8F96"/><rect x="406" y="222" width="10" height="34" fill="#8C8F96"/>
      <clipPath id="tk${k}"><path d="M300 100h130v116q0 10-10 10H310q-10 0-10-10z"/></clipPath>
      <path d="M300 100h130v116q0 10-10 10H310q-10 0-10-10z" fill="#F7F1E2" opacity=".85"/>
      <g clip-path="url(#tk${k})"><rect x="300" y="122" width="130" height="80" fill="#E3B52F" opacity=".9"/><rect x="300" y="200" width="130" height="30" fill="#8A5A2B" opacity=".85"/>
      <g fill="#FFF3B0"><circle class="f-bub" cx="330" cy="180" r="2.5"/><circle class="f-bub" style="animation-delay:.6s" cx="380" cy="170" r="2"/><circle class="f-bub" style="animation-delay:1.2s" cx="405" cy="186" r="2.4"/></g></g>
      <path d="M300 100h130v116q0 10-10 10H310q-10 0-10-10z" fill="none" stroke="#B9AE96" stroke-width="3"/>
      <rect x="294" y="92" width="142" height="12" rx="4" fill="#8C8F96"/>
      <path d="M340 226h50l-16 12h-18z" fill="#F4EEE2" stroke="#D8CDB4" stroke-dasharray="3 3"/><rect x="359" y="236" width="12" height="8" rx="2" fill="#6E7178"/>`;
    tg=tag(140,160,'SETTLED · UNREFINED');
  }
  let rollers='';for(let x=124;x<=648;x+=40)rollers+=`<circle cx="${x}" cy="360" r="4.5" fill="#2E241C"/>`;
  return `${room(k,'#F7E7C9','#EBCB98','#B8875A')}<g transform="translate(-22 0)">${win(590,64,140,96)}
   <path d="M120 380h540" stroke="#9C6A3E" stroke-width="2" opacity=".4"/>
   ${src}${tg}
   <rect class="pk-stream" x="362.5" y="244" width="5" height="48" rx="2.5" fill="${col}"/>
   <rect x="140" y="368" width="10" height="60" fill="#6B5646"/><rect x="380" y="368" width="10" height="60" fill="#6B5646"/><rect x="610" y="368" width="10" height="60" fill="#6B5646"/>
   <rect x="110" y="352" width="545" height="16" rx="8" fill="#4A3A2E"/><path d="M118 354H648" stroke="#8B7563" stroke-width="3" class="belt"/>${rollers}
   <rect x="424" y="186" width="26" height="52" rx="6" fill="#8C8F96"/><text x="437" y="216" text-anchor="middle" font-size="7" font-weight="800" fill="#fff" font-family="Manrope,sans-serif">CAP</text><g class="capper"><rect x="431" y="238" width="12" height="20" fill="#6E7178"/></g>
   <g><path d="M502 268v-30" stroke="#8C8F96" stroke-width="6"/><g>${spin(502,232,2)}<circle cx="502" cy="232" r="18" fill="#FFF7E0" stroke="#B7472A" stroke-width="5"/><path d="M502 214v36M484 232h36" stroke="#F4A916" stroke-width="2"/></g></g>
   <path d="M638 300l-20-22h28zM714 300l20-22h-28z" fill="#A06C3B"/><rect x="636" y="300" width="80" height="66" fill="#A87140"/>
   ${[0,1,2,3].map(i=>pkItem(kind,i,k)).join('')}
   <path d="M630 322H722L716 382H636Z" fill="#C98F55"/><path d="M676 334l10 6v12l-10 6-10-6v-12z" fill="#3A2210"/><text x="676" y="374" text-anchor="middle" font-size="9" font-weight="800" fill="#3A2210" font-family="Manrope,sans-serif">HexBee</text>
   <g transform="translate(30 0)"><rect x="110" y="100" width="188" height="36" rx="18" fill="#fff" opacity=".95"/><circle cx="130" cy="118" r="6" fill="#2F8F46"/><text id="cnt${k}" x="142" y="122.5" font-size="12.5" font-weight="800" fill="#3A2210" font-family="Manrope,sans-serif">Packed today: 1,248</text></g></g>`;
}
const counter=(el,k)=>{let n=1248+Math.floor(Math.random()*40);const t=el.querySelector('#cnt'+k);const iv=setInterval(()=>{if(t){n++;t.textContent='Packed today: '+n.toLocaleString('en-IN')}},1000);return()=>clearInterval(iv)};

/* ================= SCENES ================= */
const SCENES=[
 /* ---------- HONEY ---------- */
 {ch:0,t:'Bees visit wild flowers',te:'పువ్వుల మకరందం',d:'Our bees forage sunflower, mustard & forest blooms — real nectar, never sugar syrup.',
  svg:k=>`${sky(k,'#BDE5FF','#FFF6DA')}${sun(655,85,30)}${cloud(170,70,1,9)}${cloud(470,52,.8,12)}${hills('#B5D98A','#98C766','#86B850')}
   ${tree(78,348,1.1)}${tree(735,342,1)}${meadow(34)}
   ${sunflower(190,404,1.15,0)}${sunflower(285,408,1,.8)}${sunflower(375,402,1.2,1.6)}${sunflower(520,408,.95,.4)}${sunflower(612,404,1.1,1.2)}
   ${spark(190,285,1)}${spark(285,304,1.9)}${spark(375,277,2.8)}
   <g>${loop('M520 300c30-40 70-10 90 10s-40 40-90-10z',3)}${bee(.75)}</g>
   <g>${loop('M610 280c-30-30-60 0-80 10s40 30 80-10z',2.6)}${bee(.65)}</g>
   <g>${mv('M70 130C130 160 170 240 190 280S250 280 285 300S340 255 375 272S560 150 760 110',4.2)}${bee(1.35)}</g>`},
 {ch:0,t:'Nectar flies home to the hive',te:'తేనెపెట్టెలోకి',d:'Inside wooden hive boxes, bees turn nectar into honey and seal each cell with wax.',
  svg:k=>{const pts=[];for(let r=0;r<8;r++)for(let c=0;c<9;c++)pts.push([214+c*27.7+(r%2)*13.85,64+r*24]);
   const hex=(cx,cy,r)=>Array.from({length:6},(_,i)=>{const a=Math.PI/3*i+Math.PI/6;return `${(cx+r*Math.cos(a)).toFixed(1)},${(cy+r*Math.sin(a)).toFixed(1)}`}).join(' ');
   return `${sky(k,'#C6E9FF','#FFF4D6')}${sun(690,70,26)}${cloud(560,60,.8,10)}${hills('#B5D98A','#98C766','#86B850')}${meadow(26)}
   ${sunflower(140,410,1.1,0)}${sunflower(215,414,.95,1)}
   ${hive(580,408,1.35)}
   <path d="M418 200L540 318" stroke="#fff" stroke-width="3" stroke-dasharray="4 7" opacity=".9"/>
   <clipPath id="bub${k}"><circle cx="330" cy="150" r="92"/></clipPath>
   <circle cx="330" cy="150" r="98" fill="#fff"/>
   <g clip-path="url(#bub${k})"><rect x="230" y="50" width="200" height="200" fill="#C46A05"/>
    ${pts.map((p,i)=>`<polygon class="cell" style="animation-delay:${(.4+i*.035).toFixed(2)}s" points="${hex(p[0],p[1],14)}" fill="#F8E7BC" stroke="#C46A05" stroke-width="2"/>`).join('')}
    <g>${loop('M280 170c20-20 50-10 70 0s30 10 40-10',2.4)}${bee(.8)}</g></g>
   <circle cx="330" cy="150" r="95" fill="none" stroke="#F4A916" stroke-width="6"/>
   <text x="330" y="40" text-anchor="middle" font-size="13" font-weight="800" fill="#3A2210" font-family="Manrope,sans-serif">INSIDE THE HIVE</text>
   ${[0,.5,1,1.5].map((dl,i)=>`<g class="fout" style="animation-delay:${(dl+2.15).toFixed(2)}s"><g>${mv(`M${140+(i%2)*75} ${292+(i%2)*20}C${260+i*20} ${210+i*10} 430 260 576 362`,2.2,dl)}${bee(.85)}</g></g>`).join('')}
   <g>${loop('M600 360c-20-20-50-20-60 0s30 30 60 0',2)}${bee(.6)}</g>`}},
 {ch:0,t:'Hand-collected, capped frames',te:'చేతితో సేకరణ',d:'Only fully wax-capped frames are lifted out — gently, with a puff of natural smoke.',
  svg:k=>`${sky(k,'#CDEBFF','#FFF2D2')}${cloud(220,64,.9,10)}${sun(680,80,26)}${hills('#A9CF7E','#8EBC5E','#7DAE4C')}
   ${tree(70,345,1)}${hive(150,368,.55)}${hive(230,370,.55)}${hive(690,366,.55)}${meadow(22,375,60)}
   <defs><pattern id="comb${k}" width="12" height="20.8" patternUnits="userSpaceOnUse"><rect width="12" height="20.8" fill="#E8960E"/><path d="M6 0l6 3.5v7L6 14 0 10.5v-7z" fill="#F2A81C" stroke="#C46A05"/></pattern></defs>
   <g>${seq('translate','0 0','0 -80',2,.5)}<g transform="translate(288 262)"><rect width="104" height="70" rx="3" fill="#A87440"/><rect x="6" y="6" width="92" height="58" fill="url(#comb${k})"/><rect x="6" y="6" width="92" height="22" fill="#F7E3A8" opacity=".6"/>
     <g fill="#E8960E"><path class="f-drip" d="M30 64q-3 6 0 10 3-4 0-10z"/><path class="f-drip" style="animation-delay:.5s" d="M60 64q-3 6 0 10 3-4 0-10z"/><path class="f-drip" style="animation-delay:1s" d="M82 64q-3 6 0 10 3-4 0-10z"/></g></g></g>
   ${hive(340,405,1.25,true)}
   <path d="M196 404l50-14 8 10-50 14z" fill="#5E3A1A"/>
   ${farmer(440,405,1.25,arm([[16,-106],[30,-128],[38,-164]],'#F2EFE6','#EADBB8'),{veil:1,flip:1,shirt:'#F2EFE6',backArm:arm([[-12,-108],[16,-118],[38,-140]],'#E4DFD2','#EADBB8')})}
   <g><rect x="508" y="364" width="26" height="42" rx="5" fill="#9AA0A8"/><path d="M510 364l9-14h8l9 14z" fill="#7C828A"/><g fill="#fff" opacity=".85"><circle class="f-steam" cx="523" cy="342" r="7"/><circle class="f-steam" style="animation-delay:.9s" cx="527" cy="338" r="9"/><circle class="f-steam" style="animation-delay:1.8s" cx="520" cy="340" r="6"/></g></g>
   <g>${loop('M300 180c20-34 60-34 80 0s-40 40-80 0z',2.4)}${bee(.7)}</g><g>${loop('M330 210c30-20 50 10 30 30s-50-10-30-30z',1.8)}${bee(.6)}</g>`},
 {ch:0,t:'Cold-spun & sealed in glass',te:'ప్యాకింగ్',d:'Spun without heat, cloth-filtered and packed into glass jars — straight to your door.',
  svg:k=>pack('honey',k),run:counter},

 /* ---------- GHEE ---------- */
 {ch:1,t:'Free grazing on clean pastures',te:'పచ్చిక బయళ్లలో',d:'Our Gir cows roam chemical-free fields by the stream and eat fresh green grass.',
  svg:k=>`${sky(k,'#BFE7FF','#FFF7E3')}${sun(150,82,30)}${cloud(420,60,1,11)}${cloud(650,90,.7,8)}${birds()}${hills('#9FD07A','#7FBF5A','#79B54C')}
   ${tree(470,322,.7)}${tree(540,318,.85)}${tree(720,330,1.05)}${fence(20,250,350)}${meadow(30,372,66)}
   <path d="M-10 432C200 404 300 446 480 424S700 396 810 410" stroke="#8FD3F4" stroke-width="18" fill="none" stroke-linecap="round"/><path d="M-10 432C200 404 300 446 480 424S700 396 810 410" stroke="#fff" stroke-width="3" fill="none" class="water" opacity=".8"/>
   ${cow(615,404,.78,{flip:1,c:{body:'#C8733F',dark:'#9A5129',head:'#D08048',neck:'#B5642F'},udder:false,gd:3.4})}
   <g>${seq('translate','0 0','210 0',3.2)}${cow(170,398,1.35,{walk:1,walkN:4})}</g>
   <g>${loop('M280 290c40-40 80 20 120-10s60-30 100 10-60 30-220 0z',7)}${butterfly()}</g><g>${loop('M600 300c-30-30-70 10-100-10s40-40 100 10z',5)}${butterfly('#FFD23F')}</g>`},
 {ch:1,t:'Hand-milked at dawn',te:'పాలు పితకడం',d:'At sunrise our farmer gently hand-milks into brass pails — the calf always drinks first.',
  svg:k=>`${sky(k,'#FFC58A','#FFEFD0')}${sun(650,262,40)}${birds()}${hills('#C7C27A','#A9B865','#9DB45B')}${fence(470,780,352)}
   <path d="M40 374V272h176v102z" fill="#EAD5AE"/><path d="M18 278L128 206 238 278z" fill="#C79A4B"/><path d="M40 300L216 300M60 278v96M196 278v96" stroke="#D2B98C" stroke-width="3"/><rect x="104" y="312" width="44" height="62" fill="#8A5A2E"/>
   ${cow(380,398,1.45,{gd:5,gz:10})}
   <path d="M312 374h44l-4 26h-36z" fill="#C99A3B"/><path d="M314 384h40" stroke="#A47A22" stroke-width="2"/><ellipse cx="334" cy="374" rx="22" ry="4.5" fill="#8C6420"/><ellipse class="fin" style="animation-delay:1.2s" cx="334" cy="375" rx="18" ry="3" fill="#FFFDF5"/>
   <rect class="f-stream" x="331" y="355" width="3" height="20" rx="1.5" fill="#fff"/><rect class="f-stream" style="animation-delay:.21s" x="337" y="355" width="3" height="20" rx="1.5" fill="#fff"/>
   ${farmerSit(268,402,1.1,arm([[6,-92],[34,-62],[56,-44]],'#E8B04A',SK,rot(-5,5,6,-92,.42)),{backArm:arm([[0,-94],[30,-66],[52,-40]],'#C99430',SK,rot(5,-5,0,-94,.42))})}`},
 {ch:1,t:'Curd set, then bilona churned',te:'చిలకడం',d:'Milk sets into curd overnight in clay pots, then it is churned both ways by hand to lift white makkhan.',
  svg:k=>`${room(k,'#F6DDB2','#EBC38E','#B98352')}${win(570,66,150,104)}
   <rect x="70" y="196" width="190" height="8" rx="3" fill="#8A5A2E"/>${pot(110,174,40,'#A9532A')}${pot(170,170,46,'#B5562A')}${pot(228,178,36,'#9C4A22')}
   <rect x="471" y="96" width="14" height="290" rx="4" fill="#7A4A22"/><rect x="398" y="98" width="86" height="10" rx="4" fill="#8B5A2B"/><circle cx="400" cy="104" r="9" fill="none" stroke="#5E3A1A" stroke-width="4"/>
   <clipPath id="rod${k}"><rect x="394" y="100" width="12" height="210"/></clipPath><rect x="394" y="100" width="12" height="210" fill="#B97A3D"/>
   <g clip-path="url(#rod${k})"><g class="f-twist" stroke="#8B5A2B" stroke-width="3">${Array.from({length:24},(_,i)=>`<path d="M390 ${92+i*10}l20 7"/>`).join('')}</g></g>
   <rect x="391" y="244" width="18" height="12" rx="3" fill="#E2C48D"/>
   ${pot(400,300,96)}<ellipse cx="400" cy="300" rx="44" ry="8" fill="#F8F2E2"/>
   <g fill="#FFFDF5"><circle class="f-bub" cx="380" cy="298" r="3"/><circle class="f-bub" style="animation-delay:.6s" cx="420" cy="299" r="2.6"/><circle class="f-bub" style="animation-delay:1.2s" cx="406" cy="296" r="2.2"/></g>
   <g class="pop" style="animation-delay:1.2s"><path d="M412 300q2-12 14-11 10 1 9 11z" fill="#FFEFA8"/></g><g class="pop" style="animation-delay:2.4s"><path d="M366 301q2-9 11-8 8 1 7 8z" fill="#FFEFA8"/></g>
   <line x1="300" y1="250" x2="394" y2="248" stroke="#E2C48D" stroke-width="3.5" stroke-linecap="round">${`<animate attributeName="x1" values="292;308;292" dur=".6s" repeatCount="indefinite"/>`}</line>
   <line x1="293" y1="258" x2="394" y2="254" stroke="#D6B47A" stroke-width="3.5" stroke-linecap="round">${`<animate attributeName="x1" values="301;285;301" dur=".6s" repeatCount="indefinite"/>`}</line>
   ${farmer(245,400,1.2,arm([[18,-106],[36,-112],[46,-125]],'#7A2E5A',SK,tr('-6.6 0','6.6 0',.6)),{woman:1,shirt:'#2E8B57',blouse:'#7A2E5A',border:'#F4A916',backArm:arm([[-14,-108],[16,-112],[40,-118]],'#6A2650',SK,tr('6.6 0','-6.6 0',.6))})}
   ${pot(596,360,40,'#A9532A')}<ellipse cx="596" cy="360" rx="18" ry="3.5" fill="#FFFDF5"/>${tag(540,318,'8 HRS CURD')}
   <path d="M650 388q0-16 26-16t26 16z" fill="#D9C7AA"/><g class="pop" style="animation-delay:2.8s"><path d="M658 376q4-16 18-16t18 16z" fill="#FFF0B0"/></g>`},
 {ch:1,t:'Slow-cooked, then jarred warm',te:'నెయ్యి ప్యాకింగ్',d:'Makkhan simmers on a wood fire till golden and grainy, then is filtered and filled warm.',
  svg:k=>pack('ghee',k),run:counter},

 /* ---------- OIL ---------- */
 {ch:2,t:'Harvested by hand from our fields',te:'పంట కోత',d:'Groundnut and sesame are pulled by hand at peak maturity — no harvester, no pesticides.',
  svg:k=>{let rows='';for(let r=0;r<5;r++){const y=346+r*22,s=.5+r*.16,step=40+r*10;for(let x=-10+(r%2)*step/2;x<820;x+=step)rows+=`<g transform="translate(${x} ${y}) scale(${s.toFixed(2)})"><ellipse cx="-8" cy="-8" rx="12" ry="9" fill="#5E9E3A"/><ellipse cx="8" cy="-9" rx="12" ry="9" fill="#6AAE44"/><ellipse cy="-16" rx="11" ry="9" fill="#4E8A30"/></g>`}
   let ses='';for(let i=0;i<9;i++){const x=40+i*20;ses+=`<g class="sway" style="animation-delay:-${i*.3}s"><path d="M${x} 344V${250+i%3*12}" stroke="#6AAE44" stroke-width="3"/><g fill="#C9B26A"><ellipse cx="${x+4}" cy="${270+i%3*12}" rx="3" ry="6"/><ellipse cx="${x-4}" cy="${290+i%3*12}" rx="3" ry="6"/></g><path d="M${x} 300q12-8 16 0" fill="#7DBA4E"/></g>`}
   return `${sky(k,'#C3E8FF','#FFF4D6')}${sun(660,80,32)}${cloud(300,64,.9,10)}${birds()}${hills('#B9D88A','#A2C86F','#B5854F')}
   ${ses}${rows}
   ${farmer(670,356,.7,'',{woman:1,shirt:'#D14E7A',blouse:'#F4A916',extra:`<ellipse cy="-160" rx="26" ry="8" fill="#B98240"/><path d="M-24 -160q24-16 48 0" fill="#D6A86A"/>`})}
   <g>${seq('translate','0 70','0 0',1.3,.6)}<g><path d="M395 296v34M395 318l-12 14M395 318l12 12M395 322l-4 22" stroke="#C9A46A" stroke-width="2.4" fill="none"/><g fill="#D6A86A" stroke="#B48548" stroke-width="1"><path d="M379 330q-6 4 0 10q6 2 6-5q0-6-6-5z"/><path d="M405 328q-6 4 0 10q6 2 6-5q0-6-6-5z"/><path d="M388 340q-6 4 0 10q6 2 6-5q0-6-6-5z"/><path d="M399 346q-6 4 0 10q6 2 6-5q0-6-6-5z"/></g>
     <ellipse cx="383" cy="288" rx="14" ry="9" fill="#5E9E3A"/><ellipse cx="404" cy="282" rx="14" ry="10" fill="#6AAE44"/><ellipse cx="396" cy="294" rx="12" ry="8" fill="#4E8A30"/></g></g>
   <ellipse cx="396" cy="398" rx="46" ry="12" fill="#9C6B3C"/>
   <g fill="#8A5A2B"><circle class="f-fall" style="animation-delay:2s" cx="384" cy="356" r="2"/><circle class="f-fall" style="animation-delay:2.3s" cx="402" cy="360" r="1.8"/></g>
   ${farmer(330,412,1.25,`<g><path d="M18 -106L40 -70L52 -30" stroke="#E8B04A" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round">${morph('d','M18 -106L40 -70L52 -30','M18 -106L36 -84L52 -88',1.3,.6)}</path><circle cx="52" cy="-30" r="4.6" fill="${SK}">${morph('cy','-30','-88',1.3,.6)}</circle></g>`,{shirt:'#3E7CB1'})}
   <path d="M470 382h64l-8 32h-48z" fill="#B98240"/><path d="M474 392h56M478 402h48" stroke="#8B5A2B" stroke-width="2"/><g class="pop" style="animation-delay:1.6s"><ellipse cx="502" cy="382" rx="30" ry="10" fill="#D6A86A"/><g fill="#C48F52"><ellipse cx="492" cy="378" rx="5" ry="3"/><ellipse cx="508" cy="376" rx="5" ry="3"/><ellipse cx="500" cy="384" rx="5" ry="3"/></g></g>`}},
 {ch:2,t:'Sun-dried for days',te:'ఎండబెట్టడం',d:'Seeds dry slowly under the sun on woven mats — no dryers, no chemicals, just time.',
  svg:k=>{seed=21;let nuts='',ses='';for(let i=0;i<80;i++){const t=rnd(),x=170+t*230+(rnd()-.5)*30,y=388+rnd()*48;nuts+=`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="4.2" ry="2.6" fill="${i%3?'#C98D4E':'#B57A3F'}" transform="rotate(${(rnd()*180).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`}
   for(let i=0;i<220;i++){const x=430+rnd()*250,y=388+rnd()*48;ses+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.5" fill="${i%4?'#F3E6C4':'#2E241C'}"/>`}
   return `${sky(k,'#FFD98E','#FFF4DC')}${sun(400,92,46)}
   <path d="M0 260h800v112H0z" fill="#EBC995"/>
   <path d="M20 372V250h230v122z" fill="#F4EBDD"/><path d="M4 256L135 196 266 256z" fill="#B7472A"/><path d="M14 250h242" stroke="#8E3420" stroke-width="5"/><rect x="110" y="300" width="44" height="72" fill="#7A4A22"/><rect x="190" y="282" width="34" height="30" fill="#7AA6C2" stroke="#7A4A22" stroke-width="4"/>
   <path d="M610 372q0-90 80-90t80 90z" fill="#E3B44E"/><path d="M622 340q68-14 136 0M616 356q74-12 148 0M640 310q50-12 100 0" stroke="#C99A3B" stroke-width="3" fill="none"/>
   <rect y="360" width="800" height="90" fill="#E2BE87"/>
   <path d="M150 382L650 382L740 446L60 446Z" fill="#D7B272" stroke="#B98F4F" stroke-width="3"/>
   <path d="M130 396H670M110 412H690M90 428H710" stroke="#C49C5C" stroke-width="2"/>${nuts}${ses}
   <g stroke="#fff" stroke-width="2" fill="none" opacity=".6"><path class="f-heat" d="M220 372q10-8 20 0t20 0 20 0"/><path class="f-heat" style="animation-delay:.7s" d="M480 368q10-8 20 0t20 0 20 0"/><path class="f-heat" style="animation-delay:1.4s" d="M350 376q10-8 20 0t20 0"/></g>
   ${farmer(540,384,1.05,`<g>${rot(-7,7,18,-106,1.3)}<path d="M18 -106L36 -80L50 -64" stroke="#E8B04A" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M48 -66L132 16" stroke="#8B5A2B" stroke-width="5" stroke-linecap="round"/><path d="M116 28L146 0" stroke="#6B3F1D" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="-64" r="4.6" fill="${SK}"/></g>`,{flip:1,shirt:'#E06B3A'})}
   <g><rect x="110" y="108" width="128" height="40" rx="20" fill="#fff" opacity=".95"/><text x="132" y="134" font-size="16">☀️</text>
    <text class="day" x="158" y="134" font-size="15" font-weight="800" fill="#3A2210" font-family="Manrope,sans-serif">Day 1</text>
    <text class="day" style="animation-delay:1.4s" x="158" y="134" font-size="15" font-weight="800" fill="#3A2210" font-family="Manrope,sans-serif">Day 2</text>
    <text class="fin" style="animation-delay:2.9s" x="158" y="134" font-size="15" font-weight="800" fill="#D97A06" font-family="Manrope,sans-serif">Day 3 ✓</text></g>`}},
 {ch:2,t:'Pressed in a wooden ghani',te:'గానుగ',d:'A bullock turns the wooden ghani slowly, so seeds crush cold — under 40°C, all aroma intact.',dur:5.5,
  svg:k=>`${room(k,'#F1D5A4','#E2B77E','#B07C4C',300)}
   <rect y="0" width="800" height="26" fill="#6B3F1D"/><path d="M0 26L120 70M800 26L680 70" stroke="#6B3F1D" stroke-width="10"/><rect x="36" y="20" width="18" height="300" fill="#7A4A22"/><rect x="746" y="20" width="18" height="300" fill="#7A4A22"/>
   ${win(330,52,140,86)}
   <g>${rot(-6,6,620,26,2.4)}<path d="M620 26v40" stroke="#3A2210" stroke-width="2"/><path d="M608 66h24l-4 26h-16z" fill="#C99A3B"/><circle cx="620" cy="84" r="5" fill="#FFD24A"/></g>
   <ellipse cx="400" cy="378" rx="236" ry="50" fill="none" stroke="#9A6A3F" stroke-width="20" opacity=".45"/>
   <g id="bk${k}"></g>
   <path d="M352 300L448 300L438 392L362 392Z" fill="#7A4A22"/><path d="M356 330h88M360 362h80" stroke="#5E3A1A" stroke-width="4"/>
   <ellipse cx="400" cy="300" rx="48" ry="10" fill="#4A2A12"/><ellipse cx="400" cy="301" rx="38" ry="6" fill="#C9A24A"/>
   <line id="ps${k}" x1="400" y1="312" x2="426" y2="246" stroke="#A87440" stroke-width="14" stroke-linecap="round"/>
   <rect x="436" y="376" width="22" height="7" rx="2" fill="#5E3A1A"/>
   <circle class="f-fall" cx="458" cy="386" r="3.5" fill="#D9A520"/>
   ${pot(470,404,30,'#A9532A')}<ellipse cx="470" cy="404" rx="12" ry="2.6" fill="#D9A520"/>
   <path d="M300 404h50l-6 24h-38z" fill="#B98240"/><ellipse cx="325" cy="404" rx="24" ry="6" fill="#C98D4E"/>
   <line id="bm${k}" x1="426" y1="246" x2="600" y2="300" stroke="#8B5A2B" stroke-width="7" stroke-linecap="round"/>
   <g id="fr${k}"><g id="bull${k}">${cow(0,0,1,{walk:1,c:{body:'#EEE9DF',dark:'#C9C0B0',head:'#F3EFE7',neck:'#DCD4C6',patch:''},udder:false,graze:false,chew:false,yoke:1})}</g></g>
   ${farmer(700,436,1,arm([[18,-106],[40,-84],[58,-76]])+'<path d="M58 -76L118 -132" stroke="#6B3F1D" stroke-width="4" stroke-linecap="round"/>',{flip:1,shirt:'#F4EEE2',turban:'#E06B3A'})}`,
  run:(el,k)=>{const bull=el.querySelector('#bull'+k),bk=el.querySelector('#bk'+k),fr=el.querySelector('#fr'+k),bm=el.querySelector('#bm'+k),ps=el.querySelector('#ps'+k);
   let th=0.2,last=performance.now(),raf;
   const step=now=>{const dt=Math.min(50,now-last)/1000;last=now;th+=dt*1.15;
    const s=Math.sin(th),c=Math.cos(th),x=400+226*c,y=380+46*s,sc=.5+.17*(s+1)/2,fl=s>0;
    bull.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(fl?-sc:sc).toFixed(3)} ${sc.toFixed(3)})`);
    const want=s>0?fr:bk;if(bull.parentNode!==want)want.appendChild(bull);
    const px=400+26*c,py=248+5*s;ps.setAttribute('x2',px.toFixed(1));ps.setAttribute('y2',py.toFixed(1));
    bm.setAttribute('x1',px.toFixed(1));bm.setAttribute('y1',py.toFixed(1));bm.setAttribute('x2',(x+(fl?-36:36)*sc).toFixed(1));bm.setAttribute('y2',(y-112*sc).toFixed(1));
    raf=requestAnimationFrame(step)};
   raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf)}},
 {ch:2,t:'Settled, filtered & bottled',te:'బాటిలింగ్',d:'Oil settles naturally, passes through cloth and is bottled unrefined — for your kitchen.',
  svg:k=>pack('oil',k),run:counter},

 /* ---------- END CARD ---------- */
 {ch:3,t:'From our farm to your kitchen',te:'మా పొలం నుండి మీ వంటింటికి',d:'Pure honey, A2 bilona ghee and wood-pressed oils — made slowly, delivered fresh.',dur:6,
  svg:k=>`<defs><radialGradient id="eg${k}" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="#FFEAB0"/><stop offset="1" stop-color="#F2A81C"/></radialGradient></defs>
   <rect width="800" height="450" fill="url(#eg${k})"/>
   <path d="M0 0h800v24c-40 0-60 10-90 10s-50-12-90-12-60 14-100 14-70-12-110-12-60 14-100 14-70-16-110-16-60 14-100 14S40 26 0 26z" fill="#D97A06"/>
   <g fill="#D97A06"><path class="f-drip" d="M200 30q-6 12 0 18 6-6 0-18z"/><path class="f-drip" style="animation-delay:.6s" d="M520 32q-6 12 0 18 6-6 0-18z"/><path class="f-drip" style="animation-delay:1.1s" d="M660 28q-6 12 0 18 6-6 0-18z"/></g>
   <g class="pop" style="animation-delay:.1s"><path d="M400 50l22 12.5v25L400 100l-22-12.5v-25z" fill="#3A2210"/><path d="M400 62l11 6.3v12.5L400 87l-11-6.2V68.3z" fill="#F4A916"/></g>
   <text class="fin" style="animation-delay:.3s" x="400" y="140" text-anchor="middle" font-size="40" font-weight="800" fill="#3A2210" font-family="Fraunces,serif">HexBee</text>
   <path d="M120 300h560l40 60H80z" fill="#8B5A2B"/><rect x="80" y="360" width="640" height="90" fill="#6B3F1D"/>
   <g class="pop" style="animation-delay:.5s"><svg x="215" y="168" width="110" height="132" viewBox="0 0 100 120"><rect x="24" y="14" width="52" height="12" rx="4" fill="#6B3F1D"/><path d="M20 30h60q6 0 6 6v58q0 14-14 14H28q-14 0-14-14V36q0-6 6-6z" fill="#E08A08"/><path d="M50 52l12 7v14l-12 7-12-7V59z" fill="#3A2210"/><path d="M22 40q-2 20 0 46" stroke="#fff" stroke-width="4" opacity=".45" stroke-linecap="round"/></svg></g>
   <g class="pop" style="animation-delay:.8s"><svg x="342" y="156" width="120" height="144" viewBox="0 0 100 120"><rect x="18" y="20" width="64" height="14" rx="5" fill="#B7472A"/><rect x="16" y="34" width="68" height="74" rx="10" fill="#F2CD5C"/><rect x="16" y="56" width="68" height="28" fill="#FFF7E0"/><text x="50" y="75" text-anchor="middle" font-family="Manrope,sans-serif" font-weight="800" font-size="11" fill="#6B3F1D">GHEE</text></svg></g>
   <g class="pop" style="animation-delay:1.1s"><svg x="478" y="146" width="110" height="154" viewBox="0 0 100 120"><rect x="42" y="4" width="16" height="12" rx="3" fill="#4E7A2A"/><path d="M42 16h16v12q14 6 14 20v58q0 8-8 8H36q-8 0-8-8V48q0-14 14-20z" fill="#D9A520"/><rect x="28" y="62" width="44" height="26" fill="#FFF7E0"/><path d="M50 68q8 6 0 14-8-8 0-14z" fill="#4E7A2A"/></svg></g>
   ${spark(250,170,1.4)}${spark(560,160,1.8)}${spark(420,150,2.2)}
   <g>${loop('M150 220c60-80 160-40 200-100s180-20 300 40-120 100-500 60z',8)}${bee(.9)}</g><g>${loop('M640 250c-60-60-140-20-200-60s-140 0-200 60',6)}${bee(.7)}</g>`}
];

/* ================= PLAYER ================= */
const CH=[{ic:'🍯',name:'Honey',sub:'Flower → hive → jar'},{ic:'🐄',name:'A2 Ghee',sub:'Pasture → bilona → jar'},{ic:'🥜',name:'Cold-pressed oil',sub:'Field → ghani → bottle'}];

export function sceneDuration(i){ return (SCENES[i].dur||4.5)*1000; }
export { SCENES, CH };
