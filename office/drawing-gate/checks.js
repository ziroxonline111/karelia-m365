function analyze(register,files){
 const expected=unique(register,r=>r.drawing.toUpperCase(),'drawing number'),actual=new Map(),rows=[]
 for(const f of files){
  const m=f.filename.match(/^(.+)_([a-z0-9.-]+)\.(pdf|dwg|dxf)$/i)
  if(!m){rows.push(['review',f.filename,'Unverified attachment','Review this file manually. Use DRAWING-ID_REVISION.pdf, .dwg or .dxf.']);continue}
  const id=m[1].toUpperCase()
  if(!actual.has(id))actual.set(id,[])
  actual.get(id).push({name:f.filename,rev:m[2].toUpperCase()})
 }
 let missing=0,changed=0,matched=0
 for(const id of new Set([...expected.keys(),...actual.keys()])){
  const r=expected.get(id),items=actual.get(id)||[]
  if(!r){rows.push(['review',id,'Outside approved list',items.map(f=>f.name).join(', ')]);continue}
  if(!items.length){rows.push(['review',id,'Missing drawing','Expected revision '+r.revision+'.']);missing++;continue}
  const conflict=items.some(f=>f.rev!==r.revision.toUpperCase())
  if(conflict)changed++
  if(!conflict&&items.length===1)matched++
  rows.push([conflict||items.length>1?'review':'ok',id,conflict?'Revision mismatch':items.length>1?'Multiple attachments':'Filename matches','Approved '+r.revision+' · '+items.map(f=>f.name).join(', ')])
 }
 return result(rows,[['Approved',register.length],['Matched',matched],['Missing',missing],['Mismatch',changed]],files.length+' attachments · Verify file contents separately before sending.')
}
