function analyze(cues,base,latest){
 unique(cues,c=>c.cue,'cue ID')
 const before=unique(base,s=>whole(s.slide,1,10000),'rehearsed slide number')
 const now=unique(latest,s=>s.id,'current slide ID')
 unique(base,s=>s.id,'rehearsed slide ID')
 unique(latest,s=>whole(s.slide,1,10000),'current slide number')
 for(const slide of [...base,...latest])check(['yes','no'].includes(slide.external),'Use yes or no for external media.')
 let moved=0,media=0,missing=0
 const rows=cues.map(c=>{
  const old=before.get(whole(c.slide,1,10000))
  check(old,'Rehearsed slide '+c.slide+' is missing for cue '+c.cue+'.')
  const s=now.get(old.id),issues=[]
  if(!s){missing++;issues.push('Slide ID no longer present. Relink the cue manually.')}
  else {
   if(+s.slide!==+old.slide){issues.push('Moved from slide '+old.slide+' to '+s.slide+'.');moved++}
   if(old.media!==s.media){media++;issues.push('Embedded media changed.')}
   if(old.text!==s.text)issues.push('Slide text changed.')
   if(old.external==='yes'||s.external==='yes')issues.push('Verify external media manually.')
  }
  return [issues.length?'review':'ok',c.cue+' · '+c.action,s?'Slide '+s.slide:'Slide missing',issues.join(' ')||'Slide number, text and media signatures match.']
 })
 return result(rows,[['Cues',cues.length],['Moved',moved],['Media edits',media],['Missing',missing]],'Matched by persistent slide ID · Check playback, timing and slide animations on site.')
}
