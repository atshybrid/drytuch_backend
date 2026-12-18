/* ============================================================
   HexBee storefront prototype
   In Gumasta: products → storeApi.products, cart → existing cart hook,
   pay → createOrder + Razorpay/UPI intent, coupon → store coupons API.
   ============================================================ */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
const mobile=()=>window.matchMedia('(max-width:760px)').matches;
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

$$('[data-art]').forEach(el=>el.innerHTML=art[el.dataset.art]());

/* ---------- catalog (mirrors seed-hexbee.ts) ---------- */
const products=[
 {id:1,name:'Wild Forest Honey',cat:'honey',tag:'Bestseller',bg:'#FFE9A8',c:'#E08A08',rating:4.8,reviews:1240,
  desc:'Collected from wild hives at forest edges. Thick, dark and full of pollen — never heated or blended.',
  hl:['🌿 Raw & unheated','🧪 NMR tested','🐝 Wild hives','🫙 Glass jar'],
  v:[{s:'250 g',p:299,m:349},{s:'500 g',p:549,m:649},{s:'1 kg',p:999,m:1199}]},
 {id:2,name:'Raw Multiflora Honey',cat:'honey',tag:'Value pack',bg:'#FFF1C7',c:'#F2B230',rating:4.7,reviews:860,
  desc:'Light, floral honey from mustard, sunflower and seasonal blooms. Perfect for daily lemon-honey water.',
  hl:['🌼 Multiflora','🌿 Unprocessed','🧪 Lab tested','🫙 Glass jar'],
  v:[{s:'500 g',p:449,m:529},{s:'1 kg',p:899,m:1099}]},
 {id:3,name:'A2 Bilona Cow Ghee',cat:'ghee',tag:'Hand-churned',bg:'#FFF4C9',c:'#F2CD5C',rating:4.9,reviews:2310,
  desc:'Made from Gir cow A2 milk the vedic bilona way — curd churned to makkhan, slow-cooked on wood fire. Rich aroma, danedaar texture.',
  hl:['🐄 Gir cow A2','🫙 Bilona method','🔥 Wood-fire cooked','🧪 Lab tested'],
  v:[{s:'250 ml',p:549,m:649},{s:'500 ml',p:999,m:1199},{s:'1 L',p:1899,m:2299}]},
 {id:4,name:'Pure Buffalo Ghee',cat:'ghee',bg:'#FFF7DD',c:'#F7E08F',rating:4.6,reviews:540,
  desc:'Traditional buffalo ghee with a creamy white grain. Great for sweets, pulihora and everyday cooking.',
  hl:['🐃 Farm buffalo','🔥 Slow cooked','🌿 No additives','🧪 Lab tested'],
  v:[{s:'500 ml',p:749,m:849},{s:'1 L',p:1399,m:1599}]},
 {id:5,name:'Wood-pressed Groundnut Oil',cat:'oil',tag:'Ghani',bg:'#EEF4D4',c:'#D9A520',rating:4.7,reviews:1100,
  desc:'Sun-dried groundnuts crushed in a wooden ghani at low RPM. Unrefined, unfiltered goodness.',
  hl:['🪵 Wooden ghani','❄️ Under 40°C','🌿 Unrefined','🚫 No chemicals'],
  v:[{s:'1 L',p:420,m:480},{s:'5 L',p:1999,m:2299}]},
 {id:6,name:'Cold-pressed Sesame Oil',cat:'oil',bg:'#F3EEDA',c:'#B8821E',rating:4.6,reviews:420,
  desc:'Nutty, aromatic gingelly oil — ideal for tadka, pickles and oil pulling.',
  hl:['🪵 Wooden ghani','🌿 Unrefined','⚫ Black & white til','🚫 No chemicals'],
  v:[{s:'1 L',p:520,m:590}]},
 {id:7,name:'Cold-pressed Coconut Oil',cat:'oil',bg:'#F2F7E3',c:'#F2EBC9',rating:4.8,reviews:690,
  desc:'From sun-dried copra. Use for cooking, hair and skin.',
  hl:['🥥 Sun-dried copra','🪵 Wooden ghani','🌿 Unrefined','💆 Multi-use'],
  v:[{s:'500 ml',p:380,m:420},{s:'1 L',p:720,m:800}]}
];
const P=id=>products.find(p=>p.id===+id);
const COUPON={code:'HONEY10',pct:10,min:599}, FREE_AT=599, SHIP=49;

