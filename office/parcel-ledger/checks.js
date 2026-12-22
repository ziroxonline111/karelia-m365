function analyze(shipments,charges){
 const parcels=unique(shipments,r=>r.tracking,'tracking ID')
 unique(charges,r=>r.line,'ledger line')
 const currency=charges[0].currency.toUpperCase()
 check(/^[A-Z]{3}$/.test(currency),'Enter a three-letter currency code.')
 const boxes=new Map(),rows=[]
 const money=x=>currency+' '+(x/100).toFixed(2)
 let net=0,unmatched=0,missing=0
 for(const c of charges){
  check(c.currency.toUpperCase()===currency,'Use one currency per review.')
  const amount=cents(c.amount,true),p=parcels.get(c.tracking)
  if(!p){unmatched+=amount;missing++;rows.push(['review',c.tracking,'Unknown parcel',c.line+' · '+money(amount)+' · '+c.reason+'. Excluded from the carton totals.']);continue}
  const name=key(p.carton,p.dimensions)
  if(!boxes.has(name))boxes.set(name,{...p,net:0,ids:new Set(),lines:[]})
  const b=boxes.get(name)
  b.ids.add(c.tracking);b.net+=amount;net+=amount
  b.lines.push(c.tracking+' / '+c.line+' · '+money(amount)+' · '+c.reason)
 }
 for(const b of [...boxes.values()].sort((a,b)=>b.net-a.net)){
  rows.push([b.net>0?'review':'ok',b.carton+' · '+b.dimensions,money(b.net)+' net adjustment',many(b.ids.size,'affected parcel')+'. '+b.lines.join(' | ')])
 }
 return result(rows,[['Matched net',money(net)],['Box types',boxes.size],['Unmatched',missing],['Open amount',money(unmatched)]],many(charges.length,'ledger line')+' · Positive fees are candidates for review, not proof of overbilling.')
}
