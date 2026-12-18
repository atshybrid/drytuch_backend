/* ================= HERO: 3-story animated process flow =================
   Honey / Ghee / Oil — each story = 4 step tiles joined by a flow line.
   A golden drop travels step → step, then the product card shows "Ready to ship".

   ▶ REAL MEDIA: put your own farm clips / photos here. Empty slot = shaded illustration.
     {video:'/media/honey-1.mp4', poster:'/media/honey-1.jpg'}  muted loop, plays only on the active step
     {img:'/media/honey-1.jpg'}                                  slow Ken Burns zoom
     {lottie:'/media/bee.json'}                                  Lottie animation (lottie-web loaded on demand)
   In Gumasta: move HERO_MEDIA / PRODUCT_PHOTO to store settings (admin uploads). */
const HERO_MEDIA={
  honey:[{},{},{},{}],   // 1 bee on flower · 2 bees entering hive · 3 frame lifted · 4 honey pouring into jar
  ghee:[{},{},{},{}],    // 1 cow grazing · 2 hand milking · 3 bilona churning · 4 ghee on wood fire
  oil:[{},{},{},{}]      // 1 groundnut harvest · 2 seeds sun-drying · 3 wooden ghani · 4 oil into bottle
};
const PRODUCT_PHOTO={1:'',3:'',5:''};  // product id → transparent PNG / WebP pack shot