/* ---------- state ---------- */
let cart=store.get('hb_cart',{});
Object.keys(cart).forEach(k=>{const [id,v]=k.split(':');if(!P(id)||!P(id).v[v])delete cart[k]});
let coupon=null, couponNote='', filter='all', query='';
let pdp={id:1,v:0,q:1};

function totals(){
  const items=Object.entries(cart).map(([key,q])=>{const [id,v]=key.split(':');const p=P(id),vr=p.v[v];return{key,p,vr,v:+v,q,line:vr.p*q,mrp:vr.m*q}});
  const count=items.reduce((a,i)=>a+i.q,0), sub=items.reduce((a,i)=>a+i.line,0), mrp=items.reduce((a,i)=>a+i.mrp,0);
  if(coupon&&sub<COUPON.min){coupon=null;couponNote=`HONEY10 removed — add ${inr(COUPON.min-sub)} more to re-apply`}
  const disc=coupon?Math.round(sub*COUPON.pct/100):0;
  const ship=count&&sub<FREE_AT?SHIP:0;
  return{items,count,sub,mrp,disc,ship,total:sub-disc+ship,save:(mrp-sub)+disc};
}

/* ---------- product grid ---------- */
function ctaHTML(p){
  const q=cart[`${p.id}:0`]||0;
  return q?`<div class="stepper"><button data-act="dec" data-key="${p.id}:0" aria-label="Remove one">−</button><b>${q}</b><button data-act="inc" data-key="${p.id}:0" aria-label="Add one">+</button></div>`
          :`<button class="add" data-act="add" data-id="${p.id}" data-v="0">Add</button>`;
}
function renderGrid(){
  $('#grid').innerHTML=products.map((p,i)=>{const v=p.v[0],off=Math.round((1-v.p/v.m)*100);return`
  <div class="card" data-cat="${p.cat}" data-id="${p.id}" data-name="${p.name.toLowerCase()}" data-reveal style="transition-delay:${(i%4)*.07}s">
    ${p.tag?`<span class="tag">${p.tag}</span>`:''}<span class="off">${off}% OFF</span>
    <div class="media" style="background:${p.bg}">${art[p.cat](p.c)}</div>
    <div class="body"><div class="stars">★★★★★<em>${p.rating} (${p.reviews.toLocaleString('en-IN')})</em></div><h4>${p.name}</h4><div class="meta">${v.s}${p.v.length>1?` · ${p.v.length} sizes`:''}</div>
    <div class="foot"><span class="price">${inr(v.p)}<s>${inr(v.m)}</s></span><span class="cta" data-cta="${p.id}">${ctaHTML(p)}</span></div></div>
  </div>`}).join('')+`<div class="no-res" id="noRes" hidden>No products match “<span></span>”</div>`;
}
function applyFilters(){
  let shown=0;
  $$('.card').forEach(c=>{const ok=(filter==='all'||c.dataset.cat===filter)&&(!query||c.dataset.name.includes(query));c.classList.toggle('hide',!ok);if(ok)shown++});
  const nr=$('#noRes');nr.hidden=!!shown;nr.querySelector('span').textContent=query;
  $$('.chip').forEach(c=>c.classList.toggle('active',c.dataset.filter===filter));
}

