'use strict';
(()=>{
const d=window.reviewApp, $=id=>document.getElementById(id), max=300, pageSize=25;
let revision=0,pickerSerial=0;
let data,ry,idx=0,draft=null,active=0,logs={},example=true,teams=false,share=false,canRate=false,timer,changed=false;
let past=[],draftPast=[],typing='',kept=false,keeper=0;
const KEY='karelia-'+d.slug,hosted=!d.agent&&(window.parent!==window||new URLSearchParams(location.search).get('inTeams')==='1');
document.documentElement.dataset.host=hosted?'teams':'web';
const clone=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[<>"'&]/g,z=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[z]));
const names={warn:'Check',bad:'Priority',ok:'Clear',info:'Reference'};
function btn(label,fn,cls=''){let el=document.createElement('button');el.className=cls;el.textContent=label;el.onclick=fn;return el}
function text(id,v){$(id).textContent=v}
function message(v){text('toast',v);$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3600)}
function close(){if($('modal').open)$('modal').close()}
function dialog(title,html,options=[]){
 text('modalHeading',title);$('body').innerHTML=html;$('choices').replaceChildren(...(options.length?options:[btn('Done',close,'primary')]));
 if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0
}
function error(msg){dialog('Review paused','<p role="alert">'+esc(msg)+'</p><p>No changes have been applied to the review.</p>')}
function ask(msg,fn,label='Continue'){dialog('Before you continue','<p>'+esc(msg)+'</p>',[btn('Cancel',close),btn(label,()=>{close();fn()},'primary')])}
function str(x){if(typeof x==='number'&&(!Number.isFinite(x)||Math.abs(x)>Number.MAX_SAFE_INTEGER))throw Error('Use plain text for long identifiers.');let v=String(x??'').trim();if(/[\r\n]/.test(v))throw Error('Use one line per value.');if(v.length>600||/[\0-\x08\x0B\x0C\x0E-\x1F]/.test(v))throw Error('Use plain text with at most 600 characters per field.');return v}
function normalize(rows,t){
 if(!Array.isArray(rows)||rows.length>max)throw Error('Use up to '+max+' records in '+t.name+'.');
 return rows.map((r,i)=>{
 if(!Array.isArray(r)||r.length!==t.headers.length||r.some(x=>typeof x!=='string'&&typeof x!=='number'))throw Error(t.name+', row '+(i+1)+'. Expected '+t.headers.length+' cells.');
 return r.map(str)}).filter(r=>r.some(Boolean))
}
function run(arr,isEx=false,loaded={},sources,tracking={}){
 if(!Array.isArray(arr)||arr.length!==d.tables.length)throw Error('Provide exactly '+d.tables.length+' input tables.');
 const clean=arr.map((r,i)=>normalize(r,d.tables[i]));
 if(!clean.some(a=>a.length))throw Error('Enter source data before running the review.');
 const res=d.run(clone(clean));
 if(!res||!res.headers?.length||!Array.isArray(res.rows)||res.metrics?.length!==3||res.levels.length!==res.rows.length||res.rows.some(x=>x.length!==res.headers.length))throw Error('Unexpected result format. Recheck the input tables.');
 const demo=d.tables.map(t=>t.rows.map(row=>row.map(str)));
 const exact=JSON.stringify(clean)===JSON.stringify(demo);
 const sampleRows=demo.map(rows=>new Set(rows.map(r=>JSON.stringify(r))));
 const mixed=clean.some((rows,i)=>rows.some(row=>sampleRows[i].has(JSON.stringify(row))));
 const restored={};
 if(!loaded||Array.isArray(loaded)||typeof loaded!=='object')throw Error('Invalid draft list. Choose another workspace or restore the original file.');
 for(const [k,v] of Object.entries(loaded)){
   if(!/^(0|[1-9]\d*)$/.test(k)||+k>=res.rows.length||typeof v!=='string'||v.length>4800)throw Error('A saved draft is invalid or its row is missing. The file was not loaded.');
   if(sources!==undefined&&JSON.stringify(sources?.[k])!==JSON.stringify(res.rows[k]))throw Error('A saved draft no longer matches its result row. Open the unmodified workspace to keep draft references together.');
   restored[k]=v
 }
 const validated=validateTracking(tracking,res,sources);
 if(ry)remember();draftPast=[];typing='';
 tracks=validated;data=clean;ry=res;example=exact?true:mixed?'mixed':false;
 logs=restored;revision++;draft=null;idx=0;$('find').value='';$('status').value='all';paint();keep();undoState()
}
function paint(){
 $('origin').textContent=example==='mixed'?'Includes example rows':example?'Example data':'Your data';
 $('metrics').innerHTML=ry.metrics.map((m,i)=>'<div class="metric"><b>'+esc(m.label)+'</b><span class="pic">'+d.icons[i]+'</span><strong>'+esc(book.pretty(m.value))+'</strong><small>'+esc(m.hint)+'</small></div>').join('');
 text('note',ry.note);footer();showEdit(false);render();rateLink()
}
/* Quiet rating link. Only when a store address is set, inside Teams on a computer, and only for the user's own rows. */
function rateLink(){
 const p=$('rate');p.hidden=!d.rate||!canRate||example!==false;
 if(!p.hidden&&!p.firstChild)p.append('Did this review help? ',btn('Rate '+d.name+' in the Teams Store',()=>window.microsoftTeams.app.openLink(d.rate).catch(()=>window.open(d.rate,'_blank','noopener')),'quiet'))
}
/* Teams unloads a tab when its user opens something else. A copy of the open work therefore stays in the browser's session storage. It never leaves the device. Clear session removes it. */
const plain=()=>example===true&&!changed&&!draft&&!Object.keys(logs).length&&!Object.keys(tracks).length;
function keepNow(){
 clearTimeout(keeper);keeper=0;
 try{
  if(plain())sessionStorage.removeItem(KEY);
  else sessionStorage.setItem(KEY,JSON.stringify({version:1,tables:data,example,logs,tracks,sources:snapshot(),changed,draft,active,idx,find:$('find').value,status:$('status').value}));
  kept=true
 }catch{kept=false;try{sessionStorage.removeItem(KEY)}catch{}}
 footer()
}
function keep(){clearTimeout(keeper);keeper=setTimeout(keepNow,150)}
window.addEventListener('pagehide',()=>{if(keeper)keepNow()});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&keeper)keepNow()});
function footer(){
 text('foot',(example==='mixed'?'Some rows match the examples. Check every source before using these results. ':'')+(!kept?'Work stays in this tab while it is open. Save a workspace file before leaving.':hosted?'Your work stays here while you move around in Teams. Save a workspace file to keep it longer.':'Your work stays here until you close this tab. Save a workspace file to keep it longer.'));
 $('clear').hidden=plain()
}
function resume(){
 let was=null;try{was=JSON.parse(sessionStorage.getItem(KEY));kept=true}catch{}
 if(was?.version!==1)return false;
 try{
  run(was.tables,was.example===true,was.logs,was.sources,was.tracks);changed=!!was.changed;
  $('find').value=String(was.find||'');$('status').value=String(was.status||'all');if(!$('status').value)$('status').value='all';idx=Math.max(0,Number(was.idx)||0);render();
  if(Array.isArray(was.draft)&&was.draft.length===d.tables.length){
   draft=was.draft.map((rows,i)=>rows.map(row=>d.tables[i].headers.map((h,j)=>String(row[j]??''))));active=d.tables[was.active]?was.active:0;showEdit(true);draw()
  }
  message('Welcome back. Your work is as you left it.');return true
 }catch{return false}
}
/* Undo keeps a copy from before each change. Typing in one field counts as one change. */
function undoState(){$('undo').disabled=!(draft?draftPast:past).length}
function push(list,item){list.push(item);if(list.length>30)list.shift();undoState()}
function remember(tag=''){
 if(tag&&tag===typing)return;typing=tag;
 push(past,{data,ry,example,changed,logs:{...logs},tracks:{...tracks},idx,find:$('find').value,status:$('status').value})
}
function rememberDraft(tag=''){
 if(tag&&tag===typing)return;typing=tag;push(draftPast,{draft:clone(draft),active})
}
function undo(){
 typing='';
 if(draft){const was=draftPast.pop();if(!was)return;draft=was.draft;active=was.active;$('editError').hidden=true;draw()}
 else{const was=past.pop();if(!was)return;({data,ry,example,changed,logs,tracks}=was);$('find').value=was.find;$('status').value=was.status;idx=was.idx;paint()}
 revision++;keep();undoState();message('The last change was undone.')
}
$('undo').onclick=undo;
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&!e.altKey&&e.key.toLowerCase()==='z'&&!$('undo').disabled&&!$('modal').open&&!e.target.closest?.('input,textarea,select')){e.preventDefault();undo()}
});
$('clear').onclick=()=>dialog('Clear this session','<p>This removes your tables, drafts, tracking and undo steps from this tab and opens the example again. It cannot be undone. Save a workspace file first if you need the data later.</p>',[btn('Cancel',close),btn('Clear session',()=>{close();draft=null;run(d.tables.map(t=>t.rows),true);changed=false;past=[];keepNow();undoState();message('The session is cleared.')},'primary')]);
function flag(f){return '<span class="flag '+f+'">'+names[f]+'</span>'}
function filtered(){
 const q=$('find').value.toLowerCase().trim(),s=$('status').value;
 const chosen=ry.rows.map((r,i)=>i).filter(i=>selected(i,s)&&(!q||[...ry.rows[i],tracks[i]?.owner,tracks[i]?.due].join(' ').toLowerCase().includes(q)));
 return s==='queue'?book.order(chosen,ry,tracks):chosen
}
// Numbers, dates and references stay on one line. Very long ones may still break.
const whole=x=>esc(x).replace(/\S+/g,w=>/\d/.test(w)&&w.length<=20?'<span class="nb">'+w+'</span>':w);
// A table that is too wide for the tab is shown as cards, never cut or scrolled sideways.
function fit(){const box=$('table').querySelector('.scroll');if(!box)return;box.classList.remove('stack');if(box.firstElementChild.offsetWidth>box.clientWidth+1)box.classList.add('stack')}
new ResizeObserver(fit).observe($('table'));
function render(){
 let list=filtered();if(idx>=list.length)idx=Math.max(0,Math.floor((list.length-1)/pageSize)*pageSize);let part=list.slice(idx,idx+pageSize);menu(list);
 $('results').innerHTML=esc(d.label)+'<span aria-live="polite">'+list.length+' of '+ry.rows.length+'</span>';
 $('export').disabled=!list.length;
 $('table').innerHTML=!list.length?'<p class="blank">No rows match this view. Check the filters and input tables.</p>':'<div class="scroll"><table class="summary" aria-label="'+esc(d.label)+'"><thead><tr>'+[...ry.headers,'Review'].map(c=>'<th scope="col">'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+part.map(i=>'<tr>'+ry.rows[i].map((c,j)=>'<td data-col="'+esc(ry.headers[j])+'">'+(j?'<span>'+whole(book.pretty(c))+'</span>':'<button data-index="'+i+'" class="jump" aria-label="Review '+esc(c)+'">'+whole(c||'Row '+(i+1))+'</button>')+'</td>').join('')+'<td>'+flag(ry.levels[i])+badge(i)+'</td></tr>').join('')+'</tbody></table></div>';fit();
 $('pager').hidden=list.length<=pageSize;text('pages',(idx+1)+'–'+(idx+part.length)+' of '+list.length);$('prev').disabled=!idx;$('next').disabled=idx+pageSize>=list.length
}
async function copy(id,b){const field=$(id);field.focus();field.select();try{await navigator.clipboard.writeText(field.value);b.textContent='Copied'}catch{let ok=false;try{ok=document.execCommand('copy')}catch{}b.textContent=ok?'Copied':'Select and copy'}setTimeout(()=>b.textContent='Copy text',1600)}
function detail(i){
 typing='';
 let r=ry.rows[i],level=ry.levels[i];
 let body=prepareRow(i,level,r);
 let opts=[btn('Close',close),btn('Copy text',e=>copy('draftText',e.currentTarget),'primary')];
 const go=()=>book.order(filtered().filter(j=>j!==i&&outstanding(j)),ry,tracks)[0];
 if(go()!=null){let more=btn('Next open',()=>{let j=go();if(j==null)close();else{detail(j);$('close').focus()}});more.id='advance';opts.unshift(more)}
 if(teams&&share)opts.push(btn('Share to Teams',()=>{let content=$('draftText').value;if(!content.trim()){$('draftText').focus();return}ask('Open the Microsoft Teams share dialog with this draft and the app link? No table files will be attached.',async()=>{
 try{await microsoftTeams.sharing.shareWebContent({content:[{type:'URL',url:d.url,message:content,preview:false}]})}
 catch{message('Share dialog unavailable. Copy the draft instead.')}
 },'Open Teams dialog')}));
 dialog(String(r[0]??'Row '+(i+1)),body,opts);
 connectRow(i);
 $('draftText').maxLength=4800;$('draftText').oninput=e=>{remember('draft'+i);logs[i]=e.target.value;revision++;changed=true;keep()}
}
function download(name,content,type='text/csv;charset=utf-8'){
 if(new Blob([content]).size>32000000){error('This export exceeds the 32 MB file limit. Split it into smaller cases.');return}
 let blob=new Blob([content],{type}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);message('Download requested. Check your downloads folder.')
}
const csv=(r)=>'\uFEFF'+Papa.unparse(r,{escapeFormulae:/^'*\s*[=+@-]/,newline:'\r\n',quotes:true});
function showEdit(on){
 $('dashboard').hidden=on;$('editor').hidden=!on;$('edit').setAttribute('aria-pressed',String(on));$('view').setAttribute('aria-pressed',String(!on));
 $('save').disabled=on;$('open').disabled=on;$('sample').disabled=on;$('prompt').disabled=on;
 $('editError').hidden=true;undoState()
}
function draw(){
 revision++;keep();
 const t=d.tables[active],rows=draft[active];
 $('sheets').replaceChildren(...d.tables.map((v,i)=>{let b=btn(v.name,()=>{active=i;draw()});b.setAttribute('aria-pressed',String(i===active));let span=document.createElement('small');span.textContent=draft[i].length;b.append(span);return b}));
 text('sheetTitle',t.name);text('hint',t.hint);text('workflow',d.workflow);text('rowcount',rows.length+' / '+max+' rows');
 $('grid').innerHTML='<table aria-label="'+esc(t.name)+'"><thead><tr><th scope="col">#</th>'+t.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'<th scope="col">Edit</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+r.map((c,j)=>'<td><input type="text" data-i="'+i+'" data-j="'+j+'" spellcheck="false" maxlength="600" aria-label="'+esc(t.headers[j])+' row '+(i+1)+'" value="'+esc(c)+'"></td>').join('')+'<td><button class="del" data-del="'+i+'" aria-label="Remove row '+(i+1)+'">Remove</button></td></tr>').join('')+'</tbody></table>';
 // Each column is as wide as its longest value, so dates and references can be read without clicking into the field.
 const wide=t.headers.map((h,j)=>Math.min(32,rows.reduce((n,r)=>Math.max(n,String(r[j]??'').length),8)));
 $('grid').querySelectorAll('input').forEach(x=>{x.style.minWidth='calc('+wide[x.dataset.j]+'ch + 20px)'});
 $('add').disabled=rows.length>=max
}
function edit(){if(draft)return;draft=clone(data);active=0;draftPast=[];typing='';showEdit(true);draw()}
function abandon(){if(!draft)return;let leave=()=>{draft=null;draftPast=[];typing='';showEdit(false);keep()};if(JSON.stringify(data)===JSON.stringify(draft))leave();else ask('Discard all edits and return to the last completed review?',leave,'Discard edits')}
function parse(raw){
 if(raw.length>2500000)throw Error('Select a smaller table, below 2.5 million characters.');
 raw=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/^(?:[ \t]*\n)+/,'');
 let t=d.tables[active];
 const first=raw.split('\n',1)[0];
 const delimiter=['\t',',',';'].find(delim=>{
   let row=Papa.parse(first,{delimiter:delim}).data[0];
   return row&&row.length===t.headers.length&&row.every((v,k)=>v.trim().toLowerCase()===t.headers[k].toLowerCase())
 });
 if(!delimiter)throw Error('Include this header row in order: '+t.headers.join(' | '));
 let rows=[];
 Papa.parse(raw,{delimiter,newline:'\n',skipEmptyLines:'greedy',step(result,parser){
    if(result.errors.length)throw Error('Check delimiters and quotes. '+result.errors[0].message);
    if(rows.length>max){parser.abort();throw Error('Use up to '+max+' records in '+t.name+'.')}
    if(result.data.some(v=>/[\r\n]/.test(v)))throw Error('Use one line per record. Multiline cell values are unsupported.');
    rows.push(result.data)
 }});
 return normalize(rows.slice(1).map(row=>row.map(v=>/^'+\s*[=+@-]/.test(v)?v.slice(1):v)),t)
}
function inputError(e){text('editError',e.message||String(e));$('editError').hidden=false;$('editError').focus()}
function replaceRows(rows){rememberDraft();draft[active]=rows;$('editError').hidden=true;draw()}
function loadFile(accept,fn){
 const serial=++pickerSerial,editing=draft,tab=active,version=revision;
 let picker=$('picker');picker.value='';picker.accept=accept;picker.onchange=async()=>{
 try{
   let f=picker.files[0];if(!f)return;
   if(f.size>(accept==='.json'?32000000:10000000))throw Error('This file is too large. Split the case into smaller files.');
   const bytes=new Uint8Array(await f.arrayBuffer());
   if(pickerSerial!==serial)return;
   if(editing!==draft||active!==tab||revision!==version||$('modal').open){message('The workspace changed. Choose the file again.');return}
   const enc=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
   let value;
   try{value=new TextDecoder(enc,{fatal:true}).decode(bytes)}catch{throw Error('Invalid text encoding. Export as UTF-8 or Unicode text with a byte order mark.')}
   await fn(value)
 }catch(e){if(draft)inputError(e);else error(e.message)}
 };picker.click()
}
$('grid').oninput=e=>{let a=e.target.dataset;if(a.i!=null){rememberDraft('cell '+active+' '+a.i+' '+a.j);revision++;draft[active][+a.i][+a.j]=e.target.value;keep()}};
$('grid').onclick=e=>{if(e.target.dataset.del!=null){rememberDraft();revision++;draft[active].splice(+e.target.dataset.del,1);draw()}};
$('apply').onclick=()=>{try{const applyDraft=()=>{try{let diff=JSON.stringify(draft.map((rows,i)=>normalize(rows,d.tables[i])))!==JSON.stringify(data);run(draft,false,diff?{}:logs,diff?undefined:snapshot(),diff?{}:tracks);if(!diff)past.pop();undoState();changed=changed||diff;keep();message(diff?'Review updated. Undo brings the previous one back.':'Review updated.');$('view').focus()}catch(e){inputError(e)}};
 if((Object.keys(logs).length||Object.keys(tracks).length)&&JSON.stringify(draft)!==JSON.stringify(data))ask('Running with new inputs will remove prior drafts, owners and tracking states. Undo brings them back while the session is open. Save the original review to keep them longer.',applyDraft,'Run review');else applyDraft()}catch(e){inputError(e)}};
$('cancel').onclick=abandon;$('view').onclick=abandon;$('edit').onclick=edit;
$('empty').onclick=()=>ask('Clear all draft tables? Undo brings them back.',()=>{rememberDraft();draft=d.tables.map(t=>[t.headers.map(()=>'')]);active=0;draw()},'Clear drafts');
$('add').onclick=()=>{rememberDraft();revision++;draft[active].push(d.tables[active].headers.map(()=>''));draw();$('grid').querySelector('tbody tr:last-child input')?.focus()};
$('paste').onclick=()=>{
 dialog('Paste into '+d.tables[active].name,'<p>Paste a table including these headers. Commas, tabs or semicolons are accepted. Use plain numbers with decimal points. This replaces only the selected draft table.</p><p>'+esc(d.tables[active].headers.join(' · '))+'</p><textarea id="bulk" aria-label="Paste data with headers" rows="8" spellcheck="false"></textarea><p id="problem" role="alert"></p>',[btn('Cancel',close),btn('Replace draft',()=>{try{let r=parse($('bulk').value);close();replaceRows(r)}catch(e){text('problem',e.message)}},'primary')]);$('bulk').focus()
};
$('import').onclick=()=>loadFile('.csv,.tsv,.txt',raw=>{let r=parse(raw);ask('Replace this draft table with '+r.length+' imported row'+(r.length===1?'':'s')+'?',()=>replaceRows(r),'Replace draft')});
$('csv').onclick=()=>download(d.slug+'-'+(active+1)+'.csv',csv([d.tables[active].headers,...draft[active]]));
$('tpl').onclick=()=>download(d.slug+'-headers-'+(active+1)+'.csv',csv([d.tables[active].headers]));
function workspace(){
 const sources=snapshot();
 return JSON.stringify({product:d.guid,version:1,tables:data,example,logs,sources,tracks},null,2)
}
function restore(raw){
 let pack;
 try{pack=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('Invalid JSON. Select the complete, unchanged workspace file.')}
 if(!pack||pack.product!==d.guid||pack.version!==1)throw Error('Select a saved '+d.name+' workspace in JSON format.');
 let warning=pack.sources===undefined&&Object.keys(pack.logs||{}).length?' This older file has no draft references. Check each draft against its row before using it.':'';
 ask('Replace the active review with the selected workspace? Undo brings it back while the session is open.'+warning,()=>{try{run(pack.tables,pack.example===true,pack.logs,pack.sources,pack.tracks);changed=false;keep()}catch(e){error(e.message)}},'Open workspace')
}
$('save').onclick=()=>{
 download(d.slug+'.json',workspace(),'application/json');
 if(changed){
  let token=revision;
  $('foot').replaceChildren('Check that the file was saved. ',btn('File saved',()=>{
    if(token===revision&&!draft){changed=false;for(const step of past)step.changed=true;keep();message('Workspace saved. New edits will need another save.')}
    else message('Save the current workspace first.')
  },'quiet'))
 }
};
$('open').onclick=()=>loadFile('.json',restore);
function recovery(){
 dialog('Workspace text','<p>If downloads are unavailable, copy this complete JSON into a private UTF-8 text file. It includes all input rows and your drafts. Keep the file in an approved location. To restore a workspace, replace the text below with the saved JSON.</p><textarea id="recovery" rows="9" spellcheck="false" aria-label="Workspace JSON"></textarea><p id="recoveryError" role="alert"></p>',[btn('Close',close),btn('Restore from text',()=>{try{restore($('recovery').value)}catch(e){text('recoveryError',e.message)}}),btn('Copy text',e=>copy('recovery',e.currentTarget),'primary')]);
 $('recovery').value=workspace()
}
$('sample').onclick=()=>ask('Replace the current workspace with fictional example data? Undo brings your work back while the session is open.',()=>{run(d.tables.map(t=>t.rows),true);changed=false;keep()},'Load example');
$('export').onclick=()=>download(d.slug+(example?'-example':'')+'-review.csv',csv([[...ry.headers,'Review'],...filtered().map(i=>[...ry.rows[i],names[ry.levels[i]]])]));
$('find').oninput=$('status').onchange=()=>{idx=0;render();keep()};
$('next').onclick=()=>{idx+=pageSize;render();keep()};$('prev').onclick=()=>{idx=Math.max(0,idx-pageSize);render();keep()};
$('table').onclick=e=>{let b=e.target.closest('button[data-index]');if(b)detail(+b.dataset.index)};
$('close').onclick=close;
$('guide').onclick=()=>dialog('Using '+d.name,'<h3>Start with a case</h3><p>'+esc(d.workflow)+'</p><h3>Bring your own data</h3><p>Open Input tables. Clear the example tables before entering a new case. Edit cells directly, paste a complete table with its header, or import a UTF-8 CSV. Use decimal points and preserve ID prefixes. Each table allows '+max+' rows. Run review applies all tables together.</p><h3>Read the results</h3><p>Priority highlights urgent exceptions. Check needs attention. Clear reflects a rule match and Reference provides context. These labels help prioritize a human review. Select a row reference to inspect it and prepare a draft. Export CSV includes only rows in the current filter. Undo takes back your last changes, one at a time. The app keeps your work for this session, so you can open a chat and come back to it. Save keeps all input tables and any edited follow-up drafts in a local JSON file. Next check opens a priority finding in the current selection. Set a status, owner alias and due date in the row. Reviewed records a human check and leaves the original finding intact. Search includes owner aliases. Report saves the selected rows, findings, next steps, dates and status as an HTML report. You can print it from the browser. Review all fields before sharing. New input data clears prior tracking and drafts after confirmation, and Undo brings them back. If your client blocks downloads, use Workspace text here to copy or restore the complete review. Check that the file exists before confirming a save.</p><h3>Scope</h3><p>'+esc(d.limit)+'</p><p>'+esc(d.extra)+'</p>',draft?[]:[btn('Workspace text',recovery),btn('Done',close,'primary')]);
$('about').onclick=()=>dialog('Privacy & support','<h3>'+esc(d.name)+' · 1.0.0</h3><p>Created by Karelia Labs. The review runs on this device. Your tables stay in this browser session and are not sent to us. The session normally ends when you close the tab or quit Teams. Clear session at the bottom of the page removes them right away. No analytics or automatic uploads of table data. The embedded Teams app uses Microsoft services to connect to its host. Store downloaded files in an approved location. Only use information you are authorized to process.</p><p>'+esc(d.extra)+'</p><p>For help, contact hello@karelialabs.com with the product name and steps to reproduce the issue. Omit customer records, IDs, secrets and files.</p>');
if(d.agent){
 $('prompt').hidden=false;text('mode','Offline companion');
 $('prompt').onclick=()=>{
 let request=(example==='mixed'?'Some rows match example data. Verify the inputs first.\n':example?'Fictional example.\n':'')+d.summary+'\nReview the following supplied case only. Report unclear matches separately and cite source IDs. Show calculations for each discrepancy.\n\n'+d.tables.map((t,i)=>t.name+'\n'+Papa.unparse([t.headers,...data[i]],{delimiter:'\t'})).join('\n\n');
 dialog('Prepare a case for the agent','<p>This is a local calculator. The Copilot agent is separate. Only paste an authorized, de-identified case in a chat after reviewing the text. Large batches should be split by complete case.</p><textarea spellcheck="false" id="brief" aria-label="Case brief" rows="12">'+esc(request)+'</textarea><h3>Conversation starters</h3>'+d.agent.map(x=>'<p>'+esc(x.text)+'</p>').join(''),[btn('Close',close),btn('Prepare handoff',()=>{$('brief').value=d.agent[4].text+'\n\n'+request;$('brief').focus();$('brief').scrollTop=0}),btn('Copy text',e=>copy('brief',e.currentTarget),'primary')])
 }
}
function tone(t){document.documentElement.dataset.tone=['dark','contrast'].includes(t)?'dark':'light'}
async function connect(){
 let host=window.microsoftTeams;try{await host.app.initialize();const ctx=await host.app.getContext();tone(ctx.app.theme);host.app.registerOnThemeChangeHandler(tone);teams=true;share=!!host.sharing?.isSupported();canRate=['desktop','web'].includes(ctx.app.host?.clientType);rateLink();await host.app.notifySuccess()}
 catch(e){text('hosterr','Teams did not finish connecting. Reopen this tab in Teams. Local review is still available.');$('hosterr').hidden=false}
}
if(hosted){
 let sdk=document.createElement('script');sdk.src='vendor/teams.js';sdk.onload=connect;sdk.onerror=()=>{text('hosterr','Teams SDK unavailable. Reopen this tab in Teams.');$('hosterr').hidden=false};document.head.appendChild(sdk)
}
window.addEventListener('beforeunload',event=>{if(changed||(draft&&JSON.stringify(draft)!==JSON.stringify(data))){event.preventDefault();event.returnValue=true}});
/* follow-up workflow */
const book=window.casebook;
let tracks={};
const isCheck=i=>['bad','warn'].includes(ry.levels[i]);
const outstanding=i=>isCheck(i)&&book.state(tracks,i)!=='Reviewed';
const localDay=()=>{let x=new Date();return new Date(+x-x.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const late=i=>tracks[i]?.due&&tracks[i].due<localDay()&&book.state(tracks,i)!=='Reviewed';
function validateTracking(values,result,sources){
 if(!values||Array.isArray(values)||typeof values!=='object')throw Error('Invalid follow-up records.');
 const clean={};
 for (let [key,v] of Object.entries(values)){
   if(!/^(0|[1-9]\d*)$/.test(key)||+key>=result.rows.length||!v||!['Open','Waiting','Reviewed'].includes(v.stage)||typeof v.owner!=='string'||v.owner.length>60||typeof v.due!=='string'||(v.due&&!validDate(v.due)))throw Error('Check the owner, due date and follow-up status in the workspace.');
   if(JSON.stringify(sources?.[key])!==JSON.stringify(result.rows[key]))throw Error('A saved follow-up no longer matches the original result. Restore its original workspace.');
   clean[key]={stage:v.stage,owner:str(v.owner),due:v.due}
 }
 return clean
}
function validDate(v){
 if(!/^[1-9]\d{3}-\d\d-\d\d$/.test(v))return false;
 const day=new Date(v+'T00:00:00Z');return Number.isFinite(+day)&&day.toISOString().slice(0,10)===v
}
function snapshot(){
 return Object.fromEntries([...new Set([...Object.keys(logs),...Object.keys(tracks)])].map(i=>[i,ry.rows[i]]))
}
function selected(i,s){
 if(s==='queue')return outstanding(i);
 if(s==='waiting')return book.state(tracks,i)==='Waiting';
 if(s==='reviewed')return book.state(tracks,i)==='Reviewed';
 if(s==='late')return !!late(i);
 return s==='all'||s===ry.levels[i]||(s==='flag'&&isCheck(i))
}
function menu(list){
 const seq=ry.rows.map((r,i)=>i),open=seq.filter(outstanding),total=seq.filter(isCheck).length;
 const count=seq.filter(i=>ry.levels[i]==='bad').length;
 const urgent=seq.filter(late).length;
 const show=$('status').value==='queue';
 $('openChecks').setAttribute('aria-pressed',String(show));
 $('openChecks').innerHTML='<span class="meter" aria-hidden="true"><i style="width:'+(total?100*(total-open.length)/total:100)+'%"></i></span>'+open.length+' open check'+(open.length===1?'':'s');
 $('openChecks').title=(total-open.length)+' of '+total+' check'+(total===1?'':'s')+' reviewed. Select to filter open checks.';
 $('overdue').hidden=!urgent&&$('status').value!=='late';text('overdue',urgent+' overdue');
 $('overdue').setAttribute('aria-pressed',String($('status').value==='late'));
 $('handoff').disabled=!list.length;
 $('nextCase').disabled=!list.some(outstanding);
 $('nextCase').title='Open the highest priority unfinished check in the filtered list';
 $('status').querySelector('[value="bad"]').textContent='Priority ('+count+')';
}
function toggle(status){$('find').value='';$('status').value=$('status').value===status?'all':status;idx=0;render();keep()}
$('openChecks').onclick=()=>toggle('queue');$('overdue').onclick=()=>toggle('late');
$('nextCase').onclick=()=>{const i=book.order(filtered().filter(outstanding),ry,tracks)[0];if(i!=null)detail(i)};
function badge(i){
 const f=tracks[i];return !f?'':'<span class="followTag'+(late(i)?' past':'')+'">'+safeField([f.stage,f.owner,f.stage==='Reviewed'?'':f.due].filter(Boolean).join(' · '))+'</span>'
}
function safeField(v){return esc(String(v??''))}
function prepareRow(i,level,r){
 const v=tracks[i]||{stage:'Open',owner:'',due:''},advice=book.advice(i,ry,data,d);
 const show=v=>v==null||v===''?'—':book.pretty(v);
 const prefix=example==='mixed'?'Includes sample rows • ':example?'Example • ':'';
 const memo=logs[i]??(prefix+d.name+(d.agent?' · '+r[0]:'')+'\n\n'+advice.question+'\n\n'+advice.why);
 let side='<section class="facts"><div class="eyebrow">'+flag(level)+'<span>Finding</span></div><h3>'+esc(advice.title)+'</h3><p>'+esc(advice.why)+'</p><dl>'+r.slice(1).map((v,j)=>'<dt>'+esc(ry.headers[j+1])+'</dt><dd>'+esc(show(v))+'</dd>').join('')+'</dl>'+book.sources(i,ry,data,d)+'</section>';
 let follow='<section class="follow"><div class="reason"><b>Next step</b><p>'+esc(advice.action)+'</p></div><h3>Track this follow-up</h3><div class="who"><label>Status<select id="stage">'+['Open','Waiting','Reviewed'].map(k=>'<option'+(v.stage===k?' selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Owner alias<input id="owner" maxlength="60" placeholder="Unassigned" autocomplete="off" value="'+esc(v.owner)+'"></label><label>Due date<input id="due" type="date" min="1000-01-01" max="9999-12-31" value="'+esc(v.due)+'"></label></div><p class="fine" id="trackNote" role="status">Tracking is local. The original finding stays visible.</p><h3><label for="draftText">Follow-up draft</label></h3><textarea id="draftText" rows="6" spellcheck="false">'+esc(memo)+'</textarea><p class="fine">Review the text and recipient before sharing. Save the workspace to keep edits.</p></section>';
 return '<div class="casegrid">'+side+follow+'</div>'
}
function connectRow(i){
 const saveTrack=e=>{
  const due=$('due').value;
  if($('due').validity?.badInput||(due&&!validDate(due))){
    text('trackNote','Use a complete, valid date. This date has not been applied.');return
  }
  const f={stage:$('stage').value,owner:$('owner').value.trim(),due};
  remember(e.target.id==='owner'?'owner'+i:'');
  if(f.stage==='Open'&&!f.owner&&!f.due)delete tracks[i];else tracks[i]=f;
  revision++;changed=true;keep();
  text('trackNote',late(i)?'Past due. Check the owner and next step.':'Updated. To take it back, close this window and select Undo.');
  const pos=document.querySelector('#table .scroll'),y=pos?.scrollTop||0,x=pos?.scrollLeft||0;
  render();const next=document.querySelector('#table .scroll');if(next){next.scrollTop=y;next.scrollLeft=x}
 };
 $('stage').onchange=saveTrack;$('owner').oninput=saveTrack;$('due').onchange=saveTrack;
}
function openBrief(){
 const list=filtered();
 if(!list.length)return;
 const time=new Date(),sorted=book.order(list,ry,tracks);
 const line=(i)=>{const a=book.advice(i,ry,data,d);return '<li><div>'+flag(ry.levels[i])+'<b>'+esc(ry.rows[i][0])+'</b><span>'+book.state(tracks,i)+'</span></div><p>'+esc(a.action)+'</p></li>'};
 const n=(c,word)=>c+' '+word+(c===1?'':'s');
 let content='<div class="brief-panel"><strong>'+n(list.filter(outstanding).length,'open check')+'</strong> · '+list.length+' of '+n(ry.rows.length,'row')+' in this selection<p>Export a print-ready review in priority order. Open the saved file in a browser to print or save as PDF.</p></div><ol class="brief-list">'+sorted.slice(0,4).map(line).join('')+'</ol>'+(list.length>4?'<p>Plus '+n(list.length-4,'more row')+' in the saved file.</p>':'')+'<label class="aliases"><input type="checkbox" id="includeAliases"> Include owner aliases from tracking</label><p class="fine">Result fields, tracking status and dates are included. Draft text and input tables stay out of the report. Review for personal or sensitive details before sharing.</p>';
 function save(){
   const aliases=$('includeAliases').checked;
   const page=book.report(list,ry,data,d,tracks,example,aliases,time);
   close();download(d.slug+(example?'-example':'')+'-brief-'+time.toISOString().slice(0,10)+'.html',page,'text/html;charset=utf-8')
 }
 dialog('Review brief',content,[btn('Cancel',close),btn('Save report',save,'primary')])
}
$('handoff').onclick=openBrief;


if(!resume())run(d.tables.map(t=>t.rows),true);
})();
