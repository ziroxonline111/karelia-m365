'use strict'
const $=id=>document.getElementById(id)
const check=(ok,message)=>{if(!ok)throw new Error(message)}
const key=(...items)=>JSON.stringify(items)
const many=(n,word)=>n.toLocaleString('en-US')+' '+word+(n===1?'':'s')
const escapeText=s=>String(s??'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]))
const whole=(s,min=0,max=10000)=>{
 check(/^\d+$/.test(s)&&Number(s)>=min&&Number(s)<=max,'Use a whole number between '+min+' and '+max+'. Check '+s+'.')
 return Number(s)
}
function cents(s,signed=false){
 check((signed?/^-?\d{1,7}(?:\.\d{1,2})?$/:/^\d{1,7}(?:\.\d{1,2})?$/).test(s),'Use amounts up to 9,999,999.99 with a decimal point and no grouping. Check '+s+'.')
 return Math.round(Number(s)*100)
}
function unique(list,id,name){
 const out=new Map()
 for(const item of list){const k=id(item);check(!out.has(k),'Duplicate '+name+' at '+String(k).slice(0,90)+'. Resolve it before continuing.');out.set(k,item)}
 return out
}
function result(rows,stats,note){
 const priority={review:0,note:1,ok:2}
 return {rows:rows.sort((a,b)=>priority[a[0]]-priority[b[0]]),stats,note}
}
const headers=i=>SPEC.inputs[i].sample.split('\n')[0].split(',')
const csv=arr=>Papa.unparse(arr,{newline:'\r\n',quotes:true})
const plain=arr=>Papa.unparse(arr,{newline:'\n'})
function parseTable(input,i){
 const raw=input.replace(/^\uFEFF/,'').replace(/^[\r\n]+|[\r\n]+$/g,'')
 const s=SPEC.inputs[i],fields=headers(i)
 check(raw&&raw.length<=8000000,'Add '+s.name+' before continuing. Maximum text size is 8 million characters.')
 const first=raw.split(/\r?\n/)[0],delimiter=first.includes('\t')?'\t':first.includes(';')?';':','
 const parsed=Papa.parse(raw,{delimiter,skipEmptyLines:'greedy',dynamicTyping:false})
 check(!parsed.errors.length,s.name+' has a CSV formatting error. Check quotes near row '+((parsed.errors[0]?.row||0)+1)+'.')
 let labels=parsed.data.shift().map(x=>x.trim().toLowerCase().replace(/ /g,'_'))
 check(labels.length===new Set(labels).size,s.name+' has duplicate column names.')
 for(const f of fields)check(labels.includes(f),s.name+' needs a '+f+' column. Use the headings from Example CSV.')
 check(parsed.data.length||s.mode==='bid',s.name+' has no data rows.')
 check(parsed.data.length<=20000,s.name+' has more than 20,000 rows. Split the report first.')
 const optional={slides:['text','notes'],deck:['text','media'],base:['text','media'],pdf:fields.slice(1),holds:['reply_by']}
 if(SPEC.slug==='speaker-sweep'&&i===0)optional.grid=['former']
 return parsed.data.map((a,n)=>{
  check(a.length===labels.length,s.name+' row '+(n+2)+' has '+a.length+' fields instead of '+labels.length+'.')
  const row={}
  for(const f of fields){
   const value=a[labels.indexOf(f)].trim()
   check(value||optional[s.mode]?.includes(f),s.name+' row '+(n+2)+' needs '+f+'.')
   row[f]=value
  }
  return row
 })
}
const icon=(d,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>'
const modeLabels={review:'Review',ok:'Matched',note:'Note'}
const isFile=location.protocol==='file:'
let hostReady=false,onPhone=false,preview=false,report=null,filter='all',shown=40,pending=false,revision=0
function showMessage(message='',error=false){
 $('message').textContent=message
 $('message').className=error?'error':'notice'
 $('message').hidden=!message
}
function guarded(action){
 return async(...args)=>{
  if(pending)return
  pending=true
  document.body.setAttribute('aria-busy','true')
  try{showMessage();await action(...args)}
  catch(e){showMessage(e.message||'Unable to complete that action. Check the source file.',true);$('message').scrollIntoView({block:'nearest'})}
  finally{pending=false;document.body.removeAttribute('aria-busy')}
 }
}
function download(name,data,type='text/csv;charset=utf-8'){
 const url=URL.createObjectURL(new Blob(['\uFEFF',data],{type}))
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000)
}
function invalidate(){
 revision++;report=null;preview=false
 $('work').hidden=true;$('sampleBadge').hidden=true;$('run').disabled=false
 $('blank').hidden=false;showMessage()
}
// How many data rows each input holds, so that a cut-off import is noticed.
let counting=0
function tally(){
 clearTimeout(counting)
 counting=setTimeout(()=>SPEC.inputs.forEach((s,i)=>{
  const n=Math.max(0,Papa.parse($('t'+i).value.trim(),{skipEmptyLines:'greedy'}).data.length-1)
  $('n'+i).textContent=n?n.toLocaleString('en-US')+(n===1?' row':' rows'):''
 }),120)
}
function switchView(view){
 const form=view==='inputs'
 $('form').hidden=!form;$('output').hidden=form
 $('inputs').setAttribute('aria-pressed',String(form));$('results').setAttribute('aria-pressed',String(!form))
 $('results').disabled=!report;tally()
 $('results').textContent='Results'+(report?' ('+report.rows.length+')':'')
}
// Outlook reloads the pane for every message. Keep the open work in this window's session storage and bring it back.
const memory='karelia-office-'+SPEC.slug,extras=['asOf','sourceFormat','targetFormat']
// The attachments of a message are never kept: they belong to that message only.
const ofMessage=i=>SPEC.inputs[i].mode==='files'
let settled=false,waiting=0
function remember(){
 clearTimeout(waiting)
 if(!settled)return
 try{
  const inputs=SPEC.inputs.map((s,i)=>ofMessage(i)&&!preview?headers(i).join(',')+'\n':$('t'+i).value)
  if(!report&&inputs.every((t,i)=>t.trim()===headers(i).join(',')))return sessionStorage.removeItem(memory)
  sessionStorage.setItem(memory,JSON.stringify({at:Date.now(),inputs,options:extras.map(id=>$(id)?.value??null),done:!!report,sample:preview,filter,results:!$('output').hidden}))
 }catch{try{sessionStorage.removeItem(memory)}catch{}}
}
const rememberSoon=()=>{clearTimeout(waiting);waiting=setTimeout(remember,350)}
// What was typed just before the pane closes is kept too.
addEventListener('pagehide',()=>{if(waiting)remember()})
function recall(){
 let old=null
 try{old=JSON.parse(sessionStorage.getItem(memory))}catch{}
 settled=true
 if(!old||!Array.isArray(old.inputs)||old.inputs.length!==SPEC.inputs.length||!old.inputs.every(t=>typeof t==='string'))return
 old.inputs.forEach((t,i)=>{$('t'+i).value=t})
 extras.forEach((id,i)=>{if($(id)&&typeof old.options?.[i]==='string')$(id).value=old.options[i]})
 const perMessage=!old.sample&&SPEC.inputs.some((s,i)=>ofMessage(i)),clock=$('asOf')
 // The chosen time moves on with the clock, so a deadline that has passed since then is seen.
 if(clock?.value&&!old.sample){const t=Date.parse(clock.value+'Z')+Math.max(0,Date.now()-old.at);if(Number.isFinite(t))clock.value=new Date(t).toISOString().slice(0,16)}
 if(old.done&&!perMessage)try{
  preview=!!old.sample;run()
  if(report.rows.some(r=>r[0]===old.filter)){filter=old.filter;draw()}
  if(!old.results)switchView('inputs')
 }catch{invalidate();switchView('inputs')}
 if(!old.sample)showMessage(perMessage?'Your approved list is still here. Choose Use attachments to read this message.':clock?'Your register is still here and the venue time follows the clock. Choose Start fresh to clear it.':'Your last work is still here. Choose Start fresh to clear it.')
 remember()
}
function clearAll(){
 $('messageText').textContent='';$('messageText').hidden=true;$('replace').hidden=true;$('reset').hidden=true
 $('list').replaceChildren();$('stats').replaceChildren();$('sum').textContent='';$('search').value=''
 invalidate();SPEC.inputs.forEach((s,i)=>{$('t'+i).value=s.sample.split('\n')[0]+'\n'})
 if($('asOf'))$('asOf').value=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)
 switchView('inputs');remember()
}
function useSample(){
 clearAll();SPEC.inputs.forEach((s,i)=>{$('t'+i).value=s.sample})
 if($('asOf'))$('asOf').value='2027-06-08T12:00'
 if($('sourceFormat')){$('sourceFormat').value='.';$('targetFormat').value=','}
 preview=true;run()
}
function run(){
 if(!preview&&licence.need())return
 const wasSample=preview
 invalidate()
 switchView('inputs')
 report=analyze(...SPEC.inputs.map((s,i)=>parseTable($('t'+i).value,i)))
 preview=wasSample
 $('sampleBadge').hidden=!preview
 const n=report.rows.filter(x=>x[0]==='review').length
 $('total').textContent=n
 $('totallabel').textContent=n===1?'item to review':'items to review'
 $('sum').textContent=report.note
 $('stats').innerHTML=report.stats.map(([s,v])=>'<div><strong>'+escapeText(v)+'</strong><span>'+escapeText(s)+'</span></div>').join('')
 $('work').hidden=false;$('blank').hidden=true
 $('search').value='';filter='all';shown=40
 draw();switchView('results');remember();showRate()
}
// Quiet rating link. Only when a listing address is set, inside the connected app on a computer, after a check of the user's own data.
function showRate(){
 const p=$('rate')
 p.hidden=!SPEC.rate||!hostReady||onPhone||preview||!report
 if(!p.hidden&&!p.firstChild)p.innerHTML='Did this check help? <a target="_blank" rel="noopener" href="'+escapeText(SPEC.rate)+'">Rate '+escapeText(SPEC.name)+' on Microsoft Marketplace</a>'
}
function draw(){
 if(!report)return
 const q=$('search').value.toLowerCase(),all=report.rows
 const rows=all.filter(r=>(filter==='all'||r[0]===filter)&&(!q||r.join(' ').toLowerCase().includes(q)))
 $('filters').innerHTML=['all','review','ok','note'].map(k=>{
  const n=k==='all'?all.length:all.filter(r=>r[0]===k).length
  return n?'<button data-status="'+k+'" aria-pressed="'+(k===filter)+'">'+(modeLabels[k]||'All')+' <small>'+n+'</small></button>':''
 }).join('')
 $('list').innerHTML=rows.slice(0,shown).map(([type,id,title,detail,draft,subject])=>'<article class="'+type+'"><div class="label"><span>'+escapeText(id)+'</span><b>'+modeLabels[type]+'</b></div><h3>'+escapeText(title)+'</h3><div class="detail">'+escapeText(detail)+'</div>'+(draft?'<details><summary>Review draft</summary><pre>'+escapeText(draft)+'</pre><button class="copy">Copy draft</button>'+(hostReady&&typeof Office.context.mailbox?.item?.subject==='string'&&typeof Office.context.mailbox.displayNewMessageForm==='function'?'<button class="draft" data-subject="'+escapeText(subject||'')+'">New message</button>':'')+'</details>':'')+'</article>').join('')||'<p class="empty">No results for this filter.</p>'
 $('more').hidden=rows.length<=shown;$('count').textContent=Math.min(shown,rows.length).toLocaleString('en-US')+' of '+many(rows.length,'row')
}
function safeReport(){
 check(report,'Run the check first.')
 const clean=s=>/^[\s]*[=+\-@\t\r\n]/.test(String(s))||/^\d{15,}$/.test(s)?"'"+s:String(s)
 return [['Status','Reference','Finding','Evidence','Draft'],...report.rows.map(r=>[modeLabels[r[0]],r[1],r[2],r[3],r[4]||''].map(clean))]
}
function createFields(){
 $('name').textContent=SPEC.name;$('tag').textContent=SPEC.tag
 $('logo').innerHTML='<img src="icon-80.png" alt="" width="46" height="46">';$('pitch').textContent=SPEC.title;$('blurb').textContent=SPEC.blurb
 $('run').textContent=SPEC.action;$('limit').textContent=SPEC.limit
 $('where').textContent=isFile?'Local preview':SPEC.host
 document.documentElement.style.setProperty('--color',SPEC.accent)
 $('fields').innerHTML=SPEC.inputs.map((s,i)=>{
  const ext=({pdf:',.pdf',base:',.pptx',deck:',.pptx',slides:',.pptx'})[s.mode]||''
  const allowed=SPEC.host==='Excel'||['pair','pdf','files','slides','deck'].includes(s.mode)
  const capture=SPEC.host==='Excel'?'Use selection':({pair:'Use selected table',pdf:'Read current document',files:'Use attachments',slides:'Read current deck',deck:'Read current deck'})[s.mode]
  return '<section><h2><i>'+(i+1)+'</i><label for="t'+i+'">'+s.name+'</label><small id="n'+i+'"></small></h2><p>'+s.tip+'</p><div class="buttons"><button data-pick="'+i+'">'+icon('M4 16v4h16v-4 M12 16V4 M7 9l5-5 5 5',15)+'Import '+(ext?ext.slice(2).toUpperCase()+' / ':'')+'CSV</button>'+(allowed?'<button data-read="'+i+'" class="bridge" hidden>'+capture+'</button>':'')+'<button class="link" data-template="'+i+'">Example CSV</button></div><input hidden type="file" id="f'+i+'" accept=".csv,.tsv,.txt'+ext+'"><textarea id="t'+i+'" spellcheck="false" wrap="off" rows="5" aria-label="'+s.name+'"></textarea></section>'
 }).join('')
 if(SPEC.slug==='venue-queue')$('settings').innerHTML='<label>Venue time <input type="datetime-local" id="asOf"></label>'
 if(SPEC.slug==='number-twin')$('settings').innerHTML=['source','target'].map(k=>'<label>'+k[0].toUpperCase()+k.slice(1)+' format <select id="'+k+'Format"><option value=".">1,234.50</option><option value=",">1.234,50</option></select></label>').join('')
 if(SPEC.host==='Excel')$('write').textContent='New worksheet'
 else $('write').remove()
 if(SPEC.host==='Outlook'&&['bid-reply','venue-queue'].includes(SPEC.slug))$('context').dataset.available='yes'
}
async function loadFile(i,f){
 if(!f)return
 check(f.size>0&&f.size<80000000,'Use a nonempty file under 80 MB.')
 const v=revision
 let text=''
 if(/\.pptx$/i.test(f.name)&&['base','deck','slides'].includes(SPEC.inputs[i].mode))text=await readDeck(await f.arrayBuffer(),i)
 else if(/\.pdf$/i.test(f.name)&&SPEC.inputs[i].mode==='pdf')text=await readPdf(await f.arrayBuffer(),i)
 else{
  check(/\.(csv|tsv|txt)$/i.test(f.name)&&f.size<=8000000,'Choose an accepted document or a UTF-8 CSV under 8 MB.')
  text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())
 }
 check(v===revision,'Inputs changed while loading. Import again.')
 parseTable(text,i);setSource(i,text)
}
function setSource(i,t){
 if(preview)clearAll()
 $('t'+i).value=t;invalidate();switchView('inputs')
 showMessage('Loaded '+SPEC.inputs[i].name+'. Check all inputs before running.');remember()
}
function bind(){
 createFields();clearAll();licence.start()
 $('form').addEventListener('input',e=>{if(e.target.type!=='file'){invalidate();switchView('inputs');rememberSoon()}})
 $('fields').onclick=e=>{
  const d=e.target.closest('button')?.dataset
  if(!d)return
  if(d.pick!==undefined)$('f'+d.pick).click()
  if(d.template!==undefined)download(SPEC.slug+'-'+(+d.template+1)+'.csv',SPEC.inputs[d.template].sample)
  if(d.read!==undefined)guarded(()=>readOffice(+d.read))()
 }
 SPEC.inputs.forEach((x,i)=>$('f'+i).onchange=e=>{const f=e.target.files[0];e.target.value='';guarded(()=>loadFile(i,f))()})
 $('run').onclick=guarded(run)
 $('sample').onclick=guarded(()=>{if(!preview&&SPEC.inputs.some((s,i)=>$('t'+i).value.trim()!==headers(i).join(','))){$('replace').hidden=false;return}useSample()})
 $('cancel').onclick=()=>{$('replace').hidden=true}
 $('yes').onclick=guarded(()=>{$('replace').hidden=true;useSample()})
 $('new').onclick=()=>{if(preview)clearAll();else{$('replace').hidden=true;$('reset').hidden=false}}
 $('discard').onclick=()=>{$('reset').hidden=true;clearAll()}
 $('keep').onclick=()=>{$('reset').hidden=true}
 $('results').onclick=()=>{switchView('results');remember()};$('inputs').onclick=()=>{switchView('inputs');remember()}
 $('filters').onclick=e=>{const b=e.target.closest('button');if(b){filter=b.dataset.status;shown=40;draw();remember()}}
 $('more').onclick=()=>{shown+=40;draw()}
 $('search').oninput=()=>{shown=40;draw()}
 $('export').onclick=guarded(()=>download(SPEC.slug+'-review.csv',csv(safeReport())))
 $('copy').onclick=guarded(async()=>{await navigator.clipboard.writeText(csv(safeReport()));showMessage('Review copied as CSV.')})
 $('list').onclick=guarded(async e=>{
  if(e.target.classList.contains('copy')){await navigator.clipboard.writeText(e.target.parentNode.querySelector('pre').textContent);e.target.textContent='Copied'}
  if(e.target.classList.contains('draft'))newDraft(e.target.parentNode.querySelector('pre').textContent,e.target.dataset.subject)
 })
 if($('write'))$('write').onclick=guarded(writeExcel)
 $('context').onclick=guarded(readMessage)
 if(!isFile&&window.Office)Office.onReady(info=>{
   if(info.host!==SPEC.host)return
   hostReady=true;onPhone=['iOS','Android'].includes(info.platform);$('where').textContent=info.host+' connected'
   document.querySelectorAll('.bridge,[data-available="yes"]').forEach(el=>el.hidden=false)
   if(report)draw()
   showRate()
 })
 recall()
}

bind()