/* ---------- cart ops ---------- */
function change(key,d,src){
  cart[key]=(cart[key]||0)+d;
  if(cart[key]<=0)delete cart[key];
  if(d>0){if(src)fly(src);try{navigator.vibrate&&navigator.vibrate(12)}catch(e){}}
  update();
}
function update(){
  store.set('hb_cart',cart);
  const t=totals();
  $('#navCount').textContent=t.count;
  const tb=$('#tbCount');tb.textContent=t.count;tb.dataset.n=t.count;
  document.body.classList.toggle('has-cart',t.count>0);
  $('#cbItems').textContent=`${t.count} item${t.count>1?'s':''} · ${inr(t.total)}`;
  $('#cbTotal').textContent=t.save>0?`You save ${inr(t.save)}`:'Free delivery above ₹599';
  $('#cbThumbs').innerHTML=t.items.slice(0,3).map(i=>`<i style="background:${i.p.bg}">${art[i.p.cat](i.p.c)}</i>`).join('');
  $$('[data-cta]').forEach(el=>{el.innerHTML=ctaHTML(P(el.dataset.cta))});
  renderCart(t);
}
function fly(src){
  const target=mobile()?$('#tabCart'):$('#cartBtn');
  const s=src.getBoundingClientRect(),e=target.getBoundingClientRect();
  const d=document.createElement('div');d.className='fly-dot';
  d.style.left=s.left+s.width/2-11+'px';d.style.top=s.top+s.height/2-11+'px';document.body.appendChild(d);
  const dx=e.left+e.width/2-(s.left+s.width/2),dy=e.top+e.height/2-(s.top+s.height/2);
  d.animate([{transform:'translate(0,0) scale(1)'},{transform:`translate(${dx*.5}px,${Math.min(dy,0)-120}px) scale(1.3)`,offset:.5},{transform:`translate(${dx}px,${dy}px) scale(.3)`}],{duration:750,easing:'cubic-bezier(.5,0,.3,1)'}).onfinish=()=>{
    d.remove();target.classList.remove('bump');void target.offsetWidth;target.classList.add('bump');
  };
}

/* ---------- sheets ---------- */
let openId=null;
function openSheet(id){
  if(openId&&openId!==id)$('#'+openId).classList.remove('open');
  openId=id;$('#'+id).classList.add('open');$('#overlay').classList.add('open');
  document.body.classList.add('sheet-open');document.body.style.overflow='hidden';
}
function closeSheet(){
  if(!openId)return;
  const s=$('#'+openId);s.classList.remove('open');s.style.transform='';
  $('#overlay').classList.remove('open');document.body.classList.remove('sheet-open');document.body.style.overflow='';
  if(openId==='cartSheet'&&!$('#cartSuccess').hidden){$('#cartSuccess').hidden=true;update()}
  openId=null;setTab('home');
}
/* drag-down to close (mobile) */
$$('.sheet').forEach(sh=>{
  const h=sh.querySelector('.sheet-top');let y0=null,dy=0;
  h.addEventListener('touchstart',e=>{if(!mobile())return;y0=e.touches[0].clientY;dy=0;sh.style.transition='none'},{passive:true});
  h.addEventListener('touchmove',e=>{if(y0===null)return;dy=Math.max(0,e.touches[0].clientY-y0);sh.style.transform=`translateY(${dy}px)`},{passive:true});
  h.addEventListener('touchend',()=>{if(y0===null)return;sh.style.transition='';y0=null;if(dy>110)closeSheet();else sh.style.transform=''});
});

