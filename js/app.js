
// ------- Pricing + Floating logic --------
const BASE_PRICES={
  "gaming.casual":1500,"gaming.duo":2200,"gaming.vip":5500,
  "wifi.hour":500,"wifi.day":2500,"wifi.week":12000,
  "snooker.game":700,"snooker.hour":1800,"snooker.league":5000,
  "workspace.hour":800,"workspace.day":3000,"workspace.booth":6500
};
let floating=true; const MAX_MOVE=.15;
function formatNaira(n){return "₦"+n.toLocaleString();}
function updatePrices(t=Date.now()){
  document.querySelectorAll('.price[data-price-key]').forEach(el=>{
    const key=el.getAttribute('data-price-key'); const base=BASE_PRICES[key]||0;
    if(!floating){ el.textContent=formatNaira(base); return; }
    const seed=Math.abs(Math.sin((t/60000)+[...key].reduce((a,c)=>a+c.charCodeAt(0),0)));
    const delta=(seed-.5)*2*MAX_MOVE;
    const price=Math.round(base*(1+delta)/50)*50;
    el.textContent=formatNaira(price);
  });
}
setInterval(()=>updatePrices(),5000); updatePrices();
document.getElementById('floatToggle')?.addEventListener('change',e=>{floating=e.target.checked;updatePrices();});

// ------- Payment + WhatsApp Confirm --------
const WEBHOOK_URL=""; // optional: your server endpoint
const PAYSTACK_PUBLIC_KEY=""; // put your live key when ready
const FLUTTER_PUBLIC_KEY=""; // put your live key when ready
const adminNumber="+2349163161185";

function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s);});}

async function ensureGateway(gw){
  if(gw==='paystack'&&PAYSTACK_PUBLIC_KEY){
    if(!window.PaystackPop) await loadScript('https://js.paystack.co/v1/inline.js');
    return true;
  }
  if(gw==='flutter'&&FLUTTER_PUBLIC_KEY){
    if(!window.FlutterwaveCheckout) await loadScript('https://checkout.flutterwave.com/v3.js');
    return true;
  }
  alert('Add your public key in js/app.js first.'); return false;
}

function currentAmount(){
  const form=document.getElementById('bookingForm');
  if(!form) return 0;
  const fd=new FormData(form);
  const service=fd.get('service');
  const hours=Number(fd.get('hours')||1);
  const map={'Gaming':'gaming.casual','Wi‑Fi':'wifi.hour','Snooker':'snooker.hour','Workspace':'workspace.hour','Booth':'workspace.booth'};
  const key=map[service]||'workspace.hour';
  const el=document.querySelector(`.price[data-price-key="${key}"]`);
  if(!el) return BASE_PRICES[key] || 0;
  let amt=Number(el.textContent.replace(/[^\d]/g,''))||BASE_PRICES[key]||0;
  if(['gaming.casual','wifi.hour','snooker.hour','workspace.hour'].includes(key)) amt*=Math.max(1,hours);
  return amt;
}

async function afterPayment(gateway,ref){
  const form=document.getElementById('bookingForm'); if(!form) return;
  const fd=new FormData(form); const payload=Object.fromEntries(fd.entries());
  payload.amount=currentAmount(); payload.gateway=gateway; payload.reference=ref; payload.timestamp=new Date().toISOString();
  const status=document.getElementById('status')||{textContent:''};
  try{
    if(WEBHOOK_URL){ await fetch(WEBHOOK_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}); }
    status.textContent='Payment confirmed ✔ — booking saved.';
  }catch(e){ status.textContent='Paid ✔ but failed to submit online.'; }
  setTimeout(()=>status.textContent='',5000);

  // Admin WhatsApp
  const msg=encodeURIComponent(`New Booking — Tuyota Hub\nName: ${payload.name}\nPhone: ${payload.phone}\nService: ${payload.service}\nDate: ${payload.date} ${payload.time} (${payload.hours}h)\nAmount: ₦${(payload.amount).toLocaleString()}\nGateway: ${gateway}\nRef: ${ref}\nNotes: ${payload.notes||''}`);
  window.open(`https://wa.me/${adminNumber.replace(/[^+\d]/g,'')}?text=${msg}`,'_blank');

  // Customer WhatsApp
  if(payload.whatsapp){
    const cust=encodeURIComponent(`Hi ${payload.name}, your Tuyota Hub booking is confirmed.\nService: ${payload.service}\nWhen: ${payload.date} ${payload.time} (${payload.hours}h)\nAmount: ₦${(payload.amount).toLocaleString()}\nRef: ${ref}`);
    window.open(`https://wa.me/${payload.whatsapp.replace(/[^+\d]/g,'')}?text=${cust}`,'_blank');
  }
}

// Paystack
document.getElementById('paystackBtn')?.addEventListener('click',async()=>{
  if(!(await ensureGateway('paystack'))) return;
  const amount=currentAmount(); if(!amount){ alert('Select service and ensure a price is visible.'); return; }
  const email=(new FormData(document.getElementById('bookingForm'))).get('email')||'guest@tuyota.local';
  const ref='TH-'+Date.now();
  const handler=PaystackPop.setup({key:PAYSTACK_PUBLIC_KEY,email,amount:amount*100,currency:'NGN',ref,callback:resp=>afterPayment('Paystack',resp.reference||ref)});
  handler.openIframe();
});

// Flutterwave
document.getElementById('flutterBtn')?.addEventListener('click',async()=>{
  if(!(await ensureGateway('flutter'))) return;
  const amount=currentAmount(); if(!amount){ alert('Select service and ensure a price is visible.'); return; }
  const fd=new FormData(document.getElementById('bookingForm'));
  const email=fd.get('email')||'guest@tuyota.local'; const name=fd.get('name')||'Guest';
  FlutterwaveCheckout({public_key:FLUTTER_PUBLIC_KEY,tx_ref:'TH-'+Date.now(),amount:amount,currency:'NGN',payment_options:'card,ussd,banktransfer',customer:{email,name},callback:d=>afterPayment('Flutterwave',d.tx_ref)});
});

// OPay transfer modal + WhatsApp proof
const opayBtn=document.getElementById('opayBtn');
const modal=document.getElementById('opayModal');
const closeModal=document.getElementById('closeModal');
const openWA=document.getElementById('openWA');
if(opayBtn&&modal){
  opayBtn.addEventListener('click',()=>{
    const amt=currentAmount();
    document.getElementById('opayAmt').textContent=`Amount: ${formatNaira(amt)} (add your name in description)`;
    modal.style.display='flex';
  });
  closeModal?.addEventListener('click',()=> modal.style.display='none');
  openWA?.addEventListener('click',()=>{
    const fd=new FormData(document.getElementById('bookingForm'));
    const msg=encodeURIComponent(`OPay Transfer Proof — Tuyota Hub\nName: ${fd.get('name')}\nPhone: ${fd.get('phone')}\nService: ${fd.get('service')}\nAmount: ${formatNaira(currentAmount())}`);
    window.open(`https://wa.me/${adminNumber.replace(/[^+\d]/g,'')}?text=${msg}`,'_blank');
  });
}

// Simple submit (no payment)
document.getElementById('send')?.addEventListener('click',e=>{
  e.preventDefault();
  const s=document.getElementById('status'); if(s){ s.textContent='Thanks! We will confirm on WhatsApp.'; setTimeout(()=>s.textContent='',4000); }
});
