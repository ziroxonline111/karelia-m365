"use strict";
window.reviewApp=Object.assign(({
  id:'T03',
  name:'Line Cost Review',
  slug:'line-cost-review',
  summary:'Check billed phone numbers and whole blocks against a branch inventory.',
  description:'Voice administrators can match carrier charges to an authorized phone inventory, including spare lines and service numbers. Line Cost Review checks whole number ranges, highlights overlapping charges and distinguishes missing records from known free numbers. A decision register records the scope and reason for branch follow-up. Results use masked number endings.',
  workflow:'Import one carrier bill and the corresponding inventory using international numbers with a country code. Leave Last blank for a single number. Log a branch review against the exact billed range and rerun. Check overlaps and missing inventory with the carrier before making any change.',
  limit:'This tool does not read call activity, access the tenant or cancel numbers. A missing record does not prove a number is unused. Input files and saved workspaces contain the original numbers. Only result numbers are masked.',
  keywords:['number inventory','phone bill review','branch approvals'],
  tables:[
    {name:'Carrier bill',headers:['Line','Branch','First','Last','Charge','Currency'],rows:[
      ['B-401','North','4685550100','4685550104','250','SEK'],
      ['B-402','North','4685550106','','85','SEK'],
      ['B-403','West','4685550110','','79','SEK'],
      ['B-404','West','4685550111','','79','SEK'],
      ['B-405','North','4685550112','','85','SEK'],
      ['B-406','South','4685550120','4685550123','200','SEK'],
      ['B-407','South','4685550122','','45','SEK']
    ],hint:'One nonnegative recurring amount per billed line in a single currency. Use complete international numbers, preferably plain digits. Last is inclusive. Leave it empty for a single number.'},
    {name:'Inventory',headers:['Number','Branch','Use'],rows:[
      ['4685550100','North','Assigned'],['4685550101','North','Service'],['4685550103','North','Spare'],['4685550104','North','Assigned'],
      ['4685550106','North','Free'],['4685550110','West','Service'],['4685550111','West','Spare'],['4685550112','West','Assigned'],
      ['4685550120','South','Assigned'],['4685550121','South','Assigned'],['4685550122','South','Assigned'],['4685550123','South','Assigned']
    ],hint:'Use one row per number. Use Assigned, Service, Spare, Free or Porting. A number absent from this inventory stays unverified.'},
    {name:'Branch reviews',headers:['Line','Branch','First','Last','Decision','Reviewer','Reason'],rows:[
      ['B-404','West','4685550111','','Keep','Ops W','Seasonal reserve'],
      ['B-402','North','4685550106','','Investigate','Ops N','Check next invoice']
    ],hint:'Optional. Copy the line, branch and full range from the reviewed bill. Choose Keep or Investigate. Use a short reviewer code. Do not put numbers or personal information in these notes.'}
  ],
  run(tables) {
    const fail = s => { throw new Error(s) }
    const widths = [6,3,7]
    if(!Array.isArray(tables)||tables.length!==widths.length) fail('Expected '+widths.length+' input tables.')
    tables=tables.map((rows,i)=>{
      if(!Array.isArray(rows)) fail('Table '+(i+1)+' requires rows.')
      return rows.map((row,j)=>{
        if(!Array.isArray(row)||row.length!==widths[i]||row.some(v=>typeof v!=='string')) fail('Table '+(i+1)+', row '+(j+1)+' requires '+widths[i]+' text fields.')
        return row.map(v=>v.trim().normalize('NFC'))
      })
    })
    const count=(n,label)=>n+' '+label+(n===1?'':'s')
    const label = (v,k) => {
      if(typeof v!=='string'||!v.trim()||v.length>80||/[\u0000-\u001f\u007f-\u009f\u00ad\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/.test(v)) fail(k+' must be a non-empty label up to 80 characters.')
      return v.trim()
    }
    const key = (v,k) => label(v,k).toUpperCase()
    const money = (v,k) => {
      if(!/^\d{1,7}([.,]\d{1,2})?$/.test(v)) fail(k+' requires a nonnegative amount up to 9999999.99 without thousands separators.')
      const [whole,fraction='']=v.split(/[.,]/)
      return Number(whole)*100+Number(fraction.padEnd(2,'0'))
    }
    const amount = cents => {
      // Preserve exact minor units even when the displayed amount exceeds IEEE decimal precision.
      const remainder=cents%100
      return ((cents-remainder)/100).toLocaleString('en-US')+(remainder?'.'+String(remainder).padStart(2,'0'):'')
    }
    const unique = (map,k,val,msg) => {
      if(map.has(k)) fail('Duplicate '+msg+'.')
      map.set(k,val)
    }
    const opt = (v,k,choices) => {
      const picked=choices.find(c=>c.toUpperCase()===key(v,k))
      if(!picked) fail(k+' must be one of '+choices.join(', ')+'.')
      return picked
    }
    const result = []
    const emit = (level,...row) => result.push({level,row:row.map(String)})
    const metric = (label,value,hint) => ({label,value:String(value),hint})
    const finish = (metrics,headers,note) => {
      const order={bad:0,warn:1,info:2,ok:3}
      result.sort((a,b)=>order[a.level]-order[b.level])
      return {metrics,headers,rows:result.map(x=>x.row),levels:result.map(x=>x.level),note}
    }
    if(!Array.isArray(tables)||tables.length!==3||!tables[0].length) fail('Provide a bill, an inventory and a branch review table.')
    const [bill,inventory,checks]=tables
    if(!inventory.length) fail('Add at least one authorized inventory record before comparing the bill.')
    const phone=(v,k)=>{
      if(!/^(?:\+|00)?[1-9]\d*(?:[ -]\d+)*$/.test(v))fail('Use an international phone number without extensions in '+k+'.')
      const digits=v.replace(/^(?:\+|00)/,'').replace(/[ -]/g,'')
      if(!/^[1-9]\d{6,14}$/.test(digits))fail('Use 7 to 15 digits including the country code in '+k+'.')
      return Number(digits)
    }
    const interval=(first,last,id)=>{
      const lo=phone(first,id),hi=last?phone(last,id):lo
      if(String(lo).length!==String(hi).length||hi<lo) fail('Check number order and length on '+id+'.')
      return {lo,hi,size:hi-lo+1}
    }
    const mask=n=>'•••'+String(n).slice(-4)
    const display=({lo,hi,size})=>size===1?mask(lo):mask(lo)+'–'+mask(hi)
    let iso='',total=0,review=0,held=0,overlap=0,stale=0,missing=0
    const lines=new Map(),numbers=new Map(),reviews=new Map()
    for(const [id,branch,first,last,price,currency] of bill){
      const k=key(id,'Line'),cc=key(currency,'Currency'),charge=money(price,'Charge')
      if(!/^[A-Z]{3}$/.test(cc)||iso&&cc!==iso) fail('Use one three-letter currency code for the whole bill.')
      iso=cc
      unique(lines,k,{id,k,branch,branchKey:key(branch,'Branch'),...interval(first,last,id),charge,overlap:false},'bill line '+id)
      total+=charge
      if(!Number.isSafeInteger(total))fail('The bill is too large for exact totals. Review smaller batches.')
    }
    for(const [num,branch,type] of inventory){
      const n=phone(num,'Inventory')
      unique(numbers,n,{n,branch:key(branch,'Inventory branch'),state:opt(type,'Use',['Assigned','Service','Spare','Free','Porting'])},'inventory entry ending '+mask(n))
    }
    for(const [id,branch,first,last,choice,who,reason] of checks){
      const k=key(id,'Review line'),line=lines.get(k)||fail('Unknown review line '+id+'.')
      const r=interval(first,last,id),decision=opt(choice,'Decision',['Keep','Investigate'])
      label(reason,'Reason')
      const valid=line.branchKey===key(branch,'Review branch')&&line.lo===r.lo&&line.hi===r.hi
      unique(reviews,k,{decision,who:label(who,'Reviewer'),valid},'review on '+id)
      if(!valid)stale++
    }
    const ranges=[...lines.values()].sort((a,b)=>a.lo-b.lo||a.hi-b.hi),items=[...numbers.values()].sort((a,b)=>a.n-b.n)
    let tail=null
    for(const line of ranges){
      if(tail&&line.lo<=tail.hi){line.overlap=true;tail.overlap=true}
      if(!tail||line.hi>tail.hi)tail=line
    }
    // A masked range still leaks if a number is copied into its line ID, branch or reviewer.
    const checkReference=(v,k)=>{
      for(const word of v.match(/(?:\+|00)?[1-9](?:[ -]?\d){6,14}/g)||[]){
        const n=Number(word.replace(/^(?:\+|00)/,'').replace(/[ -]/g,''))
        if(numbers.has(n)||ranges.some(r=>n>=r.lo&&n<=r.hi))fail('Use a code instead of a phone number in '+k+'.')
      }
    }
    for(const line of ranges){
      checkReference(line.id,'Line')
      checkReference(line.branch,'Branch')
      if(reviews.has(line.k))checkReference(reviews.get(line.k).who,'Reviewer')
    }
    // Count inventory by prefix sums, even for large or overlapping number blocks.
    const states=['Assigned','Service','Spare','Free','Porting']
    const index=new Map()
    for(const {n,branch} of items){
      if(!index.has(branch))index.set(branch,[])
      index.get(branch).push(n)
    }
    const digits=items.map(x=>x.n)
    const prefixes=states.map(type=>{
      const list=[0]
      for(const row of items)list.push(list.at(-1)+(row.state===type?1:0))
      return list
    })
    function pos(nums,x){
      let lo=0,hi=nums.length
      while(lo<hi){const mid=Math.floor((lo+hi)/2);if(nums[mid]<x)lo=mid+1;else hi=mid}
      return lo
    }
    let previousEnd=0
    for(const line of ranges){
      const {id,k,lo,hi,size,charge,branch,branchKey}=line,r=reviews.get(k)
      const p=pos(digits,lo),q=pos(digits,hi+1),found=q-p,absent=size-found
      const local=index.get(branchKey)||[],elsewhere=found-(pos(local,hi+1)-pos(local,lo))
      const [assigned,service,spare,free,porting]=prefixes.map(sum=>sum[q]-sum[p])
      if(hi>previousEnd){
        const begin=Math.max(lo,previousEnd+1)
        missing+=hi-begin+1-(q-pos(digits,begin))
        previousEnd=hi
      }
      const parts=[]
      for(const [n,word] of [[absent,'missing'],[elsewhere,'other branch'],[free,'free'],[spare,'spare'],[service,'service'],[porting,'porting'],[assigned,'assigned']])if(n)parts.push(n+' '+word)
      let level='ok',next='Matched'
      if(line.overlap){level='bad';next='Check overlap';overlap++}
      else if(r&&!r.valid){level='bad';next='Repeat review'}
      else if(elsewhere){level='bad';next='Verify branch'}
      else if(r?.decision==='Investigate'){level='warn';next='Follow up'}
      else if(absent){level='warn';next='Verify inventory'}
      else if(porting){level='warn';next='Check port date'}
      else if(r?.decision==='Keep'){level='ok';next='Keep recorded'}
      else if(free){level='warn';next=size>1?'Check block terms':'Verify free line'}
      else if(spare){level='warn';next='Confirm reserve'}
      else if(service)next='Protect service'
      if(level!=='ok'){review++;held+=charge}
      emit(level,id,branch,display(line),amount(charge),parts.join(' · '),r?(r.valid?r.decision+' · '+r.who:'Outdated'):'–',next)
    }
    return finish([
      metric('Lines to check',review,'Of '+count(lines.size,'billed line')),
      metric('Unverified numbers',missing.toLocaleString('en-US'),'Distinct missing records'),
      metric('Charges to check',iso+' '+amount(held),'All flagged charges')
    ],['Line','Branch','Ending',iso,'Inventory','Review','Next step'],
    'Billed '+iso+' '+amount(total)+'. '+'Overlapping lines · '+overlap+'. '+(stale?count(stale,'outdated review')+'. ':'')+
    'Check complete blocks and service use with the branch. Keep full numbers in authorized workspaces only.')

  }
}),
{"label":"Branch review","request":"Can you confirm the status and reason for retaining this line or block? Please keep the number masked.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-phone-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2\" />\n  <path d=\"M15 6l2 2l4 -4\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-building-warehouse\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 21v-13l9 -4l9 4v13\" />\n  <path d=\"M13 13h4v8h-10v-6h6\" />\n  <path d=\"M13 21v-9a1 1 0 0 0 -1 -1h-2a1 1 0 0 0 -1 1v3\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-coins\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M9 14c0 1.657 2.686 3 6 3s6 -1.343 6 -3s-2.686 -3 -6 -3s-6 1.343 -6 3\" />\n  <path d=\"M9 14v4c0 1.656 2.686 3 6 3s6 -1.344 6 -3v-4\" />\n  <path d=\"M3 6c0 1.072 1.144 2.062 3 2.598s4.144 .536 6 0c1.856 -.536 3 -1.526 3 -2.598c0 -1.072 -1.144 -2.062 -3 -2.598s-4.144 -.536 -6 0c-1.856 .536 -3 1.526 -3 2.598\" />\n  <path d=\"M3 6v10c0 .888 .772 1.45 2 2\" />\n  <path d=\"M3 11c0 .888 .772 1.45 2 2\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/line-cost-review/index.html","guid":"97f5b4b0-3d3a-435d-88b4-de28511c7483","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T03",color:"#135586",advice:(row,level,tables)=>{
  const [id,branch,ending,amount,inventory,review,status]=row
  const currency=String(tables[0][0][5]).toUpperCase()
  const charge=currency+' '+amount
  const code=id.replace(/\+?\d(?:[ .()-]?\d){6,}/g,'[masked]')
  const ref='line '+code+' ('+ending+')'
  const number=kind=>Number(inventory.match(new RegExp('(\\d+) '+kind))?.[1]||0)
  const count=kind=>{const n=number(kind);return n+' number'+(n===1?'':'s')}
  const pack=(title,why,action,question)=>({title,why,action,question})
  if(status==='Check overlap')return pack('Check overlapping charges','The '+charge+' line shares at least one number with another billed entry.',
    'Compare the overlapping ranges and contract terms before counting any savings.',
    'Could you explain how '+ref+' is priced alongside the overlapping entry?')
  if(status==='Repeat review')return pack('Renew the branch review','The prior review does not cover the current scope of the '+charge+' charge.',
    'Request a decision against the exact branch and range on this invoice.',
    'Could you renew the branch review for '+ref+' using the current invoice scope?')
  if(status==='Verify branch')return pack('Confirm the owning branch','The inventory assigns '+count('other branch')+' to another branch.',
    'Compare the cost centre with the inventory owner before changing any allocation.',
    'Could you verify which branch should carry the '+charge+' charge for '+ref+'?')
  if(status==='Follow up')return pack('Follow up with the branch','The branch review for this '+charge+' charge requests investigation.',
    'Review the recorded reason with the branch using the authorized inventory.',
    'Could you confirm the outcome of the investigation for '+ref+'?')
  if(status==='Verify inventory')return pack('Check inventory coverage','The supplied inventory omits '+count('missing')+' in the billed range.',
    'Check other voice systems and reservations before treating any number as unused.',
    'Could you verify the '+count('missing')+' missing from the inventory for '+ref+'?')
  if(status==='Check port date')return pack('Verify the port date','The register marks '+count('porting')+' as porting.',
    'Compare the confirmed service transfer date with the billing period.',
    'Could you confirm the transfer date and final billing period for '+ref+'?')
  if(status==='Keep recorded')return pack('Retain the branch decision','A matching branch review records a decision to keep the '+charge+' line.',
    'Retain the approved range and reason for the next invoice review.',
    'Could you flag any change to the reason for keeping '+ref+'?')
  if(status==='Check block terms')return pack('Check whole block pricing','The block contains '+count('free')+' marked free within one '+charge+' charge.',
    'Verify whether removing individual numbers would change the block price.',
    'Could you confirm whether the block rate for '+ref+' changes with fewer active numbers?')
  if(status==='Verify free line')return pack('Verify actual use','The inventory marks this single '+charge+' line as free.',
    'Check service dependencies and reservations before requesting any change.',
    'Could you confirm whether '+ref+' still has a service or reserve use?')
  if(status==='Confirm reserve')return pack('Confirm reserve needs','The inventory lists '+count('spare')+' as spare.',
    'Record the business reason and reviewer for the reserve.',
    'Could you confirm the reason for retaining spare capacity on '+ref+'?')
  if(status==='Protect service')return pack('Protect service numbers','The inventory identifies '+count('service')+' used for services.',
    'Check routing dependencies with the voice owner before any account change.',
    'Could you confirm the routing dependency for '+ref+'?')
  return pack('Inventory matched','The supplied inventory covers the '+charge+' line with matching branch assignments.',
    'Retain the inventory match for the next billing comparison.',
    'Could you flag any upcoming allocation change for '+ref+'?')
}});
