function officeCall(start){
 return new Promise((resolve,reject)=>start(r=>r.status===Office.AsyncResultStatus.Succeeded?resolve(r.value):reject(new Error(r.error?.message||'This action is unavailable in your version of Office. Use file import instead.'))))
}
async function documentBytes(type){
 const f=await officeCall(cb=>Office.context.document.getFileAsync(type,{sliceSize:65536},cb))
 try{
  check(f.size>0&&f.size<80000000,'Use a document under 80 MB.')
  const output=new Uint8Array(f.size)
  let offset=0
  for(let n=0;n<f.sliceCount;n++){
   const part=await officeCall(cb=>f.getSliceAsync(n,cb));output.set(part.data,offset);offset+=part.data.length
  }
  check(offset===f.size,'The host returned an incomplete file. Try a saved copy.')
  return output.buffer
 }finally{f.closeAsync(()=>{})}
}
async function readOffice(i){
 const mode=SPEC.inputs[i].mode,v=revision
 let t
 if(SPEC.host==='Excel'){
   t=await Excel.run(async ctx=>{
     const range=ctx.workbook.getSelectedRange();range.load(['rowCount','columnCount']);await ctx.sync()
     check(range.rowCount<=20001&&range.columnCount<=80,'Select only your data and column headers.')
     range.load(['values','text']);await ctx.sync()
     if(['carton-match','parcel-ledger'].includes(SPEC.slug)){
       const field=SPEC.slug==='carton-match'?'sscc':'tracking'
       const col=range.text[0].findIndex(x=>x.trim().toLowerCase()===field)
       check(col>=0&&range.values.slice(1).every(r=>typeof r[col]==='string'),'Select a column named '+field+' stored as text. Use the original CSV if Excel rounded the codes.')
     }
     return plain(range.values.map((r,n)=>r.map((x,j)=>typeof x==='number'&&['amount','short_cost','extra_cost'].includes(range.text[0][j].toLowerCase())?String(x):range.text[n][j])))
   })
 }else if(mode==='pair'){
   const raw=await officeCall(cb=>Office.context.document.getSelectedDataAsync(Office.CoercionType.Matrix,cb))
   check(Array.isArray(raw)&&raw.length&&raw.every(r=>r.length===2),'Select exactly two columns of the parallel table.')
   if(String(raw[0][0]).trim().toLowerCase()!=='source')raw.unshift(headers(i))
   t=plain(raw)
 }else if(mode==='pdf'){t=await readPdf(await documentBytes(Office.FileType.Pdf),i)}
 else if(mode==='deck'||mode==='slides'){t=await readDeck(await documentBytes(Office.FileType.Compressed),i)}
 else if(mode==='files'){
   const item=Office.context.mailbox.item
   const list=typeof item.getAttachmentsAsync==='function'?await officeCall(cb=>item.getAttachmentsAsync(cb)):item.attachments
   check(list?.length,'This message has no visible attachments.')
   t=plain([headers(i),...list.map(f=>[(f.isInline||f.attachmentType!=='file'?'[Review separately] ':'')+(f.name||'Unnamed file')])])
 }
 check(v===revision,'Inputs changed while reading. Please try again.')
 parseTable(t,i);setSource(i,t)
}
async function writeExcel(){
 const rows=safeReport()
 check(rows.length<=20001&&rows.every(r=>r.every(v=>v.length<=32000)),'Export CSV instead for large results.')
 await Excel.run(async ctx=>{
  const sheet=ctx.workbook.worksheets.add()
  const range=sheet.getRange('A1:E'+rows.length)
  range.numberFormat=rows.map(r=>r.map(()=>'@'))
  range.values=rows
  const head=sheet.getRange('A1:E1')
  head.format.fill.color=SPEC.accent;head.format.font.color='white';head.format.font.bold=true
  range.format.columnWidth=150;range.format.wrapText=true
  sheet.getRange('D1:E1').format.columnWidth=290
  sheet.activate();await ctx.sync()
 })
 showMessage('Added a worksheet with the complete review.')
}
function newDraft(body,subject){
 const item=Office.context.mailbox
 check(typeof item.item.subject==='string'&&typeof item.displayNewMessageForm==='function','Use Copy draft in this Outlook client.')
 item.displayNewMessageForm({subject:subject||SPEC.name+' follow-up',htmlBody:'<p>'+escapeText(body).replace(/\n/g,'<br>')+'</p>'})
}
async function readMessage(){
 const item=Office.context.mailbox.item
 const subject=typeof item.subject==='string'?item.subject:await officeCall(cb=>item.subject.getAsync(cb))
 const text=await officeCall(cb=>item.body.getAsync(Office.CoercionType.Text,cb))
 const target=$('messageText')
 target.hidden=false;target.textContent=subject+'\n\n'+text.slice(0,5000)
 if(SPEC.slug==='bid-reply'){
  const changes=parseTable($('t1').value,1)
  const hits=[...new Set(changes.map(r=>r.addendum).filter(id=>(subject+' '+text).toLowerCase().includes(id.toLowerCase())))]
  target.textContent='Possible references · '+(hits.join(', ')||'None found')+'\nReview the reply and record its status manually.\n\n'+target.textContent
 }
 if(SPEC.slug==='venue-queue'){
  const matches=[...new Set((subject+' '+text).match(/\b\d{4}-\d\d-\d\d\b/g)||[])]
  target.textContent='Possible dates · '+(matches.join(', ')||'None found')+'\nConfirm room, date and priority in the register.\n\n'+target.textContent
 }
}