/* ---------- PDP ---------- */
function openPdp(id){pdp={id:+id,v:0,q:1};renderPdp();openSheet('pdpSheet');$('#pdpBody').scrollTop=0}
function renderPdp(){
  const p=P(pdp.id),v=p.v[pdp.v],off=Math.round((1-v.p/v.m)*100);
  $('#pdpBody').innerHTML=`<div class="pdp">
    <div class="pdp-media" style="background:${p.bg}">${p.tag?`<span class="tag">${p.tag}</span>`:''}${art[p.cat](p.c)}</div>
    <h3>${p.name}</h3>
    <div class="rate"><b>★ ${p.rating}</b>${p.reviews.toLocaleString('en-IN')} ratings · Verified buyers</div>
    <div class="pp"><b>${inr(v.p)}</b><s>${inr(v.m)}</s><em>${off}% off</em></div>
    <small class="tax">Inclusive of all taxes</small>
    <span class="lbl">Choose size</span>
    <div class="vars">${p.v.map((x,i)=>`<button class="var ${i===pdp.v?'on':''}" data-act="pdp-var" data-v="${i}"><b>${x.s}</b><span>${inr(x.p)}</span></button>`).join('')}</div>
    <span class="lbl">Why you'll love it</span>
    <div class="hl">${p.hl.map(h=>`<div>${h}</div>`).join('')}</div>
    <span class="lbl">About</span>
    <p class="desc">${p.desc}</p>
    <div class="dlv">🚚 <span>${pinSaved?`Delivery to ${pinSaved} by <b>tomorrow</b>`:'Next-day delivery in Hyderabad · free above ₹599'}</span></div>
  </div>`;
  $('#pdpQty').textContent=pdp.q;
  $('#pdpBuy').textContent=`Buy now · ${inr(v.p*pdp.q)}`;
}

/* ---------- cart / checkout render ---------- */
function renderCart(t=totals()){
  if(!$('#cartSuccess').hidden)return;
  const empty=!t.count;
  $('#cartEmpty').hidden=!empty;$('#cartMain').hidden=empty;$('#cartFoot').style.display=empty?'none':'';
  $('#cartTitle').innerHTML=empty?'Your cart':`Checkout <small>${t.count} item${t.count>1?'s':''}</small>`;
  if(empty)return;
  const need=FREE_AT-t.sub;
  $('#shipBar').className='shipbar'+(need<=0?' done':'');
  $('#shipBar').innerHTML=need>0?`Add <b>${inr(need)}</b> more for <b>FREE delivery</b> 🚚<div class="bar"><i style="width:${Math.min(100,t.sub/FREE_AT*100)}%"></i></div>`:`🎉 Yay! You've unlocked <b>FREE delivery</b>`;
  $('#ciItems').innerHTML=t.items.map(i=>`<div class="ci">
    <div class="th" style="background:${i.p.bg}">${art[i.p.cat](i.p.c)}</div>
    <div class="nm"><b>${i.p.name}</b><span>${i.vr.s}</span><em>${inr(i.line)} <s style="color:#8A6A4B;font-weight:600;font-size:.75rem">${inr(i.mrp)}</s></em></div>
    <div class="stepper"><button data-act="dec" data-key="${i.key}">−</button><b>${i.q}</b><button data-act="inc" data-key="${i.key}">+</button></div></div>`).join('');
  $('#couponSec').innerHTML=coupon
    ?`<div class="cp-on">🏷️ ${COUPON.code} applied · you save ${inr(t.disc)}<button data-act="rm-coupon">Remove</button></div>`
    :`<h5>🏷️ Coupons &amp; offers</h5><div class="cp-row"><input id="cpIn" placeholder="Enter coupon code" autocomplete="off"/><button data-act="apply-coupon">Apply</button></div>
      <button class="cp-sug" data-act="sug-coupon"><span>⬢</span><span><b>${COUPON.code}</b> · 10% off on orders above ₹599 ${t.sub<COUPON.min?`<br><small>Add ${inr(COUPON.min-t.sub)} more to unlock</small>`:''}</span><b style="margin-left:auto">APPLY</b></button>${couponNote?`<div class="cp-note">${couponNote}</div>`:''}`;
  $('#ciBill').innerHTML=`<div><span>Item total (MRP)</span><span>${inr(t.mrp)}</span></div>
    <div class="dis"><span>Product discount</span><span>−${inr(t.mrp-t.sub)}</span></div>
    ${t.disc?`<div class="dis"><span>Coupon ${COUPON.code}</span><span>−${inr(t.disc)}</span></div>`:''}
    <div><span>Delivery fee</span><span>${t.ship?inr(t.ship):'<b style="color:#2F8F46">FREE</b>'}</span></div>
    <div class="tot"><span>To pay</span><span>${inr(t.total)}</span></div>
    ${t.save>0?`<div class="save">🎉 You're saving ${inr(t.save)} on this order</div>`:''}`;
  $('#footTotal').textContent=inr(t.total);
  setPayLabel(t);
}
function setPayLabel(t=totals()){
  const m=document.querySelector('input[name=pay]:checked').value;
  $('#payBtn').innerHTML=m==='cod'?`Place order · ${inr(t.total)}`:`Pay ${inr(t.total)} · ${m==='upi'?'UPI':'Card'}`;
}
function openCart(){
  const a=store.get('hb_addr',null);
  if(a&&!$('#fMobile').value){$('#fMobile').value=a.mobile;$('#fName').value=a.name;$('#fPin').value=a.pin;$('#fCity').value=a.city;$('#fAddr').value=a.addr;$('#savedTag').hidden=false;pinCheck($('#fPin').value,$('#pinMsg'))}
  else if(pinSaved&&!$('#fPin').value){$('#fPin').value=pinSaved;pinCheck(pinSaved,$('#pinMsg'))}
  renderCart();openSheet('cartSheet');setTab('cart');
}

