function analyze(targets,packs){
 const sizes=unique(targets,x=>x.size,'size')
 check(sizes.size<=30,'Use at most 30 sizes.')
 unique(packs,r=>key(r.pack,r.size),'pack and size')
 const terms=targets.map(t=>[whole(t.target,0,50000),cents(t.short_cost),cents(t.extra_cost)])
 const options=new Map()
 for(const p of packs){
  check(sizes.has(p.size),'Missing size target for '+p.size+'.')
  const max=whole(p.max_packs,1,500)
  if(!options.has(p.pack))options.set(p.pack,{name:p.pack,max,units:Array(targets.length).fill(0)})
  const block=options.get(p.pack)
  check(block.max===max,'Inconsistent pack limit for '+p.pack+'.')
  block.units[targets.findIndex(t=>t.size===p.size)]=whole(p.units,1,500)
 }
 const blocks=[...options.values()],count=blocks.reduce((a,b)=>a*(b.max+1),1)
 check(count<=500000,'More than 500,000 combinations. Tighten pack limits before running.')
 let best,second;const q=targets.map(()=>0),take=[]
 function search(i,total){
  if(i===blocks.length){
   let loss=0,left=0,over=0
   for(let j=0;j<q.length;j++){
    const [target,sc,ec]=terms[j],diff=q[j]-target
    loss+=diff>0?diff*ec:-diff*sc
    if(diff>0)over+=diff;else left-=diff
   }
   const better=y=>!y||loss<y.loss||(loss===y.loss&&(left<y.left||left===y.left&&total<y.total))
   if(better(second)){
    const x={loss,left,over,total,take:take.slice(),q:q.slice()}
    if(better(best)){second=best;best=x}else second=x
   }
   return
  }
  const b=blocks[i]
  for(let n=0;n<=b.max;n++){
    take[i]=n;search(i+1,total+n)
    for(let j=0;j<q.length;j++)q[j]+=b.units[j]
  }
  for(let j=0;j<q.length;j++)q[j]-=(b.max+1)*b.units[j]
 }
 search(0,0)
 const mix=x=>blocks.map((b,i)=>b.name.replace(/ /g,'\u00a0')+'\u00a0×\u00a0'+x.take[i]).join(' · ')
 const rows=[['note','First choice',mix(best),'Penalty '+(best.loss/100).toFixed(2)],['note','Runner-up',mix(second),'Penalty '+(second.loss/100).toFixed(2)]]
 targets.forEach((s,i)=>{
  const d=best.q[i]-terms[i][0]
  rows.push([d?'review':'ok',s.size,'Order '+many(best.q[i],'unit'),'Target '+s.target+' · '+(d>0?d+' extra':d<0?-d+' short':'Exact fit')])
 })
 return result(rows,[['Packs',best.total],['Short',best.left],['Surplus',best.over],['Penalty',(best.loss/100).toFixed(2)]],many(count,'combination')+' evaluated · '+mix(best))
}
