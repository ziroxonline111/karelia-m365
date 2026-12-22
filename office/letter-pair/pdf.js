async function readPdf(buffer,i){
 const task=pdfjsLib.getDocument({data:new Uint8Array(buffer),isEvalSupported:false,useWorkerFetch:false,disableFontFace:true,useWasm:false,stopAtErrors:true})
 task.onPassword=()=>{task.destroy()}
 try{
  const doc=await task.promise
  check(doc.numPages<=1000,'Split this document into runs of at most 1,000 pages.')
  const out=[headers(i)]
  for(let n=1;n<=doc.numPages;n++){
   const page=await doc.getPage(n),content=await page.getTextContent()
   const text=content.items.map(x=>x.str||'').join(' ').replace(/\s+/g,' ').trim()
   if(!text){out.push([n,'','','','']);continue}
   const ids=[...text.matchAll(/\bLetter\s*ID\s*:\s*([A-Za-z0-9_-]+)(?=\s*(?:\||;|$|Postal\s*code\s*:))/gi)]
   const codes=[...text.matchAll(/\bPostal\s*code\s*:\s*([a-z0-9-]+(?: [a-z0-9-]+)?)(?=\s*(?:\||;|$|Page\b))/gi)]
   const nums=[...text.matchAll(/\bPage\s+(\d+)\s+of\s+(\d+)(?=\s*(?:\||;|$|Letter\s*ID\s*:|Postal\s*code\s*:))/gi)]
   const singleLabels=(text.match(/\bLetter\s*ID\s*:/gi)||[]).length===1&&(text.match(/\bPostal\s*code\s*:/gi)||[]).length===1&&(text.match(/\bPage\s+\d+\s+of\b/gi)||[]).length===1
   if(singleLabels&&ids.length===1&&codes.length===1&&nums.length===1)out.push([n,ids[0][1],codes[0][1],nums[0][1],nums[0][2]])
   else out.push([n,'[unreadable]','','',''])
   page.cleanup()
  }
  return plain(out)
 }finally{await task.destroy()}
}
