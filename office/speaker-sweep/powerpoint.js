function xmlNodes(doc,tag){return [...doc.getElementsByTagNameNS('*',tag)]}
async function readDeck(buffer,i){
 const zip=await JSZip.loadAsync(buffer),files=Object.values(zip.files)
 check(files.length<=6000&&files.reduce((n,f)=>n+Number(f._data?.uncompressedSize||0),0)<250000000,'This presentation is too large to inspect safely.')
 async function xml(path){
   const f=zip.file(path)
   check(f&&f._data.uncompressedSize<12000000,'Missing or oversized PowerPoint part '+path+'.')
   const text=await f.async('string')
   check(!/<!DOCTYPE/i.test(text),'Unsupported document preamble.')
   const doc=new DOMParser().parseFromString(text,'application/xml')
   check(!xmlNodes(doc,'parsererror').length,'Unreadable presentation XML.')
   return doc
 }
 async function relations(path){
   const rel=path.replace(/([^/]+)$/,'_rels/$1.rels')
   if(!zip.file(rel))return []
   const items=xmlNodes(await xml(rel),'Relationship')
   const rows=[]
   for(const node of items){
    const target=node.getAttribute('Target'),type=node.getAttribute('Type').split('/').pop()
    const external=node.getAttribute('TargetMode')==='External'
    let name=''
    if(!external){
     const u=new URL(target,'https://slides.invalid/'+path)
     check(u.origin==='https://slides.invalid','Unexpected external path in PowerPoint file.')
     name=decodeURIComponent(u.pathname.slice(1))
    }
    rows.push({id:node.getAttribute('Id'),name,type,external})
   }
   return rows
 }
 const presentation=await xml('ppt/presentation.xml')
 const paths=await relations('ppt/presentation.xml')
 const list=xmlNodes(presentation,'sldIdLst')[0]
 check(list,'The presentation is missing its slide list.')
 const items=xmlNodes(list,'sldId')
 check(items.length>0&&items.length<=1000,'Use a presentation with 1 to 1,000 slides.')
 const out=[headers(i)],cache=new Map()
 const visible=d=>xmlNodes(d,'p').map(p=>xmlNodes(p,'t').map(x=>x.textContent).join('')).filter(Boolean).join(' ')
 for(const [n,s] of items.entries()){
  const rid=[...s.attributes].find(a=>a.localName==='id'&&a.namespaceURI)?.value
  const path=paths.find(p=>p.id===rid&&p.type==='slide')?.name
  check(path,'Cannot identify slide '+(n+1)+'.')
  const slide=await xml(path),rel=await relations(path)
  if(SPEC.inputs[i].mode==='slides'){
    const notes=rel.find(r=>r.type==='notesSlide')
    out.push([n+1,visible(slide),notes?visible(await xml(notes.name)):''])
  }else{
    const media=[],external=rel.some(r=>r.external&&r.type!=='hyperlink')
    for(const f of rel.filter(r=>!r.external&&['video','audio','media'].includes(r.type))){
     if(!cache.has(f.name)){
      const blob=zip.file(f.name)
      check(blob,'Cannot locate media on slide '+(n+1)+'.')
      const digest=await crypto.subtle.digest('SHA-256',await blob.async('uint8array'))
      cache.set(f.name,[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join(''))
     }
     media.push(cache.get(f.name))
    }
    out.push([n+1,s.getAttribute('id'),visible(slide),media.sort().join('|'),external?'yes':'no'])
  }
 }
 return plain(out)
}
