function analyze(expected,scanned){
  const read=(records,source)=>{
    const groups=new Map()
    for(const [i,r] of records.entries()){
      const id=r.sscc
      check(/^\d{18}$/.test(id),source+' row '+(i+2)+' needs an 18-digit SSCC. Import original text. Excel can round long numbers.')
      const total=[...id].reduce((sum,d,n)=>sum+Number(d)*(n%2?1:3),0)
      check(total%10===0,source+' row '+(i+2)+' has an invalid SSCC check digit. Check the original label.')
      const k=key(r.shipment,id)
      if(!groups.has(k))groups.set(k,{...r,times:0})
      groups.get(k).times++
    }
    return groups
  }
  const plan=read(expected,'Notice'), actual=read(scanned,'Scan'), rows=[]
  const shipments=new Map()
  for(const entry of [...plan.values(),...actual.values()]){
    const id=entry.sscc
    if(!shipments.has(id))shipments.set(id,new Set())
    shipments.get(id).add(entry.shipment)
  }
  let missing=0,unexpected=0,dup=0,matched=0
  for(const k of new Set([...plan.keys(),...actual.keys()])){
    const p=plan.get(k),q=actual.get(k),{sscc,shipment}=p||q
    const action=[]
    if(!p){unexpected++;action.push('Unexpected label')}
    if(!q){missing++;action.push('Missing scan')}
    if(q?.times>1){dup++;action.push('Repeated scan')}
    if(shipments.get(sscc).size>1)action.push('Code used across shipments')
    if(!action.length)matched++
    rows.push([action.length?'review':'ok',shipment,action.join(' + ')||'Matched once',sscc+' · '+many(q?.times||0,'scan')+'. '+(!p?'Check the shipment reference.':!q?'Find and scan this carton.':q.times>1?'Confirm the physical labels.':action.length?'Confirm which shipment owns this code.':'On the notice and in the scan log.')])
  }
  return result(rows,[['Expected',plan.size],['Unique scans',actual.size],['Missing',missing],['Repeated IDs',dup]],matched+' matched once · '+unexpected+' unexpected · '+many(scanned.length,'scan event'))
}
