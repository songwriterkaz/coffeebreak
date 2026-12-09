window.CB_STORE_KEY=window.CB_STORE_KEY||'homewares';
// Coffeebreak manual-order helper. Customer pays this store; Karen then buys the item on the
// supplier's public website and ships it to the customer's address.
// sale price = supplierPrice + supplierShipping (if known) + profit (minimum $10).
(function(){
var MIN=10;
function r2(n){return Math.round(n*100)/100}
function sale(p){if(!p||p.supplierPrice==null)return null;return r2(+p.supplierPrice+(+p.supplierShipping||0)+Math.max(+p.profit||0,MIN))}
function money(n){return n==null?'n/a':'$'+(+n).toFixed(2)}
function text(o){
 var c=o.customer||{},L=[];
 L.push((o.store||'COFFEEBREAK')+' ORDER'+(o.orderId?' '+o.orderId:' REQUEST (not paid yet)'));
 L.push('');L.push('CUSTOMER (ship to this address)');
 L.push('Name: '+(c.name||''));L.push('Delivery address: '+(c.address||''));L.push('Phone: '+(c.phone||''));L.push('Email: '+(c.email||''));
 if(o.extra)L.push(o.extra);
 L.push('');L.push('ITEMS');
 var tp=0,tc=0,miss=0;
 (o.items||[]).forEach(function(it,i){var q=it.qty||1,sp=it.supplierPrice,sh=+it.supplierShipping||0,s=it.salePrice;
  L.push((i+1)+'. '+it.title+(q>1?' x'+q:'')+(it.options?' ('+it.options+')':''));
  if(it.supplierUrl&&/^https?:/.test(it.supplierUrl))L.push('   Order link on file');else if(it.supplierUrl)L.push('   Stock ref on file');else{L.push('   Stock ref missing. Confirm the fixture before ordering');miss++}
  if(sp==null&&it.supplierUrl&&!/^https?:/.test(it.supplierUrl)){L.push('   Sale price: '+(s==null?'price on request':money(s*q)));if(s!=null)tc+=s*q;return}
  L.push('   Cost on file: '+(sp==null?'unknown':money(sp*q))+(sh?' plus freight allowance '+money(sh*q):''));
  L.push('   Sale price: '+(s==null?'price on request':money(s*q)));
  if(sp!=null&&s!=null){var pr=r2((s-sp-sh)*q);tp+=pr;L.push('   Profit: '+money(pr))}else L.push('   Profit: unknown');
  if(s!=null)tc+=s*q;});
 L.push('');L.push('Customer total: '+money(r2(o.total!=null?o.total:tc)));L.push('Your profit (known items): '+money(r2(tp)));
 if(miss)L.push('WARNING: '+miss+' item(s) have no stock ref.');
 L.push('');L.push('CHECKLIST');L.push('1. Match the stock ref in the private file 2. Add to the order 3. Ship to the customer address above 4. Pay 5. Email the customer the tracking');
 return L.join('\n');}
function mail(subject,body,email){var u='mailto:'+(email||'darkokaz@gmx.com')+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);window.__lastMail=u;(window.__cbNav?window.__cbNav(u):location.href=u)}
function logo(){try{if(document.getElementById('cb-logo'))return;var h=document.querySelector('header');if(!h||h.querySelector('img[alt*="Coffeebreak"]'))return;var i=document.createElement('img');i.id='cb-logo';i.src='../shoes/cb-logo.jpg';i.alt='Coffeebreak logo';i.style.cssText='height:64px;width:64px;border-radius:50%;object-fit:cover;display:block;margin:0 auto 6px';h.insertBefore(i,h.firstChild)}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',logo);else logo();
window.CBOrder={EMAIL:'darkokaz@gmx.com',MIN_PROFIT:MIN,sale:sale,text:text,mail:mail,money:money};
})();
