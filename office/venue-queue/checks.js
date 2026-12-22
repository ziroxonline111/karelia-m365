function analyze(holds){
 const asOf=$('asOf').value.replace('T',' ')
 function date(s){
   check(/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(s),'Use YYYY-MM-DD HH:MM for all times.')
   const n=Date.parse(s.replace(' ','T')+':00Z')
   check(Number.isFinite(n)&&new Date(n).toISOString().slice(0,16).replace('T',' ')===s,'Check date or time '+s+'.')
   return n
 }
 const today=date(asOf)
 const blocks=new Map(),rows=[]
 unique(holds,r=>key(r.date,r.room.toLowerCase(),r.promoter.toLowerCase()),'promoter for a room and date')
 for(const h of holds){
  const k=key(h.room.toLowerCase(),h.date)
  date(h.date+' 00:00');h.status=h.status.toLowerCase()
  check(['confirmed','released','hold'].includes(h.status),'Use hold, released or confirmed.')
  h.priority=whole(h.priority,1,9999)
  if(h.status==='hold')h.wait=(date(h.reply_by)-today)/60000
  if(!blocks.has(k))blocks.set(k,[])
  blocks.get(k).push(h)
 }
 let open=0,due=0,conflicts=0
 for(const block of [...blocks.values()].sort((a,b)=>a[0].date.localeCompare(b[0].date))){
  const locked=block.filter(h=>h.status==='confirmed')
  const queue=block.filter(h=>h.status==='hold').sort((a,b)=>a.priority-b.priority)
  open+=queue.length
  const conflict=locked.length>1||queue.length!==new Set(queue.map(h=>h.priority)).size
  if(conflict)conflicts++
  for(const h of [...locked,...queue,...block.filter(h=>h.status==='released')]){
   let flag='note',title='',detail=h.room+' · '+h.date,draft='',subject=''
   if(h.status==='released')title='Released'
   else if(conflict){flag='review';title='Resolve booking conflict';detail+=' · Duplicate priority or multiple confirmations.'}
   else if(h.status==='confirmed'){flag='ok';title='Confirmed'}
   else if(locked.length){flag='review';title='Room already confirmed';detail+=' · Review this open hold.'}
   else if(h.reply_by.slice(0,10)>h.date){flag='review';title='Deadline after show date';detail+=' · Correct the reply deadline before following up.'}
   else if(h.date<asOf.slice(0,10)){flag='review';title='Past show date'}
   else if(queue[0]!==h){title='Waiting · priority '+h.priority;detail+=' · First in line is '+queue[0].promoter+'.'}
   else{
    title=h.wait<=0?'Reply overdue':h.wait<=1440?'Due within 24 hours':'First in line'
    detail+=' · Reply due '+h.reply_by+'.'
    if(h.wait<=1440){flag='review';due++}
    draft='Hello '+h.promoter+',\n\nAre you ready to confirm your hold for '+h.room+' on '+h.date+'? The current reply deadline is '+h.reply_by+' venue time. Please let us know if your plans have changed.\n\nThank you.'
    subject='Your hold for '+h.room+' on '+h.date
   }
   rows.push([flag,h.promoter,title,detail,draft,subject])
  }
 }
 return result(rows,[['Room dates',blocks.size],['Open holds',open],['Due first',due],['Conflicts',conflicts]],'Checked at '+asOf+' venue time · No hold has been released.')
}
