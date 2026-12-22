'use strict';
(function(){
const pretty=v=>String(v??'').replace(/\b([A-Z]{3} )(-?\d{4,})(\.\d{2})\b/g,(_,unit,whole,cents)=>unit+whole.replace(/\B(?=(\d{3})+(?!\d))/g,',')+cents);
const text=v=>String(v??'').trim();
const safe=x=>String(x??'').replace(/[<>"'&]/g,z=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[z]));
const words={bad:'Priority',warn:'Check',ok:'Clear',info:'Reference'};
function agentAdvice(id,row,level){
 const [ref,s,a,b,c,k,n]=row.map(text);
 const give=(title,why,action,question)=>({title,why,action,question});
 const check=level==='ok';
 if(level==='info'){
  const context={
   C01:['Keep rate periods separate','This schedule covers '+n+'.','Check the service date before selecting a rate.','Can you confirm the rate period that covers '+ref+'?'],
   C03:['Wait for the request window','The request window is '+a+'.',n+'. Confirm the earliest eligible date.','Which date should be used to open the request for '+ref+'?'],
   C06:['Keep unused fees separate','No cost or draft row used this fee rule.','Check whether the customer tariff is complete.','Which shipment, if any, uses the fee rule for '+ref+'?'],
   C08:[s,s==='Replacement'?'A replacement fee is outside this rental test.':'No rental invoice is linked to this record.',n+'.','Which document covers the charge or return for '+ref+'?'],
   C09:['Check an unused band','No revised quantity used the rate band '+a+'.','Confirm the vendor and customer bands still cover the new analysis.','Which revision uses the pricing band for '+ref+'?'],
   C10:['Check the service history',s+' for '+ref+'.','Retain the event and credit references. Check the net amount against the allowance.','Which records confirm the net amount for '+ref+'?']
  };
  if(context[id])return give(...context[id])
 }
 switch(id){
 case 'C01':
  if(['Above','Below','Matched'].includes(s))return give(s==='Matched'?'Rate reconciled':s==='Above'?'Check excess charges':'Check missing charges','The approved amount is '+a+' and the draft shows '+b+'.',s==='Matched'?'Retain the matching schedule with the time entry.':n+'. Recalculate the line from approved hours before any billing change.','Can you confirm the schedule and any agreed uplift for '+ref+' against the draft of '+b+'?');
  return give(s,'The grade or period needs a separate check for '+ref+'.',n+'.','Which signed rate schedule applies to '+ref+' on the date of service?');
 case 'C02':
  if(a!=='–'&&c!=='–')return give(s==='Uncovered'?'Trace missing seat-days':s==='Excess'?'Review excess seat-days':'Seat-days reconciled','Seats in vs out are '+b+' for '+a+'. The signed gap is '+c+' seat-days.',check?'Keep the customer period and charge reference together.':'Compare the effective dates with the customer period. Check later billing before proposing any adjustment.','Can you confirm the seat count and invoice period for '+ref+' from '+a+'?');
  return give('Verify the billing basis','The current evidence for '+ref+' is marked '+s+'.',n+'. Check the next invoice before recording a gap.','How is '+ref+' priced and which invoice covers this service period?');
 case 'C03':
  return give(s==='In window'?'Verify the effective date':s==='Late'?'Confirm the request date':'Verify the index basis',s==='In window'?'The proposed unit price is '+c+' against '+b+' within the recorded request window.':s+(a==='–'?' for '+ref:'. The recorded window is '+a)+'.',n+'. Keep the current rate until the terms and effective date are verified.','Which dated request and published index support the proposed price for '+ref+'?');
 case 'C04':
  return give(s==='Partial'?'Trace the remaining credit':s==='Matched'?'Credit reconciled':'Verify the allocation',c!=='–'?'Expected '+a+' against '+b+' allocated, leaving a gap of '+c+'.':ref+' has a credit allocation issue ('+s.toLowerCase()+').',check?'Retain the receipt and credit link for this unit.':n+'. Check supplier and branch before applying the credit.','Which return receipt and branch are referenced by the supplier credit for '+ref+'?');
 case 'C05':
  if([a,b,c].includes('–'))return give('Complete the supporting records',s+' for '+ref+'. Missing quantities cannot be treated as zero.',n+'. Link all three records before comparing quantities.','Which signed change and invoice rows complete the record for '+ref+'?');
  return give(s==='Quantity gap'?'Reconcile signed quantities':s, 'Signed quantity '+a+', allocated '+b+', invoiced '+c+'.',check?'Keep the signed record linked to the invoice.':n+'. Match the signed change to each billed line before adjusting the draft.','Can you identify the signed change and invoiced quantity for '+ref+'?');
 case 'C06':
  return give(/repeat/i.test(s)?'Investigate repeated charges':check?'Rate reconciled':'Verify the surcharge',k==='–'?s+' for '+ref+'.':'The fee rule gives '+b+' against '+c+' in the draft.',/repeat/i.test(s)?'Check whether the same fee was billed twice before changing the total.':check?'Retain the matching customer tariff.':'Check the dated customer tariff and any exclusions before changing the draft.','Can you confirm the fee clause and the billed amount for '+ref+'?');
 case 'C07':
  return give(check?'Guarantee covered':c==='–'?'Check the guarantee basis':'Verify the night count',c==='–'?s+' for '+ref+'.':'The remaining gap is '+c+' after '+b+' accepted night'+(Number(b)===1?'':'s')+'. Pending nights total '+k+'.',check?'Retain evidence of accepted nights at the agreed scope.':c==='–'?'Resolve the source conflict before applying nights to the guarantee.':'Ask the hotel to confirm pending nights and the guarantee scope before calculating a shortfall.','How many outside nights has the hotel accepted in writing for '+ref+'?');
 case 'C08':
  if(a==='–')return give('Verify the garment link',s+' for '+ref+'.',n+'. Obtain the invoice period before checking charges.','Can you provide the dated assignment and rental invoice for '+ref+'?');
  return give(s==='After stop'?'Investigate continued rental':s==='Spans stop'?'Split the rental period':s,'The service period is '+a+(b==='–'?'. No stop date is shown.':' and the stop date is '+b+'.'),n+'. '+(s==='Replacement'?'Review this fee under the replacement terms.':'Match the garment to the dated return record before requesting a credit.'),'Which dated receipt or transfer record supports the period billed for '+ref+'?');
 case 'C09':
  if(/loss at/i.test(s)&&!/below target/i.test(s))return give('Trace the loss-making band',s+' for '+ref+'.','Reconcile the affected band before revising the vendor price.','Which pricing band and vendor rate were used for '+ref+'?');
  return give(c==='–'?'Check the pricing bands':check?'Margin meets target':'Trace the margin gap',c==='–'?s+' for '+ref+'.':'Revenue of '+a+' against cost of '+b+' gives a margin of '+c+'.',check?'Keep the revision and target with the quote.':'Reconcile the vendor split, word counts and agreed bands before revising the quote.','Can you confirm the revised word counts and pricing bands for '+ref+'?');
 case 'C10':
  return give(/repeat|reused/i.test(s)?'Verify repeated evidence':check?'Service charge reconciled':'Reconcile the fee',k==='–'?s+' for '+ref+'.':'Gross '+a+', credits '+b+', net '+c+'. Net less allowance is '+k+'.',check?'Retain the event reference with its credit history.':'Compare the service ticket, dated evidence and any credits before questioning the charge.','Which service record and credit references support the net charge for '+ref+'?')
 }
}
const state=(tracks,i)=>tracks[i]?.stage||'Open';
const stamp=(level,tracks,i)=>({bad:0,warn:1,info:2,ok:3}[level])+(state(tracks,i)==='Reviewed'?5:0);
function order(list,ry,tracks){
 return list.slice().sort((i,j)=>stamp(ry.levels[i],tracks,i)-stamp(ry.levels[j],tracks,j)||((tracks[i]?.due||'9999-12-31').localeCompare(tracks[j]?.due||'9999-12-31'))||i-j)
}
function sources(i,ry,data,d){
 const field=ry.headers.indexOf('Sources');
 if(!d.agent||field<0)return '';
 const keys=[...new Set(text(ry.rows[i][field]).split(/,\s*/))];
 let groups=[];
 for(const id of keys){
  const match=/^([A-C])([1-9]\d*)$/.exec(id);
  if(!match)continue;
  const t=match[1].charCodeAt(0)-65, j=Number(match[2])-2, record=data[t]?.[j];
  if(!record)continue;
  const title=d.tables[t].name,headers=d.tables[t].headers;
  groups.push('<section class="source"><h4>'+id+' · '+safe(title)+'</h4><dl>'+headers.map((v,k)=>'<dt>'+safe(v)+'</dt><dd>'+safe(record[k]||'—')+'</dd>').join('')+'</dl></section>')
 }
 return groups.length?'<details id="sourceRows"><summary>Inspect source rows ('+groups.length+')</summary>'+groups.join('')+'</details>':''
}
function advice(i,ry,data,d){
 const a=d.agent?agentAdvice(d.code,ry.rows[i],ry.levels[i]):d.advice(ry.rows[i],ry.levels[i],data);
 return Object.fromEntries(Object.entries(a).map(([k,v])=>[k,pretty(v)]))
}
function report(list,ry,data,d,tracks,example,includePrivate=false,time=new Date()){
 const entries=order(list,ry,tracks),count=l=>entries.filter(i=>ry.levels[i]===l).length;
 const open=entries.filter(i=>['bad','warn'].includes(ry.levels[i])&&state(tracks,i)!=='Reviewed').length;
 const size=entries.length;
 const kind=example===true?'Fictional example':example==='mixed'?'Contains example rows':'Internal review';
 const rows=entries.map(i=>{
   const note=advice(i,ry,data,d),level=ry.levels[i],r=ry.rows[i],f=tracks[i]||{};
   const assignment=includePrivate&&f.owner?' · '+safe(f.owner):'';
   return '<article><div class="top"><div><em class="'+level+'">'+words[level]+'</em> <b>'+safe(r[0])+'</b></div><div class="state">'+state(tracks,i)+assignment+(f.due?' · Due '+safe(f.due):'')+'</div></div><h3>'+safe(note.title)+'</h3><p>'+safe(note.why)+'</p><p class="action"><b>Next step</b> '+safe(note.action)+'</p><dl>'+r.slice(1).map((v,j)=>'<div><dt>'+safe(ry.headers[j+1])+'</dt><dd>'+safe(v===''?'—':pretty(v))+'</dd></div>').join('')+'</dl></article>'
 }).join('');
 const title=safe(d.name)+' · Review brief';
 const css='*{box-sizing:border-box}body{margin:0;color:#14263b;background:#eef2f6;font:15px/1.45 "Segoe UI",sans-serif;font-variant-numeric:tabular-nums}main{background:white;max-width:920px;margin:24px auto;padding:36px 44px 48px;border-top:6px solid '+d.color+'}.top,.brand{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.brand{border-bottom:1px solid #d5dfe6;padding-bottom:14px;color:'+d.color+';font-size:14px}.brand b{font-size:17px}.brand span{color:#45576a}h1{font-size:33px;letter-spacing:-.04em;margin:19px 0 0;line-height:1.13}h2{font-size:19px;margin:23px 0 8px}h3{font-size:19px;margin:12px 0 3px;letter-spacing:-.023em}article{padding:18px 0 15px;border-top:1px solid #cbd6e0;break-inside:avoid}p{margin:4px 0 9px}em{display:inline-block;font-size:12px;font-style:normal;font-weight:bold;border:1px solid;padding:2px 8px;border-radius:4px;margin-right:6px}.ok{color:#12654a}.bad{color:#9e2136}.warn{color:#854310}.info{color:#235584}.stats{display:grid;grid-template-columns:repeat(3,1fr);margin:18px 0;gap:18px}.stats div{border-top:2px solid '+d.color+';padding-top:6px}.stats strong{display:block;color:'+d.color+';font-size:28px}.stats span,.state,.sub,footer{font-size:13px;color:#46596d}.action b{color:'+d.color+';margin-right:5px}.action{margin:6px 0 12px}.top b{font-size:16px}dl{margin:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px 15px;background:#f4f7fa;padding:12px 16px;border-radius:6px}dt{font-weight:550;color:#445972;font-size:12px}dd{font-size:14px;margin:1px 0}main{overflow-wrap:anywhere}footer{border-top:1px solid #cbd6e0;padding-top:12px}@media screen and (max-width:650px){main{margin:0;padding:16px}dl{grid-template-columns:1fr 1fr}.stats{gap:9px}h1{font-size:26px}}@page{size:A4;margin:16mm 15mm}@media print{body{background:white;font-size:10pt}main{margin:0;padding:0;max-width:none}h1{font-size:23pt}h2,h3{break-after:avoid}.stats strong{font-size:17pt}article{padding:12px 0}dl{padding:8px 0}dd{font-size:10pt}footer{break-inside:avoid}}';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+title+'</title><style>'+css+'</style></head><body><main><div class="brand"><b>Karelia Labs</b><span>'+kind+' &nbsp; · &nbsp; '+safe(time.toISOString().slice(0,16).replace('T',' '))+' UTC</span></div><h1>'+safe(d.name)+'</h1><p class="sub">Review brief &nbsp; / &nbsp; '+size+' of '+ry.rows.length+' row'+(ry.rows.length===1?'':'s')+' &nbsp; / &nbsp; '+(includePrivate?'Owner aliases included':'Owner aliases from tracking omitted')+'</p><div class="stats"><div><strong>'+open+'</strong><span>Open checks</span></div><div><strong>'+count('bad')+'</strong><span>Priority findings</span></div><div><strong>'+entries.filter(i=>state(tracks,i)==='Reviewed').length+'</strong><span>Marked reviewed</span></div></div><p>'+safe(ry.note)+'</p><h2>'+safe(d.label)+'</h2>'+rows+'<footer>Internal use only. Reviewed is a manual tracking state. Always verify evidence and amounts before acting. '+safe(d.limit)+'</footer></main></body></html>'
}
window.casebook={advice,report,order,state,sources,pretty};
})();