const Hero=(function(){
const SK='url(#gSkin)',SKs='#B9784A';
const rot=(a,b,cx,cy,d)=>`<animateTransform attributeName="transform" type="rotate" values="${a} ${cx} ${cy};${b} ${cx} ${cy};${a} ${cx} ${cy}" dur="${d}s" repeatCount="indefinite"/>`;
const loopM=(p,d,b=0)=>`<animateMotion path="${p}" dur="${d}s" begin="${-b}s" repeatCount="indefinite"/>`;
let sd=7;const rnd=()=>(sd=(sd*9301+49297)%233280)/233280;
const shadow=(cx,cy,rx,ry=3,o=.3)=>`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#2A170A" opacity="${o}" filter="url(#fBlur2)"/>`;
const fin=`<rect width="160" height="110" fill="url(#gVig)"/><rect width="160" height="110" fill="#000" filter="url(#fGrain)" opacity=".14"/>`;
function blades(y,c='#3F6E22',n=46){sd=5;let s='';for(let i=0;i<n;i++){const x=(i*3.6+rnd()*2).toFixed(1),h=(4+rnd()*6).toFixed(1),b=(rnd()*3-1.5).toFixed(1);s+=`<path d="M${x} ${y}q${b} -${(h/2).toFixed(1)} ${(b*1.6).toFixed(1)} -${h}"/>`}return `<g stroke="${c}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".85">${s}</g>`}
function outdoor(o={}){
  let trees='';for(let x=6;x<160;x+=10)trees+=`<circle cx="${x}" cy="${63+((x*7)%6)}" r="${4+((x*3)%3)}"/>`;
  const gy=o.gy||86;
  return `<rect width="160" height="110" fill="url(#${o.sky||'gSky'})"/><rect width="160" height="110" fill="url(#${o.glow||'gGlowR'})"/>
   ${o.sun===false?'':`<circle cx="${o.sx||131}" cy="${o.sy||15}" r="6.5" fill="#FFFBE6"/>`}
   <g fill="#fff" opacity=".8" filter="url(#fBlur1)"><ellipse cx="${o.cx||42}" cy="20" rx="17" ry="4.5"/><ellipse cx="${(o.cx||42)+8}" cy="16.5" rx="9" ry="5"/><ellipse cx="${(o.cx||42)+60}" cy="30" rx="12" ry="3"/></g>
   <path d="M0 67Q28 51 58 61T118 54T160 59V110H0Z" fill="url(#${o.far||'gHillFar'})"/>
   <g fill="#5E8E43" opacity=".5" filter="url(#fBlur1)">${trees}</g>
   <path d="M0 79Q46 65 98 75T160 70V110H0Z" fill="url(#${o.mid||'gHillMid'})"/>
   <path d="M0 ${gy}Q80 ${gy-9} 160 ${gy}V110H0Z" fill="url(#${o.ground||'gGrass'})"/>`;
}
const indoor=(o={})=>{const fy=o.fy||92;let pl='';for(let y=fy+5;y<110;y+=6)pl+=`<path d="M0 ${y}H160" />`;
  return `<rect width="160" height="110" fill="url(#${o.wall||'gWall'})"/>${o.win?`<rect x="${o.win-3}" y="9" width="40" height="32" rx="2" fill="#7A4A22"/><rect x="${o.win}" y="12" width="34" height="26" fill="#BFE6FF"/><path d="M${o.win} 30Q${o.win+14} 22 ${o.win+34} 28V38H${o.win}Z" fill="#8DBE5C"/><circle cx="${o.win+24}" cy="19" r="3.6" fill="#FFE07A"/><path d="M${o.win+17} 12v26M${o.win} 25h34" stroke="#7A4A22" stroke-width="2"/><polygon points="${o.win},38 ${o.win+34},38 ${o.win+70},${fy} ${o.win+14},${fy}" fill="url(#gBeam)" opacity=".55"/>`:''}
   <rect y="${fy}" width="160" height="${110-fy}" fill="url(#${o.floor||'gFloor'})"/><g stroke="#000" stroke-opacity=".08">${pl}</g><rect y="${fy-1.5}" width="160" height="3" fill="#2A170A" opacity=".22"/>`};
const bee=(s=1)=>`<g transform="scale(${s})"><path class="wing" d="M-2 -6C-13 -22 -2 -27 3 -10Z" fill="url(#gWing)" stroke="#9CC3E6" stroke-width=".6"/><path class="wing" d="M3 -6C6 -25 17 -20 7 -6Z" fill="url(#gWing)" stroke="#9CC3E6" stroke-width=".6" opacity=".85"/>
  <ellipse cx="-2" rx="12" ry="8.5" fill="url(#gBee)"/><path d="M-8 -7.5q-2 7.5 0 15M-2 -8.5q-2.5 8.5 0 17M4 -7.5q-2 7.5 0 15" stroke="#24140A" stroke-width="3" fill="none"/>
  <ellipse cx="-4" cy="-4.2" rx="6" ry="1.8" fill="#fff" opacity=".4"/><circle cx="11" cy="-1" r="5" fill="#24140A"/><circle cx="13" cy="-2.6" r="1.3" fill="#fff" opacity=".85"/>
  <path d="M14 -5q4 -6 7 -5M12 -6q2 -6 5 -7" stroke="#24140A" stroke-width="1" fill="none"/><path d="M-14 0l-4 1 4 1z" fill="#24140A"/><path d="M-4 8l-2 4M2 8v4M7 7l2 4" stroke="#24140A" stroke-width="1"/></g>`;
const butterfly=(c='#FF8FB1')=>`<g><path class="bw1" d="M0 0q-8-9-11-1 3 6 11 1z" fill="${c}" stroke="#7A2E5A" stroke-width=".5"/><path class="bw2" d="M0 0q8-9 11-1-3 6-11 1z" fill="${c}" stroke="#7A2E5A" stroke-width=".5"/><path d="M0-3v6" stroke="#24140A" stroke-width="1.4"/></g>`;
function sunflower(x,y,s=1,dl=0){
  let p1='',p2='',sdots='';for(let i=0;i<12;i++){p1+=`<ellipse cy="-19" rx="6.4" ry="13" fill="url(#gPetal)" transform="rotate(${i*30})"/>`;p2+=`<ellipse cy="-16" rx="5" ry="10.5" fill="#FFC21A" transform="rotate(${i*30+15})"/>`}
  for(let i=0;i<26;i++){const a=i*2.39996,r=1.9*Math.sqrt(i);sdots+=`<circle cx="${(Math.cos(a)*r).toFixed(1)}" cy="${(Math.sin(a)*r).toFixed(1)}" r=".9" fill="#1C0F06" opacity=".55"/>`}
  return `<g transform="translate(${x} ${y}) scale(${s})"><g class="sway" style="animation-delay:-${dl}s">
   <path d="M0 0Q-5-50 0-100" stroke="#3F6E22" stroke-width="5.5" fill="none"/><path d="M1 0Q-3-50 1.5-98" stroke="#86C257" stroke-width="1.5" fill="none" opacity=".7"/>
   <path d="M-1-40q-26-12-32 6 18 6 32-6z" fill="url(#gLeaf)"/><path d="M-1-40q-16-2-28 4" stroke="#2F5A1A" stroke-width=".8" fill="none"/>
   <path d="M0-64q26-12 32 6-18 6-32-6z" fill="url(#gLeaf)"/><path d="M0-64q16-2 28 4" stroke="#2F5A1A" stroke-width=".8" fill="none"/>
   <g transform="translate(0 -104)">${p2}${p1}<circle r="13.5" fill="url(#gSfC)"/>${sdots}<circle cx="-4" cy="-5" r="4" fill="#fff" opacity=".12"/></g></g></g>`;
}
function hive(x,y,s=1,open){
  const grain=yy=>`<path d="M-58 ${yy}q30 -2 58 1t58 -1" stroke="#A56A32" stroke-width=".9" fill="none" opacity=".55"/>`;
  return `<g transform="translate(${x} ${y}) scale(${s})">${shadow(0,0,72,6,.32)}
   <rect x="-52" y="-22" width="8" height="22" fill="url(#gWoodDk)"/><rect x="44" y="-22" width="8" height="22" fill="url(#gWoodDk)"/><rect x="-64" y="-28" width="128" height="7" rx="1" fill="url(#gWoodDk)"/>
   <rect x="-60" y="-120" width="120" height="94" rx="4" fill="url(#gWood)"/>${grain(-108)}${grain(-96)}${grain(-62)}${grain(-48)}
   <rect x="-60" y="-75" width="120" height="5" fill="#8A5528"/><rect x="-60" y="-70" width="120" height="2" fill="#fff" opacity=".18"/>
   <rect x="-14" y="-102" width="28" height="7" rx="3.5" fill="#6B3F1D" opacity=".6"/><rect x="-14" y="-58" width="28" height="7" rx="3.5" fill="#6B3F1D" opacity=".6"/>
   <rect x="-26" y="-39" width="52" height="8" rx="4" fill="#1C0F06"/><rect x="-32" y="-31" width="64" height="4" fill="#8A5528"/>
   <rect x="-60" y="-120" width="7" height="94" fill="#fff" opacity=".12"/><rect x="53" y="-120" width="7" height="94" fill="#000" opacity=".12"/>
   ${open?`<rect x="-60" y="-124" width="120" height="6" fill="#8A5528"/>${[-44,-28,-12,4,20,36].map(fx=>`<rect x="${fx}" y="-128" width="9" height="6" rx="1" fill="#C98A46"/>`).join('')}`
         :`<rect x="-66" y="-134" width="132" height="16" rx="3" fill="url(#gMetal)"/><rect x="-66" y="-134" width="132" height="3" fill="#fff" opacity=".35"/><path d="M-72 -133L0 -151 72 -133Z" fill="url(#gMetal)"/><path d="M-72 -133L0 -151" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>`}</g>`;
}
const pot=(cx,top,w)=>`<path d="M${cx-w*.5} ${top}Q${cx-w*.98} ${top+w*.14} ${cx-w*.9} ${top+w*.5}Q${cx-w*.8} ${top+w*.92} ${cx} ${top+w*.92}Q${cx+w*.8} ${top+w*.92} ${cx+w*.9} ${top+w*.5}Q${cx+w*.98} ${top+w*.14} ${cx+w*.5} ${top}Z" fill="url(#gClay)"/>
  <path d="M${cx-w*.82} ${top+w*.38}Q${cx} ${top+w*.54} ${cx+w*.82} ${top+w*.38}" stroke="#F1DCC0" stroke-width="2.4" fill="none" opacity=".9"/><path d="M${cx-w*.8} ${top+w*.46}Q${cx} ${top+w*.62} ${cx+w*.8} ${top+w*.46}" stroke="#7A2E12" stroke-width="1.4" stroke-dasharray="3 3" fill="none"/>
  <path d="M${cx-w*.62} ${top+w*.2}Q${cx-w*.7} ${top+w*.5} ${cx-w*.5} ${top+w*.74}" stroke="#fff" stroke-width="3" fill="none" opacity=".18" stroke-linecap="round"/>
  <ellipse cx="${cx}" cy="${top}" rx="${w*.55}" ry="${w*.12}" fill="#6E2A10"/><ellipse cx="${cx}" cy="${top-.6}" rx="${w*.55}" ry="${w*.11}" fill="none" stroke="#D27A4C" stroke-width="1.2"/>`;
function cow(x,y,s,o={}){
  const C=Object.assign({body:'url(#gCowBody)',dark:'#6E3318',head:'url(#gCowHead)',patch:'#F6EDE0',neck:'#8E4420',leg:'#9A4C26'},o.c||{});
  const f=o.flip?-1:1;
  const sw=(hx,ph)=>o.walk?`<animateTransform attributeName="transform" type="rotate" values="${ph?-16:16} ${hx} 100;${ph?16:-16} ${hx} 100;${ph?-16:16} ${hx} 100" dur=".8s" repeatCount="indefinite"/>`:'';
  const leg=(lx,fill,ph,far)=>`<g>${sw(lx+6,ph)}<path d="M${lx} 100h${far?11:12}l-1 46h-${far?9:10}z" fill="${fill}"/><rect x="${lx}" y="${far?145:147}" width="${far?11:12}" height="8" rx="2" fill="#1C0F06"/><rect x="${lx+1}" y="${far?145:147}" width="4" height="2" fill="#fff" opacity=".2"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${f*s} ${s})">${o.noShadow?'':shadow(0,0,100,9,.32)}<g transform="translate(-128 -156)">
  <g>${rot(-4,20,44,66,2.6)}<path d="M44 66q-14 22-10 54" stroke="${C.dark}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M33 116q-7 10-1 19 9-4 6-19z" fill="#1C0F06"/></g>
  ${leg(66,C.dark,1,1)}${leg(162,C.dark,0,1)}
  <path d="M44 72q0-22 30-22h70q8-14 20-10 12 4 12 20v38q0 14-14 14H62q-18 0-18-16z" fill="${C.body}"/>
  <path d="M144 50q8-14 20-10 12 4 12 20z" fill="${C.neck}"/><path d="M148 46q8-6 16-3" stroke="#fff" stroke-opacity=".25" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  ${C.patch?`<path d="M86 54q16-4 24 6t-4 22-24-2 4-26z" fill="${C.patch}"/><path d="M50 78q10-6 14 6t-6 14-10-6z" fill="${C.patch}"/>`:''}
  <path d="M60 55q44-9 84-4" stroke="#fff" stroke-opacity=".2" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M62 104h96q-8 9-48 9t-48-9z" fill="${C.dark}" opacity=".45"/><path d="M120 66q10 18 2 36" stroke="#000" stroke-opacity=".1" stroke-width="6" fill="none"/>
  ${o.udder===false?'':`<ellipse cx="96" cy="114" rx="13" ry="7.5" fill="#E9A99A"/><ellipse cx="92" cy="112" rx="5" ry="2.5" fill="#fff" opacity=".3"/><path d="M89 119v6M96 120v7M103 119v6" stroke="#D98C7C" stroke-width="3" stroke-linecap="round"/>`}
  ${leg(50,C.leg,0,0)}${leg(146,C.leg,1,0)}
  <g>${o.graze===false?'':rot(0,o.gz||16,172,60,o.gd||4.5)}
   <path d="M162 54q24-6 32 10l-6 32q-14 16-30 4z" fill="${C.body}"/><path d="M166 90q8 26 22 6z" fill="${C.neck}"/>
   <path d="M192 50q-4-15-17-17" stroke="#EFE4CF" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M192 49q-3-11-12-13" stroke="#fff" stroke-width="1.4" fill="none" opacity=".6"/>
   <path d="M184 52q16-6 24 8l8 26q2 10-8 12-10 2-14-8l-12-26z" fill="${C.head}"/>
   ${C.patch?`<path d="M199 58q7 4 9 19-7-2-11-12z" fill="${C.patch}"/>`:''}
   <ellipse cx="210" cy="94" rx="8.5" ry="6.5" fill="#4E3226"/><ellipse cx="207" cy="91.5" rx="3" ry="1.6" fill="#fff" opacity=".35"/><circle cx="207" cy="94" r="1.3" fill="#1C0F06"/>
   <ellipse cx="194" cy="64" rx="3" ry="2.3" fill="#1C0F06"/><circle cx="195.2" cy="63.2" r=".9" fill="#fff"/><path d="M190 61.5q4-2 8 0" stroke="#1C0F06" stroke-width=".8" fill="none"/>
   <g>${rot(0,-14,184,58,3.2)}<path d="M184 58q-17 2-21 24 11 0 23-15z" fill="${C.dark}"/><path d="M181 62q-9 4-13 14" stroke="#E9A99A" stroke-width="2" fill="none" opacity=".6"/></g>
   ${o.chew===false?'':`<g>${rot(-6,8,212,99,.5)}<path d="M214 99l12 4M213 101l9 9M212 98l13-2" stroke="#5E8E33" stroke-width="3" stroke-linecap="round"/></g>`}
   ${o.yoke?`<rect x="160" y="36" width="10" height="40" rx="3" fill="url(#gWoodH)"/><circle cx="186" cy="104" r="5" fill="url(#gBrass)"/>`:''}
  </g></g></g>`;
}
const arm=(pts,c='#E8B04A',anim='')=>{const d='M'+pts.map(p=>p.join(' ')).join('L');const h=pts[pts.length-1];return `<g>${anim}<path d="${d}" stroke="${c}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${h[0]}" cy="${h[1]}" r="4.6" fill="${SKs}"/></g>`};
const farmerSit=(x,y,s,arms,back)=>`<g transform="translate(${x} ${y}) scale(${s})">${shadow(6,0,30,4,.3)}${back}
  <path d="M-2 -26L24 -31L25 -4" stroke="#9C6238" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-8 -28L14 -36L16 -4" stroke="${SKs}" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M-26 -62h30l20 24-4 10h-46z" fill="#F4EEE2"/><path d="M-20 -58l26 28" stroke="#DCD1BC" stroke-width="2"/>
  <path d="M-26 -100q20-8 36 2l4 40h-44z" fill="#E8B04A"/><path d="M-26 -100q4 20 2 40" stroke="#C99430" stroke-width="4" fill="none"/><path d="M-22 -98l30 26" stroke="#B7472A" stroke-width="5" stroke-linecap="round"/>
  <g transform="translate(2 14)"><rect x="-5" y="-122" width="10" height="10" fill="${SK}"/><circle cy="-134" r="14" fill="${SK}"/><circle cx="6" cy="-137" r="1.8" fill="#1C0F06"/><path d="M1 -127q6 4 12 0" stroke="#2A170A" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-15 -139q1-16 15-16t15 16q-15-5-30 0z" fill="#fff"/><path d="M-12 -144q12-6 24 0" stroke="#E4DCCB" stroke-width="2" fill="none"/></g>${arms}</g>`;
const fire=(cx,y,w)=>`<ellipse cx="${cx}" cy="${y-10}" rx="${w*.8}" ry="${w*.5}" fill="url(#gFireGlow)"/>
  <g><path class="f-flame" d="M${cx-w*.35} ${y}q-8-14 0-24 8 10 0 24z" fill="url(#gFlame)"/><path class="f-flame" style="animation-delay:.12s" d="M${cx} ${y+2}q-11-20 0-32 11 12 0 32z" fill="url(#gFlame)"/><path class="f-flame" style="animation-delay:.24s" d="M${cx+w*.35} ${y}q-8-14 0-24 8 10 0 24z" fill="url(#gFlame)"/></g>
  <g fill="#FFC74A">${[0,.5,1,1.4].map((d,i)=>`<circle class="ember" style="animation-delay:${d}s" cx="${cx-10+i*7}" cy="${y-8}" r=".9"/>`).join('')}</g>
  <rect x="${cx-w*.6}" y="${y-3}" width="${w*1.2}" height="6" rx="3" fill="url(#gWoodDk)" transform="rotate(-6 ${cx} ${y})"/><rect x="${cx-w*.6}" y="${y-3}" width="${w*1.2}" height="6" rx="3" fill="url(#gWoodH)" transform="rotate(6 ${cx} ${y})"/>
  <circle cx="${cx-w*.58}" cy="${y+3}" r="2.6" fill="#E0B07A" stroke="#7A4A22" stroke-width=".8"/><circle cx="${cx+w*.58}" cy="${y+3}" r="2.6" fill="#E0B07A" stroke="#7A4A22" stroke-width=".8"/>`;

/* ---------- 12 step tiles (viewBox 160×110) ---------- */
const T={
 h1:()=>`${outdoor({})}${blades(110)}
   <g>${[[16,100,'#fff'],[30,104,'#FFD23F'],[86,101,'#fff'],[100,97,'#E58FD3'],[146,100,'#fff'],[150,106,'#FFD23F']].map(([x,y,c])=>`<path d="M${x} ${y}v8" stroke="#3F6E22" stroke-width="1.2"/><circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/><circle cx="${x}" cy="${y}" r="1" fill="#F4A916"/>`).join('')}</g>
   ${sunflower(48,110,.6,0)}${sunflower(118,112,.46,.8)}
   <g fill="#FFE07A">${[0,.7,1.4,2.1].map((d,i)=>`<circle class="ember" style="animation-delay:${d}s;animation-duration:2.6s" cx="${42+i*4}" cy="44" r=".9"/>`).join('')}</g>
   <g class="hx-spark"><path d="M56 34l1.6 3.8 3.8 1.6-3.8 1.6-1.6 3.8-1.6-3.8-3.8-1.6 3.8-1.6z" fill="#FFF6C4"/></g>
   <g>${loopM('M72 26c18-18 46 2 30 20s-48 0-30-20z',3)}${bee(.6)}</g>${fin}`,
 h2:()=>`${outdoor({})}${hive(150,92,.22)}${blades(110)}${sunflower(22,110,.42,.3)}${hive(104,104,.5)}
   ${[0,.6,1.2].map(b=>`<g><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.82;1" dur="1.8s" begin="${-b}s" repeatCount="indefinite"/>${loopM('M24 62C54 24 84 50 104 87',1.8,b)}${bee(.46)}</g>`).join('')}${fin}`,
 h3:()=>`${outdoor({cx:100})}${hive(18,92,.24)}${blades(110)}
   <g class="hx-rise"><g transform="translate(46 18)"><rect width="68" height="44" rx="2" fill="url(#gWoodH)"/><rect x="4" y="4" width="60" height="36" fill="url(#pComb)"/><rect x="4" y="4" width="60" height="14" fill="#F8E6B0" opacity=".55"/>
     <path d="M4 18q10 3 20 0t20 0 20 0" stroke="#FFD878" stroke-width="1.4" fill="none" opacity=".8"/><rect x="4" y="4" width="60" height="36" fill="url(#gGlass)" opacity=".6"/>
     <g fill="url(#gHoneyV)"><path class="f-drip" d="M20 40q-2.4 5 0 8 2.4-3 0-8z"/><path class="f-drip" style="animation-delay:.5s" d="M44 40q-2.4 5 0 8 2.4-3 0-8z"/><path class="f-drip" style="animation-delay:.9s" d="M56 40q-2 4 0 7 2-3 0-7z"/></g>
     <ellipse cx="-2" cy="22" rx="6" ry="8" fill="#EFE4C8" stroke="#D2C29E" stroke-width=".8"/><ellipse cx="70" cy="22" rx="6" ry="8" fill="#EFE4C8" stroke="#D2C29E" stroke-width=".8"/></g></g>
   ${hive(80,110,.48,true)}
   <g fill="#fff" opacity=".7"><circle class="f-steam" cx="132" cy="62" r="5"/><circle class="f-steam" style="animation-delay:1.2s" cx="136" cy="58" r="6"/></g><path d="M126 96h14v-20h-14z" fill="url(#gSteel)"/><path d="M128 76l4-6h4l2 6z" fill="#8E949C"/>
   <g>${loopM('M34 24c14-20 44-20 58 0s-30 24-58 0z',2.4)}${bee(.42)}</g>${fin}`,
 h4:k=>`${indoor({win:112,fy:92})}
   <rect x="0" y="92" width="160" height="18" fill="url(#gWoodH)" opacity=".85"/>
   ${shadow(80,104,34,4)}
   <g>${rot(0,-7,96,0,5)}<rect x="92" y="-4" width="7" height="36" rx="3" fill="url(#gWoodH)"/><g fill="url(#gWood)"><rect x="86" y="30" width="19" height="6" rx="3"/><rect x="86" y="39" width="19" height="6" rx="3"/></g><path d="M86 33h19M86 42h19" stroke="#E8960E" stroke-width="2" opacity=".8"/></g>
   <rect class="f-stream" x="93.5" y="45" width="3.6" height="20" rx="1.8" fill="url(#gHoneyV)"/>
   <clipPath id="j${k}"><path d="M54 60h52q5 0 5 5v30q0 10-10 10H59q-10 0-10-10V65q0-5 5-5z"/></clipPath>
   <path d="M54 60h52q5 0 5 5v30q0 10-10 10H59q-10 0-10-10V65q0-5 5-5z" fill="#FFF8EA" opacity=".6"/>
   <g clip-path="url(#j${k})"><g class="hx-fill"><rect x="46" y="60" width="70" height="48" fill="url(#gHoney)"/><path d="M46 62q35 4 70 0" stroke="#FFD878" stroke-width="2" fill="none"/></g></g>
   <path d="M54 60h52q5 0 5 5v30q0 10-10 10H59q-10 0-10-10V65q0-5 5-5z" fill="url(#gGlass)"/>
   <rect x="57" y="55" width="46" height="7" rx="2.5" fill="#E8D7B5" opacity=".7"/>
   <rect x="62" y="74" width="36" height="20" rx="2" fill="url(#gKraft)"/><path d="M80 77l5 2.9v5.8L80 88.5l-5-2.9v-5.8z" fill="#3A2210"/>
   <path d="M52 68v26" stroke="#fff" stroke-width="3" opacity=".6" stroke-linecap="round"/>
   <g transform="rotate(-12 30 100)"><rect x="14" y="95" width="34" height="9" rx="3" fill="url(#gLid)"/></g>${fin}`,
 g1:()=>`${outdoor({glow:'gGlowL',sx:24,sy:15,cx:96,gy:90})}
   <path d="M-4 104C40 92 80 110 164 96" stroke="url(#gWater)" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M-4 104C40 92 80 110 164 96" stroke="#fff" stroke-width="1.4" fill="none" class="water" opacity=".8"/>
   ${cow(84,100,.48,{gd:4})}${blades(110,'#3F6E22',40)}
   <g>${loopM('M112 30c20-16 30 10 10 16s-20-26-10-16z',4)}${butterfly()}</g>${fin}`,
 g2:()=>`${outdoor({sky:'gSkyDawn',glow:'gGlowLow',sx:128,sy:60,far:'gHillDawn',mid:'gHillDawn',ground:'gGrassDawn',gy:90})}
   <path d="M2 90V62h34v28z" fill="#E7D2A9"/><path d="M-2 64L19 48 40 64z" fill="#B98A3E"/><path d="M0 64L19 50" stroke="#D9B266" stroke-width="1.2"/><rect x="13" y="72" width="10" height="18" fill="#6B3F1D"/>
   ${cow(100,96,.5,{gz:8,gd:5})}
   ${shadow(84,104,12,2.2)}<path d="M74 92h20l-2 12h-16z" fill="url(#gBrass)"/><path d="M75 96h18" stroke="#8C6420" stroke-width="1"/><ellipse cx="84" cy="92" rx="10" ry="2.3" fill="#8C6420"/><ellipse cx="84" cy="92.4" rx="8.5" ry="1.6" fill="#FFFDF5"/>
   <rect class="f-stream" x="82.5" y="81" width="2" height="11" fill="#fff"/><rect class="f-stream" style="animation-delay:.2s" x="86" y="81" width="2" height="11" fill="#fff"/>
   ${farmerSit(58,106,.45,arm([[6,-92],[34,-66],[55,-53]],'#E8B04A',rot(-5,5,6,-92,.42)),arm([[0,-94],[30,-68],[51,-49]],'#C99430',rot(5,-5,0,-94,.42)))}
   ${blades(110,'#55662A',36)}${fin}`,
 g3:k=>`${indoor({win:112,fy:96})}
   <rect x="138" y="2" width="8" height="96" fill="url(#gWoodH)"/><rect x="80" y="4" width="62" height="5" rx="2" fill="url(#gWoodH)"/><circle cx="80" cy="7" r="5" fill="none" stroke="#5E3A1A" stroke-width="2.4"/>
   <clipPath id="r${k}"><rect x="76" y="4" width="8" height="58"/></clipPath><rect x="76" y="4" width="8" height="58" fill="url(#gWoodH)"/>
   <g clip-path="url(#r${k})"><g class="f-twist" stroke="#6B3F1D" stroke-width="2">${Array.from({length:11},(_,i)=>`<path d="M72 ${-6+i*7}l16 5"/>`).join('')}</g></g>
   <rect x="74" y="30" width="12" height="7" rx="2" fill="#E2C48D"/>
   <line x1="10" y1="31" x2="76" y2="32" stroke="#E2C48D" stroke-width="2.5" stroke-linecap="round"><animate attributeName="x1" values="4;20;4" dur=".6s" repeatCount="indefinite"/></line>
   <line x1="14" y1="38" x2="76" y2="35" stroke="#C9A46A" stroke-width="2.5" stroke-linecap="round"><animate attributeName="x1" values="20;4;20" dur=".6s" repeatCount="indefinite"/></line>
   ${shadow(80,108,40,4)}${pot(80,62,64)}<ellipse cx="80" cy="62" rx="29" ry="5" fill="#FBF6EA"/><ellipse cx="80" cy="62" rx="29" ry="5" fill="none" stroke="#E9DFC6"/>
   <g fill="#FFFDF5"><circle class="f-bub" cx="66" cy="61" r="2"/><circle class="f-bub" style="animation-delay:.6s" cx="94" cy="61" r="1.8"/><circle class="f-bub" style="animation-delay:1.1s" cx="72" cy="60" r="1.4"/></g>
   <g class="hx-pop"><path d="M84 62q1-8 9-7 7 1 6 7z" fill="#FFF0B0"/><path d="M87 58q3-2 6 0" stroke="#fff" stroke-width="1.2" fill="none"/></g>${fin}`,
 g4:()=>`${indoor({wall:'gWallDark',fy:98})}
   ${fire(80,100,34)}
   <g fill="#fff" opacity=".6"><circle class="f-steam" cx="62" cy="38" r="6"/><circle class="f-steam" style="animation-delay:.9s" cx="80" cy="32" r="7"/><circle class="f-steam" style="animation-delay:1.8s" cx="98" cy="38" r="5"/></g>
   <path d="M34 54h92q-4 26-46 26T34 54z" fill="url(#gIron)"/><path d="M27 54h9M124 54h9" stroke="#2A2420" stroke-width="5" stroke-linecap="round"/>
   <ellipse cx="80" cy="54" rx="47" ry="7" fill="#2A2420"/><ellipse class="goldify" cx="80" cy="55" rx="42" ry="5" fill="#FFF7DE"/><ellipse cx="70" cy="53.6" rx="14" ry="1.6" fill="#fff" opacity=".45"/>
   <g fill="#FFE59A"><circle class="f-bub" cx="64" cy="54" r="1.6"/><circle class="f-bub" style="animation-delay:.5s" cx="92" cy="55" r="2"/><circle class="f-bub" style="animation-delay:1s" cx="80" cy="54" r="1.4"/></g>
   <g>${rot(-10,10,114,10,2.4)}<path d="M114 10L95 56" stroke="#7A4A22" stroke-width="4" stroke-linecap="round"/><path d="M113 12L96 52" stroke="#C98A46" stroke-width="1" opacity=".7"/></g>${fin}`,
 o1:()=>{let rows='';for(let r=0;r<3;r++){const y=86+r*11,s=.3+r*.1;for(let x=-4+(r%2)*12;x<170;x+=24+r*4)rows+=`<g transform="translate(${x} ${y}) scale(${s.toFixed(2)})"><ellipse cy="2" rx="18" ry="4" fill="#5E3A1A" opacity=".35"/><ellipse cx="-8" cy="-8" rx="12" ry="9" fill="url(#gBush)"/><ellipse cx="8" cy="-9" rx="12" ry="9" fill="url(#gBush)"/><ellipse cy="-16" rx="11" ry="9" fill="url(#gBush)"/><ellipse cx="-3" cy="-19" rx="5" ry="3" fill="#fff" opacity=".18"/></g>`}
  return `${outdoor({ground:'gSoil',gy:80})}${rows}
   <g class="hx-rise" style="animation-duration:2.8s"><g transform="translate(78 24)"><path d="M0 8v18M0 18l-8 9M0 18l8 8M0 20l-2 14" stroke="#C9A46A" stroke-width="1.6" fill="none"/>
     <g fill="#D6A86A" stroke="#A67A3E" stroke-width=".8"><path d="M-10 26q-4 3 0 7q4 1 4-4q0-4-4-3z"/><path d="M8 24q-4 3 0 7q4 1 4-4q0-4-4-3z"/><path d="M-3 32q-4 3 0 7q4 1 4-4q0-4-4-3z"/></g>
     <g fill="#8A5E34" opacity=".8"><circle cx="-8" cy="31" r="1.4"/><circle cx="10" cy="29" r="1.2"/></g>
     <ellipse cx="-8" cy="2" rx="10" ry="6" fill="url(#gBush)"/><ellipse cx="7" cy="-2" rx="10" ry="7" fill="url(#gBush)"/><ellipse cx="1" cy="6" rx="8" ry="5" fill="url(#gBush)"/><ellipse cx="2" cy="-5" rx="5" ry="2" fill="#fff" opacity=".22"/></g></g>
   <ellipse cx="78" cy="96" rx="26" ry="6" fill="#7A5230"/><ellipse cx="78" cy="94.5" rx="22" ry="3.6" fill="#9C6B3C"/>
   ${shadow(133,104,18,3)}<path d="M118 86h30l-4 18h-22z" fill="url(#pWeave)"/><path d="M118 86h30l-4 18h-22z" fill="url(#gGlass)" opacity=".4"/><ellipse cx="133" cy="86" rx="15" ry="4" fill="#D6A86A"/><g fill="#C48F52"><ellipse cx="128" cy="84.5" rx="3" ry="1.8"/><ellipse cx="136" cy="84" rx="3" ry="1.8"/></g>${fin}`},
 o2:()=>{sd=21;let s='';for(let i=0;i<70;i++){const x=(22+rnd()*116).toFixed(1),y=(76+rnd()*28).toFixed(1);s+=i%2?`<ellipse cx="${x}" cy="${y}" rx="2.4" ry="1.5" fill="#C98D4E" stroke="#9A6430" stroke-width=".4" transform="rotate(${(rnd()*180).toFixed(0)} ${x} ${y})"/>`:`<circle cx="${x}" cy="${y}" r="1" fill="#F7EBCB"/>`}
  let ry='';for(let i=0;i<12;i++){const a=i*Math.PI/6;ry+=`<path d="M${(80+Math.cos(a)*17).toFixed(1)} ${(24+Math.sin(a)*17).toFixed(1)}L${(80+Math.cos(a)*26).toFixed(1)} ${(24+Math.sin(a)*26).toFixed(1)}"/>`}
  return `${outdoor({sky:'gSkyHot',glow:'gGlowC',sun:false,ground:'gCourt',gy:72,far:'gHillDawn',mid:'gHillDawn'})}
   <g class="rays" stroke="#FFE07A" stroke-width="2.6" stroke-linecap="round" opacity=".9">${ry}</g><circle cx="80" cy="24" r="12" fill="#FFE07A"/><circle cx="80" cy="24" r="9" fill="#FFF6C8"/>
   ${shadow(80,106,78,3,.25)}<path d="M24 70L136 70L156 106L4 106Z" fill="url(#pWeave)"/><path d="M24 70L136 70L156 106L4 106Z" fill="#E8C98E" opacity=".45"/><path d="M24 70L136 70L156 106L4 106Z" fill="none" stroke="#9A7038" stroke-width="1.5"/>${s}
   <g stroke="#fff" stroke-width="1.5" fill="none" opacity=".75"><path class="f-heat" d="M38 64q5-4 10 0t10 0 10 0"/><path class="f-heat" style="animation-delay:.7s" d="M94 62q5-4 10 0t10 0 10 0"/></g>${fin}`},
 o3:k=>`${indoor({wall:'gWallShed',fy:60})}<rect width="160" height="8" fill="url(#gWoodDk)"/><rect x="4" y="0" width="6" height="60" fill="url(#gWoodH)"/><rect x="150" y="0" width="6" height="60" fill="url(#gWoodH)"/>
   <ellipse cx="80" cy="84" rx="58" ry="13" fill="none" stroke="#7A5230" stroke-width="6" opacity=".35"/>
   <g id="bk${k}"></g>
   ${shadow(80,92,16,2.5)}<path d="M68 66L92 66L89 92L71 92Z" fill="url(#gWoodH)"/><path d="M69 74h22M70 84h20" stroke="#4A2A12" stroke-width="1.5"/><ellipse cx="80" cy="66" rx="12" ry="3" fill="#3A2210"/><ellipse cx="80" cy="66.3" rx="9" ry="2" fill="#C9A24A"/>
   <line id="ps${k}" x1="80" y1="70" x2="86" y2="52" stroke="#A87440" stroke-width="4" stroke-linecap="round"/>
   <rect x="89" y="86" width="6" height="2" fill="#4A2A12"/><circle class="f-fall" cx="95" cy="89" r="1.4" fill="#E3B02A"/><path d="M92 92q4-6 8 0z" fill="url(#gClay)"/>
   <line id="bm${k}" x1="86" y1="52" x2="120" y2="70" stroke="#8B5A2B" stroke-width="2.4" stroke-linecap="round"/>
   <g id="fr${k}"><g id="bull${k}">${cow(0,0,1,{walk:1,noShadow:1,c:{body:'url(#gBull)',dark:'#B9AF9E',head:'url(#gBull)',neck:'#DCD4C6',leg:'#E5DED2',patch:''},udder:false,graze:false,chew:false,yoke:1})}</g></g>${fin}`,
 o4:k=>`${indoor({win:118,fy:100})}
   <rect x="54" y="-4" width="52" height="22" rx="5" fill="url(#gSteel)"/><path d="M70 18h20l-6 8h-8z" fill="url(#gSteel)"/><rect x="77" y="25" width="6" height="3" fill="#6C7279"/>
   <rect class="hx-sw" x="78.6" y="28" width="2.8" height="27" rx="1.4" fill="url(#gHoneyV)"/>
   ${shadow(80,106,22,3)}
   <clipPath id="b${k}"><path d="M74 50h12v10q14 6 14 20v16q0 8-8 8H68q-8 0-8-8V80q0-14 14-20z"/></clipPath>
   <path d="M74 50h12v10q14 6 14 20v16q0 8-8 8H68q-8 0-8-8V80q0-14 14-20z" fill="#FFF6DE" opacity=".65"/>
   <g clip-path="url(#b${k})"><g class="hx-fill"><rect x="58" y="56" width="44" height="54" fill="url(#gOil)"/></g></g>
   <path d="M74 50h12v10q14 6 14 20v16q0 8-8 8H68q-8 0-8-8V80q0-14 14-20z" fill="url(#gGlass)"/><path d="M74 50h12v10q14 6 14 20v16q0 8-8 8H68q-8 0-8-8V80q0-14 14-20z" fill="none" stroke="#D9C7A4" stroke-width=".8"/>
   <rect x="66" y="80" width="28" height="15" rx="2" fill="url(#gKraft)"/><path d="M80 82q4.5 3 0 10.5-4.5-7.5 0-10.5z" fill="#4E7A2A"/><path d="M63 70v24" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".55"/>
   <g class="hx-cap"><rect x="73" y="45" width="14" height="7" rx="2" fill="url(#gCap)"/></g>
   <path d="M118 74q16-18 30-4-16 14-30 4z" fill="url(#gLeaf)"/><path d="M120 74q12-6 26-4" stroke="#2F5A1A" stroke-width=".7" fill="none"/><path d="M14 86q10-14 24-6-12 12-24 6z" fill="url(#gLeaf)"/>
   <g fill="#C48F52"><ellipse cx="34" cy="102" rx="3.4" ry="2" transform="rotate(20 34 102)"/><ellipse cx="42" cy="104" rx="3.4" ry="2"/><ellipse cx="124" cy="103" rx="3.4" ry="2" transform="rotate(-30 124 103)"/></g>${fin}`
};
function runGhani(sv,k){
  const g=id=>sv.querySelector('#'+id+k),bull=g('bull'),bk=g('bk'),fr=g('fr'),bm=g('bm'),ps=g('ps');let th=.3,lt=performance.now(),raf;
  const step=now=>{const dt=Math.min(50,now-lt)/1000;lt=now;th+=dt*1.2;
    const s=Math.sin(th),c=Math.cos(th),x=80+56*c,y=84+12*s,sc=.12+.05*(s+1)/2,fl=s>0;
    bull.setAttribute('transform',`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(fl?-sc:sc).toFixed(3)} ${sc.toFixed(3)})`);
    const want=fl?fr:bk;if(bull.parentNode!==want)want.appendChild(bull);
    const px=(80+6*c).toFixed(1),py=(52+1.5*s).toFixed(1);ps.setAttribute('x2',px);ps.setAttribute('y2',py);bm.setAttribute('x1',px);bm.setAttribute('y1',py);
    bm.setAttribute('x2',(x+(fl?-36:36)*sc).toFixed(1));bm.setAttribute('y2',(y-112*sc).toFixed(1));raf=requestAnimationFrame(step)};
  raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf);
}
let lottieP=null;
const loadLottie=()=>lottieP||(lottieP=new Promise((ok,no)=>{if(window.lottie)return ok(window.lottie);const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js';s.onload=()=>ok(window.lottie);s.onerror=no;document.head.appendChild(s)}));

/* ---------- stories ---------- */
const STORIES=[
 {key:'honey',tab:'🍯 Raw Honey',eye:'Raw · Unheated · NMR tested',title:'From wild flowers <span class="shine">to your jar.</span>',sub:'Our bees forage forest and mustard blooms. We lift only wax-capped combs and cold-spin them — never heated, never blended.',te:'పువ్వు నుండి జాడీ వరకు',pid:1,v:1,cta:'Shop raw honey',chips:['🌼 Wild blooms','🐝 Own hives','🧪 Lab tested'],
  steps:[['Wild flowers','Bees gather nectar',T.h1],['Back to the hive','Nectar turns to honey',T.h2],['Capped combs','Hand-lifted frames',T.h3],['Cold-spun & jarred','No heat, glass jar',T.h4]]},
 {key:'ghee',tab:'🧈 A2 Bilona Ghee',eye:'Gir cow · A2 · Hand-churned',title:'From grazing Gir cows <span class="shine">to golden ghee.</span>',sub:'Free-grazing desi cows, hand-milked at dawn. Curd is bilona-churned to makkhan and slow-cooked on a wood fire.',te:'ఆవు పాల నుండి నెయ్యి వరకు',pid:3,v:1,cta:'Shop A2 ghee',chips:['🐄 Gir cows','🫙 Bilona method','🔥 Wood fire'],
  steps:[['Free grazing','Clean, open pastures',T.g1],['Hand-milked','Fresh A2 milk at dawn',T.g2],['Bilona churned','Curd → white makkhan',T.g3],['Slow-cooked','Golden, danedaar ghee',T.g4]]},
 {key:'oil',tab:'🫒 Cold-pressed Oil',eye:'Wooden ghani · Under 40°C',title:'From our fields <span class="shine">to your kitchen.</span>',sub:'Groundnut and sesame harvested by hand, sun-dried for days and pressed slowly in a bullock-turned wooden ghani.',te:'పొలం నుండి గానుగ నూనె వరకు',pid:5,v:0,cta:'Shop cold-pressed oils',chips:['🥜 Own farm','☀️ Sun-dried','🪵 Wooden ghani'],
  steps:[['Hand harvested','Groundnut & sesame',T.o1],['Sun-dried','Naturally, for days',T.o2],['Wooden ghani','Slow, cold pressing',T.o3,runGhani],['Bottled unrefined','Settled & filtered',T.o4]]}
];

/* ---------- engine ---------- */
const hero=$('#top'),tabs=$('#hxTabs'),stepsEl=$('#hxSteps'),line=$('#hxLine'),copy=$('#hxCopy'),card=$('#hxCard'),flow=$('#hxFlow');
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP=2.2,TRAVEL=.7,LAST=1.5,HOLD=2.3,TT=STEP*3+LAST+HOLD;
const H={i:-1,t:0,paused:false,inView:true,idx:-1,ready:false,stops:[],total:0};
tabs.innerHTML=STORIES.map((s,i)=>`<button class="hx-tab" role="tab" data-i="${i}">${s.tab}<i class="bar"></i></button>`).join('');
[...tabs.children].forEach(b=>b.addEventListener('click',()=>setStory(+b.dataset.i)));
const esc=s=>String(s).replace(/"/g,'&quot;');
function mediaHTML(M,alt){
  if(M.video)return `<video class="hx-media" muted loop playsinline preload="metadata" ${M.poster?`poster="${esc(M.poster)}"`:''} src="${esc(M.video)}" onerror="this.remove()"></video>`;
  if(M.img)return `<img class="hx-media img" src="${esc(M.img)}" alt="${esc(alt)}" loading="lazy" onerror="this.remove()">`;
  if(M.lottie)return `<div class="hx-media" data-lottie="${esc(M.lottie)}"></div>`;
  return '';
}
function setStory(i,first){
  i=(i+STORIES.length)%STORIES.length;H.i=i;H.t=0;H.idx=-1;H.ready=false;
  const S=STORIES[i],p=P(S.pid),v=p.v[S.v];
  [...tabs.children].forEach((b,k)=>{b.classList.toggle('on',k===i);b.setAttribute('aria-selected',k===i);b.querySelector('.bar').style.width='0'});
  $$('.hx-bg').forEach(b=>b.classList.toggle('on',b.dataset.s===S.key));hero.dataset.story=S.key;
  const fill=()=>{$('#hxEye').textContent=S.eye;$('#hxTitle').innerHTML=S.title;$('#hxSub').innerHTML=`${S.sub}<span class="te">${S.te}</span>`;const b=$('#hxShop');b.textContent=S.cta+' →';b.dataset.cat=p.cat};
  if(first)fill();else{copy.classList.add('out');setTimeout(()=>{fill();copy.classList.remove('out')},300)}
  card.classList.remove('ready','pop');void card.offsetWidth;card.classList.add('pop');
  const a=$('#hxArt');a.style.background=p.bg;a.dataset.id=p.id;
  const photo=PRODUCT_PHOTO[p.id];
  if(photo){const im=new Image();im.alt=p.name;im.onerror=()=>{a.innerHTML=art[p.cat](p.c)};im.src=photo;a.innerHTML='';a.appendChild(im)}else a.innerHTML=art[p.cat](p.c);
  $('#hxPName').textContent=p.name;$('#hxPSize').textContent=v.s;$('#hxPrice').textContent=inr(v.p);$('#hxMrp').textContent=inr(v.m);
  const add=$('#hxAdd');add.dataset.id=p.id;add.dataset.v=S.v;add.setAttribute('aria-label','Add '+p.name+' to cart');
  $$('.hx-chip').forEach((c,k)=>c.textContent=S.chips[k]);
  H.stops.forEach(f=>f());H.stops=[];
  stepsEl.classList.remove('enter');void stepsEl.offsetWidth;
  const media=HERO_MEDIA[S.key]||[];
  stepsEl.innerHTML=S.steps.map((st,k)=>`<div class="hx-step" data-k="${k}"><div class="hx-art"><svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice">${st[2](`hx${i}${k}`)}</svg>${mediaHTML(media[k]||{},st[0])}</div><b>${st[0]}</b><small>${st[1]}</small></div>`).join('');
  stepsEl.classList.add('enter');
  S.steps.forEach((st,k)=>{if(st[3])H.stops.push(st[3](stepsEl.children[k].querySelector('svg'),`hx${i}${k}`))});
  $$('[data-lottie]',stepsEl).forEach(el=>loadLottie().then(L=>{const an=L.loadAnimation({container:el,renderer:'svg',loop:true,autoplay:true,path:el.dataset.lottie});an.addEventListener('data_failed',()=>el.remove());H.stops.push(()=>an.destroy())}).catch(()=>el.remove()));
  [...stepsEl.children].forEach((el,k)=>el.addEventListener('click',()=>{H.t=k*STEP;paint(true)}));
  layout();
  if(reduce){H.t=TT-.01;paint(true)}
}
function layout(){
  const st=[...stepsEl.children];if(!st.length)return;
  const m=mobile(),lift=m?12:24,r=m?10:14;
  const pts=st.map(s=>[s.offsetLeft+s.offsetWidth/2,s.offsetTop]);
  let d=`M${pts[0][0]} ${pts[0][1]}`;
  for(let k=1;k<pts.length;k++){const[x0,y0]=pts[k-1],[x1,y1]=pts[k],dx=x1-x0;d+=` C${x0+dx*.4} ${y0-lift} ${x1-dx*.4} ${y1-lift} ${x1} ${y1}`}
  line.innerHTML=`<path class="hx-dash" d="${d}" fill="none" stroke="rgba(58,34,16,.25)" stroke-width="3" stroke-dasharray="5 7" stroke-linecap="round"/><path id="hxProg" d="${d}" fill="none" stroke="#F4A916" stroke-width="4" stroke-linecap="round"/>`+
    pts.map((p,k)=>`<g class="hx-node"><circle cx="${p[0]}" cy="${p[1]}" r="${r}"/><text x="${p[0]}" y="${p[1]+(m?3.5:4.5)}" text-anchor="middle">${k+1}</text></g>`).join('')+
    `<circle id="hxDrop" r="${m?5:7}" cx="${pts[0][0]}" cy="${pts[0][1]}"/>`;
  const pr=$('#hxProg');H.total=pr.getTotalLength();pr.style.strokeDasharray=H.total;pr.style.strokeDashoffset=H.total;
  H.idx=-1;paint(true);
}
function paint(force){
  const t=H.t;let idx,f=0;
  if(t<STEP*3){idx=Math.floor(t/STEP);const l=t-idx*STEP;f=l<STEP-TRAVEL?0:(l-(STEP-TRAVEL))/TRAVEL}else idx=3;
  const e=f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2,len=Math.min(H.total,(idx+e)/3*H.total);
  const pr=$('#hxProg'),dp=$('#hxDrop');
  if(pr&&H.total){pr.style.strokeDashoffset=H.total-len;const pt=pr.getPointAtLength(len);dp.setAttribute('cx',pt.x.toFixed(1));dp.setAttribute('cy',pt.y.toFixed(1))}
  const ready=t>=STEP*3+LAST;
  if(idx!==H.idx||ready!==H.ready||force){
    H.idx=idx;H.ready=ready;
    [...stepsEl.children].forEach((s,k)=>{s.classList.toggle('active',k===idx&&!ready);s.classList.toggle('done',k<idx||ready);
      const vd=s.querySelector('video');if(vd){if(k===idx){const pl=vd.play();if(pl)pl.catch(()=>{})}else vd.pause()}});
    $$('.hx-node').forEach((n,k)=>{n.classList.toggle('active',k===idx&&!ready);n.classList.toggle('done',k<idx||ready)});
    card.classList.toggle('ready',ready);
  }
  const b=tabs.children[H.i]&&tabs.children[H.i].querySelector('.bar');if(b)b.style.width=Math.min(100,t/TT*100)+'%';
}
let lt=performance.now();
function tick(now){
  const dt=Math.min(100,now-lt)/1000;lt=now;
  if(!reduce&&!H.paused&&H.inView&&!document.hidden){H.t+=dt;if(H.t>=TT)setStory(H.i+1);else paint()}
  requestAnimationFrame(tick);
}
flow.addEventListener('mouseenter',()=>{if(matchMedia('(hover:hover)').matches)H.paused=true});
flow.addEventListener('mouseleave',()=>H.paused=false);
new IntersectionObserver(es=>H.inView=es[0].isIntersecting,{threshold:.2}).observe(hero);
let rt;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(layout,120)});
if(document.fonts&&document.fonts.ready)document.fonts.ready.then(layout);
setStory(0,true);requestAnimationFrame(tick);
return{setStory,H};
})();