/* ---------- pincode ---------- */
let pinSaved=store.get('hb_pin','');
function pinCheck(v,msgEl){
  v=(v||'').replace(/\D/g,'');
  if(v.length<6){msgEl.textContent='';msgEl.className='pin-msg';return null}
  let city='',ok=true,txt;
  if(/^50[0-2]/.test(v)){city='Hyderabad';txt='✓ Next-day delivery available'}
  else if(/^5[0-3]/.test(v)){city=/^5[0-0]/.test(v)?'Telangana':'Andhra Pradesh';txt='✓ Delivery in 2–3 days'}
  else if(/^[1-8]/.test(v)){txt='Delivery in 3–5 days';ok='warn'}
  else{txt='Not serviceable yet';ok=false}
  msgEl.textContent=txt;msgEl.className='pin-msg '+(ok===true?'ok':'warn');
  return{city,ok};
}
function setPinLabel(){$$('.pinLabel').forEach(e=>e.textContent=pinSaved||'Add pincode')}
$('#fPin').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\D/g,'');const r=pinCheck(e.target.value,$('#pinMsg'));if(r&&r.city&&!$('#fCity').value)$('#fCity').value=r.city});
$('#pinOnly').addEventListener('input',e=>{e.target.value=e.target.value.replace(/\D/g,'');pinCheck(e.target.value,$('#pinOnlyMsg'))});
$('#fMobile').addEventListener('input',e=>e.target.value=e.target.value.replace(/\D/g,''));
$$('input[name=pay]').forEach(r=>r.addEventListener('change',()=>setPayLabel()));
['fMobile','fName','fPin','fAddr'].forEach(id=>$('#'+id).addEventListener('input',()=>$('#'+id).closest('.field').classList.remove('err')));

