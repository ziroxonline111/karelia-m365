function analyze(register,pages){
 const list=unique(register,r=>r.letter_id,'letter ID')
 const rows=[],groups=new Map(),ranges=new Map()
 const postal=s=>s.toUpperCase().replace(/[\s-]/g,'')
 let blanks=0,unreadable=0
 for(const r of register){whole(r.pages,1,10000);check(/^[A-Z0-9]+$/.test(postal(r.postal_code)),'Use a valid postal code for '+r.letter_id+'.')}
 for(const [i,p] of pages.entries()){
  check(whole(p.page,1,10000)===i+1,'Page exports must be sequential, including blank pages. Check page '+(i+1)+'.')
  if(!p.letter_id&&!p.part&&!p.total&&!p.postal_code){
    blanks++
    rows.push(['note','Page '+p.page,'Check blank side','No readable text. Confirm this is an intentional blank, not an image or scan.'])
    continue
  }
  if(!p.letter_id||!p.part||!p.total||!p.postal_code||p.letter_id==='[unreadable]'){
   unreadable++
   rows.push(['review','Page '+p.page,'Markers missing or repeated','Add one Letter ID, Postal code and Page N of M marker per page.'])
   continue
  }
  whole(p.part,1,10000);whole(p.total,1,10000)
  check(/^[A-Z0-9]+$/.test(postal(p.postal_code)),'Check the postal code on page '+p.page+'.')
  if(!groups.has(p.letter_id))groups.set(p.letter_id,[])
  groups.get(p.letter_id).push(p)
 }
 for(const [id,r] of list){
  const batch=groups.get(id)||[],issues=[]
  if(batch.length!==Number(r.pages))issues.push('Expected '+many(Number(r.pages),'page')+', found '+batch.length+'.')
  if(batch.length&&Number(batch[0].page)%2===0)issues.push('Starts on a reverse side. Insert a blank back before this letter.')
  batch.forEach((p,i)=>{
    if(postal(p.postal_code)!==postal(r.postal_code))issues.push('Page '+p.page+' shows '+p.postal_code+' instead of '+r.postal_code+'.')
    if(p.page*1!==Number(batch[0].page)+i||p.part*1!==i+1||p.total*1!==Number(r.pages))issues.push('Page '+p.page+' is out of sequence or has the wrong total.')
  })
  rows.push([issues.length?'review':'ok',id,batch.length?'Starts on page '+batch[0].page:'Letter missing',issues.join(' ')||'Markers and postal code match the register.'])
 }
 for(const [id,ps] of groups)if(!list.has(id))rows.push(['review',id,'Unexpected letter',(ps.length===1?'Page ':'Pages ')+ps.map(p=>p.page).join(', ')+(ps.length===1?' has':' have')+' no approved register entry.'])
 return result(rows,[['Letters',list.size],['Pages',pages.length],['Blank checks',blanks],['Unreadable',unreadable]],'Duplex printing · odd pages face forward. Inspect all blank and image-only pages.')
}
