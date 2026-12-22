"use strict";
window.reviewApp=Object.assign(({
  id:'T01',
  name:'Pallet Return Desk',
  slug:'pallet-return-desk',
  summary:'Separate open pallet returns from receipts still missing on a statement.',
  description:'Operations teams can divide a pallet balance among depots and compare their return slips with dated carrier statements. Pallet Return Desk keeps planned pickups, returned units and posted credits separate. Each account month uses only the latest complete statement. An unexplained difference pauses return instructions for that cycle so staff can investigate it first.',
  workflow:'Set the account month, review date and contract terms. Allocate the full opening balance. Enter returns once, then add a full snapshot for each statement date. Use the same receipt ID for each cumulative posting. Resolve balance differences before acting on the depot list.',
  limit:'This is a manual review of one currency, SEK. It does not import from a carrier, request pickups, send alerts or determine contractual liability. Gross open value excludes handling and pallet value.',
  keywords:['pallet exchange','depot reconciliation','return receipts'],
  tables:[
    {name:'Account months',headers:['Cycle','Account','Month','Due date','Opening','SEK each','Review date'],rows:[
      ['NOV26','NORD-4','2026-11','2026-12-20','66','175','2026-12-15']
    ],hint:'One cycle per account and YYYY-MM. Use YYYY-MM-DD dates, the opening number of pallets and the contract price per unit in SEK.'},
    {name:'Depot plan',headers:['Cycle','Depot','Owner','Assigned','Planned'],rows:[
      ['NOV26','West','Ops W','28','4'],['NOV26','North','Ops N','14','0'],['NOV26','East','Ops E','18','0'],['NOV26','South','Ops S','6','3']
    ],hint:'Assigned quantities must add up to the opening balance. Planned is the uncompleted pickup quantity, never a credit.'},
    {name:'Return slips',headers:['Cycle','Receipt','Depot','Returned on','Units'],rows:[
      ['NOV26','A17','West','2026-11-26','24'],['NOV26','A21','North','2026-11-28','14'],['NOV26','A29','East','2026-12-09','12']
    ],hint:'One row per confirmed physical receipt. Receipt IDs are unique per account. Use the return date, not the booking date.'},
    {name:'Statements',headers:['Cycle','As of','Open','Receipt','Posted'],rows:[
      ['NOV26','2026-11-30','30','A17','22'],['NOV26','2026-11-30','30','A21','14'],
      ['NOV26','2026-12-15','20','A17','22'],['NOV26','2026-12-15','20','A21','14'],['NOV26','2026-12-15','20','A29','10']
    ],hint:'Use complete cumulative snapshots, not movements. Repeat the statement balance on every row of its date. If nothing posted, enter one row with a blank receipt and zero posted.'}
  ],
  run(tables) {
    const fail = s => { throw new Error(s) }
    const widths = [7,5,5,5]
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
    const int = (v,k,min=0,max=1000000) => {
      if(!/^\d+$/.test(v) || +v<min || +v>max) fail(k+' must be an integer from '+min+' to '+max+'.')
      return +v
    }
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
    const date = (v,k) => {
      const t=Date.parse(v+'T00:00:00Z')
      if(v.startsWith('0000-')||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v) fail(k+' requires a valid YYYY-MM-DD date.')
      return v
    }
    const unique = (map,k,val,msg) => {
      if(map.has(k)) fail('Duplicate '+msg+'.')
      map.set(k,val)
    }
    const result = []
    const emit = (level,...row) => result.push({level,row:row.map(String)})
    const metric = (label,value,hint) => ({label,value:String(value),hint})
    const finish = (metrics,headers,note) => {
      const refs=new Set()
      for(const {row} of result){
        if(refs.has(row[0]))fail('Ambiguous result reference '+row[0]+'. Use distinct source labels without separator phrases.')
        refs.add(row[0])
      }
      const order={bad:0,warn:1,info:2,ok:3}
      result.sort((a,b)=>order[a.level]-order[b.level])
      return {metrics,headers,rows:result.map(x=>x.row),levels:result.map(x=>x.level),note}
    }
    if(!Array.isArray(tables)||tables.length!==4) fail('Provide account months, depot plan, return slips and statements.')
    const [cycles,plan,slips,statements]=tables
    if(!cycles.length) fail('Add at least one account month.')
    const ledger=new Map(),pairs=new Map(),receipts=new Map()
    const find=v=>ledger.get(key(v,'Cycle'))||fail('Unknown cycle '+v+'.')
    for(const [id,account,month,due,opened,unit,asOf] of cycles){
      const k=key(id,'Cycle'),owner=key(account,'Account')
      if(month.startsWith('0000-')||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(id+' needs YYYY-MM.')
      if(date(due,'Due date')<month+'-01'||date(asOf,'Review date')<month+'-01') fail('Dates cannot precede the account month for '+id+'.')
      unique(pairs,JSON.stringify([owner,month]),true,'account month for '+account)
      unique(ledger,k,{id,owner,month,due,asOf,opening:int(opened,'Opening',1),price:money(unit,'SEK each'),depots:new Map(),slips:new Map(),snapshots:new Map()},'cycle '+id)
    }
    for(const [id,depot,owner,assigned,planned] of plan){
      unique(find(id).depots,key(depot,'Depot'),{depot,owner:label(owner,'Owner'),allocated:int(assigned,'Assigned',1),planned:int(planned,'Planned'),returned:0,posted:0,waiting:[],later:[],late:[]},'depot '+depot+' in '+id)
    }
    for(const [id,ref,depot,when,qty] of slips){
      const c=find(id),r=key(ref,'Receipt'),d=c.depots.get(key(depot,'Depot'))||fail('Unknown depot on slip '+ref+'.')
      if(date(when,'Return date')<c.month+'-01'||when>c.asOf) fail('Slip '+ref+' falls outside its review period.')
      const n=int(qty,'Returned units',1)
      d.returned+=n
      if(d.returned>d.allocated) fail('Returns exceed assigned units at '+depot+' in '+id+'.')
      unique(receipts,JSON.stringify([c.owner,r]),true,'receipt '+ref+' on this account')
      c.slips.set(r,{ref,d,n,when})
    }
    for(const [id,day,open,ref,posted] of statements){
      const c=find(id)
      if(date(day,'Statement date')<c.month+'-01'||day>c.asOf) fail('Statement for '+id+' is outside its review period.')
      const balance=int(open,'Open'),n=int(posted,'Posted')
      if(!c.snapshots.has(day)) c.snapshots.set(day,{day,balance,claims:new Map()})
      const snap=c.snapshots.get(day)
      if(balance!==snap.balance) fail('Conflicting statement balances for '+id+' on '+day+'.')
      const r=ref?key(ref,'Receipt'):''
      if(!r && (n||snap.claims.size) || r && snap.claims.has('')) fail('Leave the receipt blank only for a single zero-posted statement row.')
      if(r){
        const s=c.slips.get(r)||fail('Missing return slip '+ref+' in '+id+'.')
        if(s.when>day||s.n<n) fail('Posting predates or exceeds receipt '+ref+'.')
      }
      unique(snap.claims,r,n,'posting for '+(ref||id)+' on '+day)
    }
    let outstanding=0,waiting=0,value=0,conflicts=0,late=0
    for(const c of ledger.values()){
      const ds=[...c.depots.values()]
      if(ds.reduce((v,d)=>v+d.allocated,0)!==c.opening) fail('Assigned units must total '+c.opening+' for '+c.id+'.')
      const snaps=[...c.snapshots.values()].sort((a,b)=>a.day.localeCompare(b.day))
      const latest=snaps.at(-1)
      if(!latest) fail('Enter a statement for '+c.id+', including a zero-posted row if needed.')
      // An unresolved credit reduction must survive more than one statement.
      const peak=new Map(),reduced=[]
      for(const snap of snaps)for(const [r,n] of snap.claims)peak.set(r,Math.max(peak.get(r)||0,n))
      let matched=0
      for(const [r,s] of c.slips){
        const posted=latest.claims.get(r)||0
        if((peak.get(r)||0)>posted) reduced.push(s.ref)
        s.d.posted+=posted
        matched+=posted
        if(posted<s.n) (s.when>latest.day?s.d.later:s.d.waiting).push(s.ref)
        if(s.when>c.due){late++;s.d.late.push(s.ref)}
      }
      value+=latest.balance*c.price
      if(!Number.isSafeInteger(value)) fail('Gross amount exceeds the supported total. Review fewer cycles.')
      const gap=c.opening-matched-latest.balance
      const hold=gap!==0||reduced.length>0
      if(hold){
        conflicts++
        emit('bad',c.id+' / statement',latest.day,'–','–',matched,c.due,[gap?'Open balance differs by '+Math.abs(gap):'',reduced.length?'Check reduced credits '+reduced.slice(0,3).join(', '):''].filter(Boolean).join(' · '))
      }
      for(const d of ds){
        const left=d.allocated-d.returned,held=d.returned-d.posted
        outstanding+=left
        waiting+=held
        const warn=left||held||d.planned||d.late.length
        const actions=[]
        if(hold) actions.push('Resolve statement first')
        else{
          if(d.late.length) actions.push('Check late slip '+d.late[0]+(d.late.length>1?' +'+(d.late.length-1):''))
          if(d.planned>left) actions.push('Reduce plan by '+(d.planned-left))
          if(left){
            if(c.asOf>c.due) actions.push('Overdue · verify '+left)
            else if(left>d.planned) actions.push('Plan '+(left-d.planned))
            if(c.asOf<=c.due&&d.planned) actions.push('Pick up '+Math.min(left,d.planned))
          }
          if(d.waiting.length) actions.push('Trace '+d.waiting.slice(0,2).join(', ')+(d.waiting.length>2?' +'+(d.waiting.length-2):''))
          if(d.later.length) actions.push('After cutoff · '+count(d.later.length,'slip'))
        }
        emit(hold?'bad':left&&c.asOf>=c.due?'bad':warn?'warn':'ok',c.id+' / '+d.depot,d.owner,left,held,d.posted,c.due,actions.join(' · ')||'Reconciled')
      }
    }
    return finish([
      metric('Still at depots',outstanding,'Assigned less returned'),
      metric('Awaiting credit',waiting,'Receipted, not yet posted'),
      metric('Open value','SEK '+amount(value),'Latest reported balance')
    ],['Cycle / depot','Owner','To return','Pending','Posted','Due','Next step'],
    (conflicts?count(conflicts,'cycle')+' on hold. Resolve statement differences before using physical counts. ':'')+
    (late?'Check late returns with the carrier ('+late+'). ':'')+
    'Trace a receipt before scheduling any replacement pickup. The open value is gross exposure at the statement date.')

  }
}),
{"label":"Depot actions","request":"Please reconcile this pallet balance and confirm any missing return slips.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-package\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5\" />\n  <path d=\"M12 12l8 -4.5\" />\n  <path d=\"M12 12l0 9\" />\n  <path d=\"M12 12l-8 -4.5\" />\n  <path d=\"M16 5.25l-8 4.5\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-receipt\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2m4 -14h6m-6 4h6m-2 4h2\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-stack\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12 6l-8 4l8 4l8 -4l-8 -4\" />\n  <path d=\"M4 14l8 4l8 -4\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/pallet-return-desk/index.html","guid":"e89972f8-af62-49c9-a915-350a5ea0b157","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T01",color:"#006750",advice:(row,level,tables)=>{
  const [ref,owner,remaining,pending,posted,due,status]=row
  const pack=(title,why,action,question)=>({title,why,action,question})
  const n=+remaining,h=+pending
  const units=q=>q+' pallet'+(q===1?'':'s')
  const norm=s=>String(s).trim().normalize('NFC').toUpperCase()
  const balance=units(n)+' at the depot and '+units(h)+' awaiting credit.'
  if(remaining==='–'){
    const cycle=tables[0].find(c=>norm(c[0]+' / statement')===norm(ref))
    const statement=tables[3].find(s=>norm(s[0])===norm(cycle?.[0])&&s[1]===owner)
    const expected=Number(cycle?.[4])-Number(posted)
    const gap=statement&&Number.isFinite(expected)&&+statement[2]!==expected
    return pack('Reconcile the statement',gap?'The carrier shows '+statement[2]+' open against '+expected+' from matched credits.':'At least one receipt lost credit in the snapshot dated '+owner+'.',
      'Compare receipt postings across statements before assigning further returns.',
      'Could you confirm the open balance and explain the posting changes for '+ref+' dated '+owner+'?')
  }
  if(status==='Resolve statement first')return pack('Pause depot dispatch','The cycle has an unresolved statement difference with '+posted+' posted here.',
    'Reconcile the cycle with the carrier before scheduling another pickup.',
    'Could you verify the latest statement for '+ref+' before we arrange further returns?')
  if(level==='ok')return pack('Balance reconciled',+posted===1?'The single allocated pallet has a matching credit.':'All '+posted+' allocated units have matching credits.',
    'Keep the receipts with the statement for the next reconciliation.',
    'Could you confirm that the next statement carries no new balance for '+ref+'?')
  const past=level==='bad'&&/(?:^| · )Overdue · verify \d+/.test(status)
  if(n&&past)return pack('Verify overdue returns',units(n)+' remained at the depot after the '+due+' deadline.',
    'Ask the carrier whether a late return can still be credited before booking transport.',
    'Could you confirm whether '+units(n)+' from '+ref+' can still be returned after '+due+'?')
  if(status.startsWith('Check late slip'))return pack('Check late receipts','A recorded return falls after '+due+' with '+units(h)+' still awaiting credit overall.',
    'Verify acceptance of each late receipt against the carrier statement.',
    'Could you confirm how the carrier treated the late return for '+ref+' after '+due+'?')
  if(/^(?:Reduce plan by )\d+/.test(status)){
    const excess=status.match(/Reduce plan by (\d+)/)?.[1]
    return pack('Reduce the pickup plan','The pickup plan exceeds the physical balance by '+units(+excess)+'.',
      'Compare open bookings with the '+units(n)+' still at the depot before dispatch.',
      'Could you check whether the planned pickup for '+ref+' should be reduced by '+units(+excess)+'?')
  }
  if(n){
    const unplanned=Number(status.match(/(?:^| · )Plan (\d+)/)?.[1]||0)
    return pack(level==='bad'?'Return deadline today':unplanned?'Complete the pickup plan':'Verify planned pickup',
      'The register shows '+balance,
      unplanned?'Arrange collection for '+units(unplanned)+' still outside the plan by '+due+'.':'Verify the pickup slot for '+units(n)+' by '+due+'.',
      'Could you confirm the collection plan for '+units(n)+' at '+ref+' by '+due+'?')
  }
  const after=status.includes('After cutoff')&&!status.includes('Trace ')
  return pack(after?'Await the next statement':'Trace outstanding credits',
    'All physical returns are recorded, with '+units(h)+' awaiting statement credit.',
    after?'Match the later receipts to the next statement before chasing a credit.':'Compare the uncredited receipts with the latest statement before booking any return.',
    'Could you confirm when '+units(h)+' already returned for '+ref+' will appear as credits?')
}});