/* ---------- pay ---------- */
function validate(){
  const rules=[['wMobile',/^[6-9]\d{9}$/.test($('#fMobile').value)],['wName',$('#fName').value.trim().length>=2],['wPin',/^\d{6}$/.test($('#fPin').value)],['wAddr',$('#fAddr').value.trim().length>=8]];
  let first=null;
  rules.forEach(([w,ok])=>{const el=$('#'+w);el.classList.remove('err');if(!ok){void el.offsetWidth;el.classList.add('err');first=first||el}});
  if(first){first.scrollIntoView({behavior:'smooth',block:'center'});toast('Please complete delivery details');return false}
  return true;
}
function pay(){
  if(!validate())return;
  const t=totals(),m=document.querySelector('input[name=pay]:checked').value,slot=document.querySelector('input[name=slot]:checked').value;
  const b=$('#payBtn');b.disabled=true;b.innerHTML=`<span class="spin"></span>${m==='upi'?'Opening UPI app…':m==='card'?'Securing payment…':'Placing order…'}`;
  setTimeout(()=>{
    const addr={mobile:$('#fMobile').value,name:$('#fName').value.trim(),pin:$('#fPin').value,city:$('#fCity').value,addr:$('#fAddr').value.trim()};
    store.set('hb_addr',addr);pinSaved=addr.pin;store.set('hb_pin',pinSaved);setPinLabel();
    const oid='HB'+String(Date.now()).slice(-6);
    $('#cartMain').hidden=true;$('#cartFoot').style.display='none';$('#cartTitle').textContent='Order confirmed';
    const s=$('#cartSuccess');s.hidden=false;
    s.innerHTML=`<svg class="ok-hex" viewBox="0 0 120 120"><path class="hx" d="M60 8l45 26v52l-45 26-45-26V34z" fill="#FFF4DA" stroke="#F4A916" stroke-width="6" stroke-linejoin="round"/><path class="tick" d="M40 62l14 14 28-30" fill="none" stroke="#2F8F46" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>
      <h4>Order placed! 🎉</h4><p>Thank you, ${addr.name.split(' ')[0]}. ${m==='cod'?'Pay '+inr(t.total)+' on delivery.':'Payment of '+inr(t.total)+' received.'}</p>
      <span class="oid">#${oid}</span>
      <div class="track">
        <div class="on"><i></i><span>Order confirmed<small>Just now</small></span></div>
        <div><i></i><span>Packed fresh at farm<small>Today evening</small></span></div>
        <div><i></i><span>Out for delivery<small>${slot}</small></span></div>
        <div><i></i><span>Delivered to ${addr.city||addr.pin}<small>${addr.addr.slice(0,40)}${addr.addr.length>40?'…':''}</small></span></div>
      </div>
      <button class="btn btn-primary" style="width:100%" data-act="shop-more">Continue shopping</button>`;
    confetti(s);
    cart={};coupon=null;couponNote='';b.disabled=false;
    store.set('hb_cart',cart);
    const tt=totals();$('#navCount').textContent=0;$('#tbCount').textContent=0;$('#tbCount').dataset.n=0;document.body.classList.remove('has-cart');
    $$('[data-cta]').forEach(el=>el.innerHTML=ctaHTML(P(el.dataset.cta)));
    $('#cartBody').scrollTop=0;
  },1500);
}
function confetti(host){
  const cols=['#F4A916','#4E7A2A','#D97A06','#FFC83D','#B7472A'];
  for(let i=0;i<26;i++){const c=document.createElement('i');c.className='confetti';c.style.left='50%';c.style.top='60px';c.style.background=cols[i%5];
    c.style.setProperty('--dx',(Math.random()*320-160)+'px');c.style.setProperty('--dy',(Math.random()*260-40)+'px');c.style.animationDelay=Math.random()*.2+'s';host.appendChild(c);setTimeout(()=>c.remove(),2000)}
}

