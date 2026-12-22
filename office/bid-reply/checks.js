function analyze(quotes,changes,replies){
 unique(quotes,r=>key(r.vendor,r.trade),'vendor and trade')
 unique(quotes,r=>key(r.vendor,r.quote),'quote reference for a vendor')
 unique(changes,r=>key(r.trade,r.addendum),'trade and addendum')
 const answers=unique(replies,r=>key(r.vendor,r.quote,r.addendum),'reply')
 for(const r of replies)check(['pending','confirmed','reprice'].includes(r.status.toLowerCase()),'Use confirmed, pending or reprice for each reply.')
 const scopes=new Map(),rows=[],matched=new Set()
 for(const c of changes){
  if(!scopes.has(c.trade))scopes.set(c.trade,[])
  scopes.get(c.trade).push(c.addendum)
 }
 let pairs=0,characters=0
 for(const q of quotes){
  const n=scopes.get(q.trade)?.length||0
  pairs+=n
  check(pairs<=50000&&n<=250,'This scope is too large for one review. Split quotes by trade and use up to 250 changes per trade.')
  for(const a of scopes.get(q.trade)||[])characters+=a.length
  check(characters<=2000000,'Reduce the number or length of addendum references.')
 }
 let open=0,covered=0,affected=0
 const trades=new Set(quotes.map(q=>q.trade))
 for(const c of changes)if(!trades.has(c.trade))rows.push(['review',c.addendum,'No quote for '+c.trade,'Check your scope register.'])
 for(const q of quotes){
  const needs=[],ask=[],price=[],list=scopes.get(q.trade)||[]
  if(list.length)affected++
  for(const ad of list){
   const k=key(q.vendor,q.quote,ad),status=answers.get(k)?.status.toLowerCase()
   if(status!=='confirmed'){needs.push(ad+' ('+(status||'no reply')+')');(status==='reprice'?price:ask).push(ad)}
   else covered++
   if(status)matched.add(k)
  }
  open+=needs.length
  const named=a=>(a.length===1?'addendum ':'addenda ')+a.join(', ')
  const lines=[ask.length&&'Please confirm whether quote '+q.quote+' for '+q.trade+' includes '+named(ask)+'. If your price or schedule changes, please send us the new figures.',price.length&&'Please send us your revised price for quote '+q.quote+' ('+q.trade+') with '+named(price)+', and tell us about any effect on the schedule.'].filter(Boolean)
  const draft=needs.length?['Hello '+q.vendor+',',...lines,'Thank you.'].join('\n\n'):''
  const subject=needs.length?'Quote '+q.quote+' and '+(needs.length===1?named([...ask,...price]):needs.length+' open addenda'):''
  rows.push([needs.length?'review':list.length?'ok':'note',q.vendor+' · '+q.quote,needs.length?'Follow up on '+needs.length+' item'+(needs.length===1?'':'s'):list.length?'Confirmed':'Outside changed scope',q.trade+' · '+(needs.join(', ')||list.join(', ')||'No applicable changes'),draft,subject])
 }
 for(const [k,r] of answers)if(!matched.has(k))rows.push(['review',r.vendor,'Unmatched reply',r.quote+' · '+r.addendum+' has no matching required change.'])
 return result(rows,[['Quotes',quotes.length],['Affected',affected],['Confirmed',covered],['Open items',open]],'Only explicit confirmation of the correct quote and addendum counts.')
}
