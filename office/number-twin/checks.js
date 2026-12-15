function analyze(pairs){
 const normalized={'€':'eur','$':'$','£':'gbp','%':'%'}
 function parse(text,mark){
  const found=[]
  const re=/(?:(USD|EUR|GBP|CAD|AUD|JPY|CHF|[$€£])\s*)?([-+−]?\d+(?:[.,]\d+|[ \u00a0\u202f]\d{3}(?!\d))*)\s*(%|kg\b|g\b|mm\b|cm\b|km\b|m\b|lb\b|ml\b|l\b|USD\b|EUR\b|GBP\b|CAD\b|AUD\b|JPY\b|CHF\b|[$€£])?/giu
  for(const match of text.matchAll(re)){
   const [raw,pre,n,post]=match
   const prefix=text.slice(Math.max(0,match.index-18),match.index).trimEnd()
   const tail=text.slice(match.index+raw.length,match.index+raw.length+8).trimStart()
   const externalSign=/[-−]$/.test(prefix)
   const accounting=prefix.endsWith('(')&&tail.startsWith(')')
   const ambiguous=prefix.endsWith('(')!==tail.startsWith(')')||(/^[−-]/.test(tail)&&!/^[-−]\s*\d/.test(tail))||(/[.,]$/.test(prefix)&&!/\s$/.test(text.slice(Math.max(0,match.index-1),match.index)))||externalSign&&/^[-+−]/.test(n)
   const split=n.replace(/^[+−-]/,'').split(mark)
   const groups=split[0].split(mark==='.'?/[,\s]/:/[.\s]/)
   const valid=!ambiguous&&split.length<=2&&(!split[1]||/^\d+$/.test(split[1]))&&(groups.length===1||groups[0].length<=3&&groups.slice(1).every(x=>x.length===3))
   const unit=[pre,post].filter(Boolean).map(x=>normalized[x]||x.toLowerCase()).join(' ')
   const value=(externalSign||accounting||/^[-−]/.test(n)?'-':'')+groups.join('').replace(/^0+(?=\d)/,'')+'.'+(split[1]||'').replace(/0+$/,'')
   found.push({raw:(externalSign?'-':'')+(accounting?'(':'')+raw.trim()+(accounting?')':''),valid,value,unit})
  }
  return found
 }
 let tokens=0,ambiguous=0,changed=0
 const rows=pairs.map((r,i)=>{
  const left=parse(r.source,$('sourceFormat').value),right=parse(r.target,$('targetFormat').value)
  tokens+=left.length
  const issues=[]
  for(let n=0;n<Math.max(left.length,right.length);n++){
   const a=left[n],b=right[n]
   if(!a||!b)issues.push((a?.raw||'Missing')+' versus '+(b?.raw||'missing'))
   else if(!a.valid||!b.valid){issues.push('Unclear separator in '+a.raw+' or '+b.raw);ambiguous++}
   else if(a.value!==b.value||a.unit!==b.unit)issues.push(a.raw+' versus '+b.raw)
  }
  if(issues.length)changed++
  const title=issues.length?issues.join(' · '):left.length?'Numeric tokens match':'No numeric tokens'
  return [issues.length?'review':left.length?'ok':'note','Pair '+(i+1),title,r.source+'  /  '+r.target]
 })
 return result(rows,[['Pairs',pairs.length],['Source values',tokens],['Flagged',changed],['Unclear',ambiguous]],'Values are compared in reading order. Review intended conversions and translated units.')
}