/* ---------- one click handler for everything ---------- */
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-act]');
  if(!a){const card=e.target.closest('.card');if(card)openPdp(card.dataset.id);return}
  const act=a.dataset.act;
  switch(act){
    case'add':change(`${a.dataset.id}:${a.dataset.v}`,1,a);toast(`${P(a.dataset.id).name} added`);break;
    case'inc':change(a.dataset.key,1,a);break;
    case'dec':change(a.dataset.key,-1);break;
    case'pdp':openPdp(a.dataset.id);break;
    case'pdp-var':pdp.v=+a.dataset.v;renderPdp();break;
    case'pdp-inc':pdp.q=Math.min(20,pdp.q+1);renderPdp();break;
    case'pdp-dec':pdp.q=Math.max(1,pdp.q-1);renderPdp();break;
    case'pdp-add':change(`${pdp.id}:${pdp.v}`,pdp.q,a);toast(`${P(pdp.id).name} · ${P(pdp.id).v[pdp.v].s} added`);closeSheet();break;
    case'pdp-buy':change(`${pdp.id}:${pdp.v}`,pdp.q);openCart();setTimeout(()=>$('#addrSec').scrollIntoView({behavior:'smooth',block:'start'}),450);break;
    case'cart-open':openCart();break;
    case'close':closeSheet();break;
    case'shop-more':closeSheet();document.getElementById('products').scrollIntoView({behavior:'smooth'});break;
    case'apply-coupon':case'sug-coupon':{
      const code=act==='sug-coupon'?COUPON.code:($('#cpIn').value||'').trim().toUpperCase();
      const t=totals();
      if(code!==COUPON.code){toast('Invalid coupon code');break}
      if(t.sub<COUPON.min){toast(`Add ${inr(COUPON.min-t.sub)} more to use ${COUPON.code}`);break}
      coupon=COUPON.code;couponNote='';update();toast(`🎉 ${COUPON.code} applied`);break}
    case'rm-coupon':coupon=null;couponNote='';update();break;
    case'scroll-bill':$('#billSec').scrollIntoView({behavior:'smooth',block:'center'});break;
    case'pay':pay();break;
    case'hx-shop':filter=a.dataset.cat;applyFilters();$('#products').scrollIntoView({behavior:'smooth'});break;
    case'copy-code':try{navigator.clipboard.writeText(COUPON.code)}catch(err){}toast('Coupon HONEY10 copied 🎉');break;
    case'pin-sheet':$('#pinOnly').value=pinSaved;pinCheck(pinSaved,$('#pinOnlyMsg'));openSheet('pinSheet');setTimeout(()=>$('#pinOnly').focus(),350);break;
    case'pin-save':{const v=$('#pinOnly').value;if(!/^\d{6}$/.test(v)){toast('Enter a 6-digit pincode');break}
      pinSaved=v;store.set('hb_pin',v);setPinLabel();if(!$('#fPin').value){$('#fPin').value=v;pinCheck(v,$('#pinMsg'))}closeSheet();toast(`📍 Delivering to ${v}`);break}
  }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});

/* ---------- filters & search ---------- */
$$('.chip').forEach(c=>c.addEventListener('click',()=>{filter=c.dataset.filter;applyFilters()}));
$$('[data-filter-link]').forEach(a=>a.addEventListener('click',()=>{filter=a.dataset.filterLink;applyFilters();$('#products').scrollIntoView({behavior:'smooth'})}));
$$('.q').forEach(inp=>{
  inp.addEventListener('input',()=>{query=inp.value.trim().toLowerCase();$$('.q').forEach(o=>{if(o!==inp)o.value=inp.value});applyFilters()});
  inp.addEventListener('keydown',e=>{if(e.key==='Enter'){inp.blur();$('#products').scrollIntoView({behavior:'smooth'})}});
});

/* ---------- tab bar ---------- */
function setTab(t){$$('.tabbar button').forEach(b=>b.classList.toggle('on',b.dataset.tab===t))}
$$('.tabbar button').forEach(b=>b.addEventListener('click',()=>{
  const t=b.dataset.tab;
  if(t==='cart'){openCart();return}
  closeSheet();setTab(t);
  if(t==='home')window.scrollTo({top:0,behavior:'smooth'});
  if(t==='cats')$('#cats').scrollIntoView({behavior:'smooth'});
  if(t==='search'){window.scrollTo({top:0,behavior:'smooth'});setTimeout(()=>$('#mSearch').focus(),300)}
  if(t==='account')toast('Login with mobile OTP — connects to Gumasta auth');
}));

/* ---------- misc ---------- */
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),1800)}
const mq=$('#marquee');mq.innerHTML+=mq.innerHTML;
renderGrid();applyFilters();setPinLabel();update();
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
$$('[data-reveal]').forEach(el=>io.observe(el));
$$('[data-count]').forEach(el=>{
  const end=+el.dataset.count,suf=el.dataset.suffix||(end>999?'+':'');let st=null;
  const step=ts=>{if(st===null)st=ts;const p=Math.min((ts-st)/1600,1);el.textContent=Math.round(end*(1-Math.pow(1-p,3))).toLocaleString('en-IN')+suf;if(p<1)requestAnimationFrame(step)};
  setTimeout(()=>requestAnimationFrame(step),400);
});
