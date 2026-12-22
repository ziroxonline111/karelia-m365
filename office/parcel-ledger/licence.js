// Licence key: bought on Gumroad, checked directly with Gumroad. Only the key is sent, never the records.
// Everything here is off until SPEC.licence holds a product ID, so the same file can sit in every add-in.
const licence=(()=>{
 const set=SPEC.licence||{},on=!!set.product
 const day=864e5,recheck=7*day,offline=30*day
 // No limit on how often a key is entered: Safari forgets what an embedded page saves when it quits, so a customer there enters it again and again.
 // Gumroad still counts each time, so a key that is passed around shows up there.
 const slot='karelia-licence-'+SPEC.slug
 let saved=null,open=false,wanted=false,canBuy=false
 const store=value=>{saved=value;try{value?localStorage.setItem(slot,JSON.stringify(value)):localStorage.removeItem(slot)}catch{}}
 const ok=()=>!on||!!saved&&Date.now()-saved.checked<offline
 const gone='This licence is no longer active. Write to hello@karelialabs.com if that is a mistake.'
 async function ask(key,first){
  let answer
  try{
   const r=await fetch('https://api.gumroad.com/v2/licenses/verify',{method:'POST',body:new URLSearchParams({product_id:set.product,license_key:key,increment_uses_count:String(first)})})
   if(r.status===429||r.status>=500)return {unreachable:true}
   answer=await r.json()
  }catch{return {unreachable:true}}
  if(!answer.success)return {no:'This key does not work for '+SPEC.name+'. Check that the whole key was copied.'}
  const p=answer.purchase||{}
  if(p.refunded||p.chargebacked||p.disputed&&!p.dispute_won||p.subscription_ended_at||p.subscription_failed_at)return {no:gone}
  return {yes:true}
 }
 function draw(){
  const box=$('licence')
  $('licenceLink').hidden=!on||!saved
  box.hidden=!on||ok()&&!open
  if(box.hidden)return box.replaceChildren()
  const buy=canBuy&&set.buy?'<a target="_blank" rel="noopener" href="'+escapeText(set.buy)+'">Buy a licence</a>':''
  // The words about buying stay together with the link, so that a phone or tablet shows neither.
  if(ok())box.innerHTML='<p>Licence active. Key ending in '+escapeText(saved.key.slice(-4))+'.</p><div class="buttons"><button id="keyRemove">Remove key</button><button id="keyClose">Close</button></div>'
  else if(open)box.innerHTML='<form id="keyForm"><label for="keyText">Licence key</label><div class="buttons"><input id="keyText" autocomplete="off" spellcheck="false" placeholder="Paste your key"><button class="primary">Activate</button></div></form><p>Your own data needs a licence key. The example works without one. '+(buy&&buy+'. The key comes with your receipt.')+'</p>'
  else box.innerHTML='<p>Your own data needs a licence key.</p><div class="buttons"><button id="keyOpen">Enter key</button>'+buy+'</div>'
  if($('keyForm'))$('keyForm').onsubmit=e=>{e.preventDefault();guarded(activate)()}
  if($('keyOpen'))$('keyOpen').onclick=()=>show()
  if($('keyClose'))$('keyClose').onclick=()=>{open=false;draw()}
  if($('keyRemove'))$('keyRemove').onclick=()=>{store(null);open=false;draw();if(report&&!preview)invalidate(),switchView('inputs')}
 }
 function show(){open=true;draw();$('licence').scrollIntoView({block:'nearest'});$('keyText')?.focus()}
 async function activate(){
  const key=$('keyText').value.trim()
  check(key.length>=8&&key.length<=100,'Paste your licence key first.')
  const a=await ask(key,true)
  check(!a.unreachable,'The key could not be checked right now. Check your internet connection and try again.')
  check(a.yes,a.no)
  store({key,checked:Date.now()});open=false;draw()
  if(wanted){wanted=false;run()}
  showMessage('Licence active. Thank you.')
 }
 // Called before a check of the user's own data. Says no by opening the key field.
 function need(){if(ok())return false;wanted=true;show();return true}
 async function start(){
  if(!on)return
  try{const old=JSON.parse(localStorage.getItem(slot));if(typeof old?.key==='string'&&Number.isFinite(old.checked))saved=old}catch{}
  $('licenceLink').onclick=e=>{e.preventDefault();show()}
  // Nothing about buying may be shown on a phone or tablet, so the link waits until Office has said where it runs.
  if(!isFile&&window.Office)Office.onReady(info=>{canBuy=!['iOS','Android'].includes(info.platform);draw()});else canBuy=true
  draw()
  if(saved&&Date.now()-saved.checked>recheck){
   const a=await ask(saved.key,false)
   if(a.yes)store({key:saved.key,checked:Date.now()})
   else if(a.no){store(null);if(report&&!preview){invalidate();switchView('inputs')}showMessage(a.no,true)}
   else if(!ok())showMessage('Connect to the internet once so that your licence can be checked.',true)
   draw()
  }
 }
 return {start,need}
})()
