"use strict";
window.reviewApp=Object.assign(({
  id:'T02',
  name:'Shift Reply Check',
  slug:'shift-reply-check',
  summary:'Find changed shifts that still need a reply from the right person.',
  description:'Scheduling teams can compare published shift revisions with a reply register. Shift Reply Check flags changed times, locations and assignees. It separates drafts and detects replies that refer to an older assignment. Former assignees stay on a separate release list after a reassignment or cancellation so supervisors can follow up privately.',
  workflow:'Enter the revision history, using one stable ID per shift. Add replies for the revision and the exact schedule the person saw. Review the call list, then record updated replies. After a transfer or cancellation, record Released for the previous worker using the revision that removed them and their previous slot details.',
  limit:'This is a manual communication check, not an attendance record. It does not read or change Shifts, send messages, verify identity or prove legal acceptance. Use pseudonymous staff IDs and one consistent time basis.',
  keywords:['shift acknowledgment','schedule changes','roster follow-up'],
  tables:[
    {name:'Shift history',headers:['Shift','Revision','State','Staff ID','Start','End','Location'],rows:[
      ['W-18','1','Published','P-31','2026-12-21 08:00','2026-12-21 12:00','North gate'],
      ['W-18','2','Published','P-31','2026-12-21 09:00','2026-12-21 13:00','North gate'],
      ['W-18','3','Published','P-31','2026-12-21 09:00','2026-12-21 13:00','East gate'],
      ['W-24','1','Published','P-18','2026-12-21 10:00','2026-12-21 16:00','Museum'],
      ['W-24','2','Published','P-23','2026-12-21 10:00','2026-12-21 16:00','Museum'],
      ['W-26','1','Published','P-42','2026-12-21 14:30','2026-12-21 18:00','Terminal B'],
      ['W-26','2','Draft','P-42','2026-12-21 15:30','2026-12-21 19:00','Terminal C'],
      ['W-31','1','Published','P-44','2026-12-21 21:00','2026-12-22 05:00','Central'],
      ['W-33','1','Published','P-05','2026-12-22 09:00','2026-12-22 11:00','Front desk'],
      ['W-33','2','Cancelled','','','','']
    ],hint:'Use increasing whole revision numbers and Published, Draft or Cancelled. Never overwrite an earlier version. Cancelled needs only the first three fields. Enter times as YYYY-MM-DD HH:mm.'},
    {name:'Replies',headers:['Shift','Revision','Staff ID','Start','End','Location','Reply'],rows:[
      ['W-18','2','P-31','2026-12-21 09:00','2026-12-21 13:00','North gate','Seen'],
      ['W-24','1','P-18','2026-12-21 10:00','2026-12-21 16:00','Museum','Seen'],
      ['W-24','2','P-23','2026-12-21 10:00','2026-12-21 16:00','Museum','Seen'],
      ['W-26','1','P-42','2026-12-21 14:30','2026-12-21 18:00','Terminal B','Seen'],
      ['W-31','1','P-44','2026-12-21 21:00','2026-12-22 05:00','Central','Cannot attend'],
      ['W-33','2','P-05','2026-12-22 09:00','2026-12-22 11:00','Front desk','Released']
    ],hint:'One response per person per revision. Use Seen, Cannot attend or Released. Copy the times and location actually acknowledged. Update an existing response if corrected.'}
  ],
  run(tables) {
    const fail = s => { throw new Error(s) }
    const widths = [7,7]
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
    const date = (v,k) => {
      const t=Date.parse(v+'T00:00:00Z')
      if(v.startsWith('0000-')||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==v) fail(k+' requires a valid YYYY-MM-DD date.')
      return v
    }
    const stamp = (v,k) => {
      if(!/^\d{4}-\d{2}-\d{2} ([01]\d|2[0-3]):[0-5]\d$/.test(v)) fail(k+' requires YYYY-MM-DD HH:mm in 24-hour time.')
      date(v.slice(0,10),k)
      return Date.parse(v.replace(' ','T')+':00Z')/60000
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
      const refs=new Set()
      for(const {row} of result){
        if(refs.has(row[0]))fail('Ambiguous result reference '+row[0]+'. Use distinct source labels without separator phrases.')
        refs.add(row[0])
      }
      const order={bad:0,warn:1,info:2,ok:3}
      result.sort((a,b)=>order[a.level]-order[b.level])
      return {metrics,headers,rows:result.map(x=>x.row),levels:result.map(x=>x.level),note}
    }
    if(!Array.isArray(tables)||tables.length!==2||!tables[0].length) fail('Provide a shift history and reply register.')
    const groups=new Map()
    let drafts=0,unmatched=0,published=0,seen=0,toCall=0,toRelease=0
    const slot=(p,a,b,l)=>{
      const person=key(p,'Staff ID')
      if(stamp(a,'Start')>=stamp(b,'End')) fail('End must be after start for '+p+'. Use the next date for overnight shifts.')
      return {p,person,a,b,l:label(l,'Location')}
    }
    const same=(a,b)=>a&&b&&a.person===b.person&&a.a===b.a&&a.b===b.b&&a.l===b.l
    for(const [id,version,status,p,a,b,l] of tables[0]){
      const k=key(id,'Shift'),v=int(version,'Revision',1),state=opt(status,'State',['Published','Draft','Cancelled'])
      if(!groups.has(k))groups.set(k,{id,revs:new Map()})
      const g=groups.get(k)
      if(state==='Cancelled'&&(p||a||b||l))fail('Clear staff, time and location on cancelled shift '+id+'.')
      const work=state==='Published'?slot(p,a,b,l):null
      if(state==='Draft')drafts++
      unique(g.revs,v,{v,state,work,replies:new Map()},'revision '+v+' on '+id)
    }
    for(const [id,version,p,a,b,l,status] of tables[1]){
      const k=key(id,'Reply shift'),v=int(version,'Reply revision',1),r=groups.get(k)?.revs.get(v)
      if(!r) fail('Unknown shift or revision on reply '+id+' / '+v+'.')
      if(r.state==='Draft')fail('A draft cannot have replies. Check '+id+' / '+v+'.')
      const s=slot(p,a,b,l),reply=opt(status,'Reply',['Seen','Cannot attend','Released'])
      unique(r.replies,s.person,{...s,reply},'reply from '+p+' for '+id+' / '+v)
    }
    const short=s=>s.a+' – '+(s.a.slice(0,10)===s.b.slice(0,10)?s.b.slice(11):s.b)
    for(const {id,revs} of groups.values()){
      let active=null,current=null,ack=null,hasEarlier=false,changed='New'
      const releases=new Map()
      let lastVersion=0,unseenGap=false
      for(const r of [...revs.values()].sort((a,b)=>a.v-b.v)){
        // Drafts explain a skipped publication. Unseen revisions might instead contain a change and reversion.
        if(lastVersion&&r.v!==lastVersion+1)unseenGap=true
        lastVersion=r.v
        if(r.state==='Draft')continue
        const work=r.work,prior=active
        if(!prior&&!work)fail('Cancellation on '+id+' needs a preceding published shift.')
        const leaving=prior&&prior.person!==work?.person
        if(leaving)releases.set(prior.person,{v:r.v,work:prior,released:false,invalid:false})
        if(work)releases.delete(work.person)
        if(!same(work,prior)){
          changed=!work?'Cancelled':!prior?'New':[
            leaving?'Staff':'',prior.a!==work.a||prior.b!==work.b?'Time':'',prior.l!==work.l?'Site':''
          ].filter(Boolean).join(' + ')
          ack=null
        }
        if(unseenGap&&same(work,prior)){
          changed='History gap'
          ack=null
        }
        unseenGap=false
        for(const [p,ans] of r.replies){
          if(work&&work.person===p&&ans.reply!=='Released'){
            ack=same(work,ans)?ans.reply:'Mismatch'
            if(ack==='Mismatch')unmatched++
            hasEarlier=true
          }else if(leaving&&prior.person===p&&ans.reply==='Released'){
            const rm=releases.get(p)
            rm.released=!!same(prior,ans)
            rm.invalid=!rm.released
            if(rm.invalid)unmatched++
          }else{
            unmatched++
            if(work&&work.person===p)ack='Mismatch'
            else emit('warn',id+' / review v'+r.v+' / '+ans.p,'v'+r.v,ans.p,short(ans),ans.l,'Other reply','Verify recipient')
          }
        }
        current=r
        active=work
      }
      if(!current) continue
      published++
      if(active){
        const valid=ack==='Seen'
        if(valid)seen++;else toCall++
        let action=valid?'Seen':ack==='Cannot attend'?'Arrange cover':ack==='Mismatch'?'Recheck reply':hasEarlier?'Request new reply':'Request reply'
        emit(valid?'ok':ack==='Cannot attend'||ack==='Mismatch'?'bad':'warn',id,'v'+current.v,active.p,short(active),active.l,changed,action)
      }
      for(const {v,work,released,invalid} of releases.values()){
        if(!released)toRelease++
        emit(released?'ok':invalid?'bad':'warn',id+' / release v'+v,'v'+v,work.p,short(work),work.l,!active&&v===current.v?'Cancelled':'Reassigned',released?'Release seen':invalid?'Verify release':'Confirm release')
      }
    }
    if(!published)fail('No published shifts found. Drafts are excluded.')
    return finish([
      metric('Call list',toCall,'Current replies needed'),
      metric('Release checks',toRelease,'Former assignments open'),
      metric('Confirmed seen',seen,'Current details matched')
    ],['Shift','Revision','Staff ID','Slot','Location','Change','Follow-up'],
    (unmatched?count(unmatched,'reply record')+' did not match the published context. Review those records. ':'')+
    count(drafts,'draft')+' excluded. Identical consecutive publications retain the reply. A change of time, site or assignee requires a new response. Follow up privately.')

  }
}),
{"label":"Reply register","request":"Please verify this published shift and reply with the revision and start time.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-clock-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M20.942 13.021a9 9 0 1 0 -9.407 7.967\" />\n  <path d=\"M12 7v5l3 3\" />\n  <path d=\"M15 19l2 2l4 -4\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-calendar-repeat\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12.5 21h-6.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v3\" />\n  <path d=\"M16 3v4\" />\n  <path d=\"M8 3v4\" />\n  <path d=\"M4 11h12\" />\n  <path d=\"M20 14l2 2h-3\" />\n  <path d=\"M20 18l2 -2\" />\n  <path d=\"M19 16a3 3 0 1 0 2 5.236\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-circle-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" />\n  <path d=\"M9 12l2 2l4 -4\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/shift-reply-check/index.html","guid":"926737b4-b7cf-43a0-b407-59fd844dde36","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T02",color:"#4650ae",advice:(row,level,tables)=>{
  const [ref,rev,staff,slot,location,change,status]=row
  const pack=(title,why,action,question)=>({title,why,action,question})
  const released=['Release seen','Verify release','Confirm release'].includes(status)
  const id=released?ref.slice(0,-(' / release '+rev).length):status==='Verify recipient'?ref.slice(0,-(' / review '+rev+' / '+staff).length):ref
  const target=id+' '+rev
  const when=slot+' at '+location
  if(status==='Verify recipient')return pack('Verify the recipient','A reply for '+target+' does not match the recorded assignment or release.',
    'Check the recipient privately before disclosing any schedule details.',
    'Could you check the intended recipient for the response linked to '+target+'?')
  if(status==='Release seen')return pack('Release acknowledged','The reply matches the former assignment removed in '+target+'.',
    'Retain the release record separately from any replacement assignment.',
    'Could you flag any remaining calendar entry for your former slot on '+target+'?')
  if(status==='Verify release')return pack('Check release details','The release reply differs from the previous slot removed in '+target+'.',
    'Compare the previous time and site with the release notice before closing it.',
    'Could you verify whether your release for '+target+' refers to the previous slot '+when+'?')
  if(status==='Confirm release')return pack('Confirm the previous slot','The '+(change==='Cancelled'?'cancellation':'reassignment')+' in '+target+' has no matching release reply.',
    'Contact the former assignee privately and record the release against the prior slot.',
    'Could you confirm you have seen the release of your previous slot '+when+' for '+target+'?')
  if(status==='Seen')return pack('Current details acknowledged','A matching reply covers the published details for '+target+'.',
    'Keep the reply with the schedule and check again after any assignment change.',
    'Could you let the scheduler know if your availability for '+target+' changes?')
  if(status==='Arrange cover')return pack('Find replacement cover','The assigned person reported they cannot attend the slot in '+target+'.',
    'Ask the scheduler to arrange cover and publish a new revision before collecting replies.',
    'Could you arrange cover for '+target+' at '+when+' and confirm the revised assignment?')
  if(status==='Recheck reply')return pack('Check the response','The recorded response does not match the current assignment details in '+target+'.',
    'Verify the published time, site and recipient before relying on the reply.',
    'Could you verify that your response to '+target+' refers to '+when+'?')
  if(change==='History gap')return pack('Check missing revisions','The history before '+target+' is incomplete, so an earlier reply cannot be carried forward.',
    'Restore missing revisions or collect a fresh reply from the current assignee.',
    'Could you confirm you have seen the current slot for '+target+' at '+when+'?')
  return pack(status==='Request new reply'?'Request a fresh reply':'Request an acknowledgment',
    'No matching acknowledgment covers the published slot in '+target+'.',
    'Send the current details privately and record the response against '+rev+'.',
    'Could you confirm you have seen the published slot '+when+' for '+target+'?')
}});
