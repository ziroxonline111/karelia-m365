function analyze(speakers,slides){
 const index=unique(slides,r=>whole(r.slide,1,10000),'slide number')
 unique(speakers,r=>key(whole(r.slide,1,10000),r.speaker),'scheduled speaker on a slide')
 const clean=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
 const contains=(s,v)=>(' '+clean(s).replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+clean(v).replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ')
 const rows=[],former=new Set()
 let missing=0,old=0
 const introductions=new Map()
 for(const s of speakers)introductions.set(+s.slide,(introductions.get(+s.slide)||0)+1)
 for(const s of speakers){
  const p=index.get(+s.slide),issues=[]
  if(!p)issues.push('Introduction slide missing.')
  else{
   if(introductions.get(+s.slide)>1)issues.push('Shared introduction. Confirm the name and title pairing by eye.')
   if(!contains(p.text,s.speaker))issues.push('Check the approved name.')
   if(!contains(p.text,s.title))issues.push('Expected title '+s.title+'.')
  }
  if(issues.length)missing++
  rows.push([issues.length?'review':'ok','Slide '+s.slide,s.speaker,issues.join(' ')||s.title+' · Name and title found.'])
  if(s.former)former.add(s.former)
 }
 check(slides.length*former.size<=100000,'Use smaller batches of speakers and slides.')
 for(const name of former)for(const p of slides)for(const field of ['text','notes']){
   const text=p[field]
   if(!contains(text,name))continue
   old++
   const start=Math.max(0,clean(text).indexOf(clean(name))-35)
   rows.push(['review','Slide '+p.slide+' · '+field,'Previous speaker · '+name,text.slice(start,start+150)])
 }
 return result(rows,[['Speakers',speakers.length],['Slides',slides.length],['Intro checks',missing],['Old mentions',old]],'Readable slide text and presenter notes · Check graphics and master layouts separately.')
}
