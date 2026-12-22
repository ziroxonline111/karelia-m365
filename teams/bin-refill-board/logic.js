"use strict";
window.reviewApp=Object.assign(({
  id:'T05',
  name:'Bin Refill Board',
  slug:'bin-refill-board',
  summary:'Merge duplicate bin scans and prioritize stations with both bins empty.',
  description:'Materials teams can track paired supply bins using tag IDs and a time-ordered scan register. Repeated empty signals for an open bin reuse the same ticket. Bin Refill Board highlights double shortages, shows the oldest refill deadline and preserves the assignment until a matching refill event arrives. Completed cycles stay available for review.',
  workflow:'Register both physical bin tags for each station and part. Enter an Empty event using a new sequence number. That sequence becomes the ticket ID. Enter Claim and Refill with the same tag and original ticket. Advance the review clock and rerun to see current shortages and overdue cycles.',
  limit:'The initial state assumes both bins are full before the event history. This tool uses typed, imported or scanner-entered tag values. It does not access a camera, send messages, synchronize devices or control purchasing.',
  keywords:['two bin system','refill signals','materials handling'],
  tables:[
    {name:'Bin pairs',headers:['Loop','Item','Station','Tag A','Tag B','Target min','Team'],rows:[
      ['L-11','M6 nut','Assembly 2','N-21','N-22','25','Supply A'],
      ['L-12','Cable clip','Assembly 3','C-41','C-42','30','Supply A'],
      ['L-13','Blue seal','Packing 1','S-81','S-82','15','Supply B'],
      ['L-14','Steel shim','Press 4','H-11','H-12','20','Supply C'],
      ['L-15','Label roll','Packing 3','R-31','R-32','20','Supply B']
    ],hint:'One loop per station and item. Each tag must be unique across the full register. Target minutes run from the first empty scan until refill.'},
    {name:'Event register',headers:['Seq','At UTC','Tag','Action','Ticket','By'],rows:[
      ['101','2026-12-17 09:00','N-21','Empty','','Line 2'],
      ['102','2026-12-17 09:02','N-21','Empty','','Line 2'],
      ['103','2026-12-17 09:03','N-21','Claim','101','Team 1'],
      ['104','2026-12-17 09:04','C-41','Empty','','Line 3'],
      ['105','2026-12-17 09:06','H-11','Empty','','Press 4'],
      ['106','2026-12-17 09:13','H-11','Refill','105','Team 3'],
      ['107','2026-12-17 09:19','N-22','Empty','','Line 2'],
      ['108','2026-12-17 09:28','S-82','Empty','','Pack 1'],
      ['109','2026-12-17 09:31','S-82','Claim','108','Team 2']
    ],hint:'Sequence controls event order and must increase with time. Empty starts a ticket, so leave Ticket blank. Claim or Refill must reference the first Empty sequence for that exact tag. Use UTC, YYYY-MM-DD HH:mm.'},
    {name:'Review clock',headers:['Review UTC'],rows:[
      ['2026-12-17 09:35']
    ],hint:'One manual review time in UTC, equal to or later than all scans. Refresh it before checking deadlines.'}
  ],
  run(tables) {
    const fail = s => { throw new Error(s) }
    const widths = [7,6,1]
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
    const clock = t => new Date(t*60000).toISOString().slice(0,16).replace('T',' ')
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
    if(!Array.isArray(tables)||tables.length!==3||tables[2].length!==1)fail('Provide bin pairs, an event register and one review time.')
    const now=stamp(tables[2][0][0],'Review UTC')
    const loops=new Map(),tags=new Map(),positions=new Map(),events=new Map(),tickets=new Map()
    for(const [id,part,station,first,second,minutes,team] of tables[0]){
      const loop={id,item:label(part,'Item'),station:label(station,'Station'),target:int(minutes,'Target',1,10080),team:label(team,'Team'),bins:[],closed:0,late:0,duplicates:0}
      unique(positions,JSON.stringify([key(station,'Station'),key(part,'Item')]),true,'station and item pair '+station+' / '+part)
      unique(loops,key(id,'Loop'),loop,'loop '+id)
      for(const tag of [first,second]){
        const bin={tag,loop,ticket:null}
        unique(tags,key(tag,'Tag'),bin,'physical tag '+tag)
        loop.bins.push(bin)
      }
    }
    if(!loops.size)fail('Add at least one pair of bins.')
    for(const [seq,at,tag,action,ref,who] of tables[1]){
      const n=int(seq,'Sequence',1,999999999)
      const bin=tags.get(key(tag,'Event tag'))||fail('Unknown tag at event '+seq+'.')
      const a=opt(action,'Action',['Empty','Claim','Refill'])
      const t=stamp(at,'Event time')
      if(t>now)fail('Event '+seq+' is after the review time.')
      if(a==='Empty'&&ref)fail('Leave Ticket blank for Empty at event '+seq+'.')
      unique(events,n,{n,t,bin,action:a,ref:a==='Empty'?null:int(ref,'Ticket at event '+seq,1,999999999),by:label(who,'By')},'sequence '+seq)
    }
    let previous=-Infinity,merged=0,closed=0,late=0
    for(const {n,t,bin,action,ref,by} of [...events.values()].sort((a,b)=>a.n-b.n)){
      const loop=bin.loop
      const skipped=()=>{merged++;loop.duplicates++}
      if(t<previous)fail('Event '+n+' predates the preceding sequence. Check order and date.')
      previous=t
      if(action==='Empty'){
        if(bin.ticket){skipped();continue}
        const due=t+loop.target
        if(due>Date.UTC(9999,11,31,23,59)/60000)fail('Invalid deadline on event '+n+'.')
        const ticket={n,t,due,claimed:'',bin,done:false}
        bin.ticket=ticket
        tickets.set(n,ticket)
        continue
      }
      const ticket=tickets.get(ref)
      if(!ticket||ticket.bin!==bin)fail('Event '+n+' needs the first Empty sequence for tag '+bin.tag+'.')
      if(ticket.done){
        if(action==='Refill'){
          if(bin.ticket)loop.stale=true
          skipped();continue
        }
        fail('Claim '+n+' references a completed ticket.')
      }
      if(action==='Claim'){
        if(ticket.claimed){
          if(key(ticket.claimed,'Assigned')!==key(by,'By'))fail('Ticket '+ref+' already has an owner. Check claim '+n+'.')
          skipped()
        }else ticket.claimed=by
        continue
      }
      ticket.done=true
      loop.closed++;closed++
      if(t>ticket.due){loop.late++;late++}
      bin.ticket=null
    }
    let double=0,open=0,overdue=0
    const queue=[...loops.values()].map(loop=>{
      const active=loop.bins.map(b=>b.ticket).filter(Boolean).sort((a,b)=>a.due-b.due)
      return {loop,active,deadline:active[0]?.due??Infinity}
    }).sort((a,b)=>b.active.length-a.active.length||a.deadline-b.deadline)
    for(const {loop,active,deadline} of queue){
      open+=active.length
      overdue+=active.filter(t=>now>t.due).length
      let level='ok',step=loop.closed?'Refilled':'Stocked'
      if(active.length===2){
        double++;level='bad';step='Both empty · dispatch'
      }else if(active.length){
        if(now>deadline){level='bad';step='Overdue '+(now-deadline)+' min'}
        else if(now===deadline){level='warn';step='Due now'}
        else if(!active[0].claimed){level='warn';step='Assign pickup'}
        else{level='warn';step='Refill in '+(deadline-now)+' min'}
      }else if(loop.late){level='info';step='Refilled · late'}
      const activeInfo=active.map(t=>t.bin.tag+' #'+t.n).join(' / ')
      const owners=active.map(t=>t.claimed||loop.team).join(' / ')
      const details=loop.stale?'Verify old refill':loop.duplicates?count(loop.duplicates,'repeat'):'–'
      if(loop.stale&&!active.length)level='warn'
      emit(level,loop.id,loop.item+' · '+loop.station,activeInfo||'–',owners||loop.team,active.length?clock(deadline):'–',details,step)
    }
    return finish([
      metric('Open refills',open,overdue+' past target'),
      metric('Both bins empty',double,'Loops needing priority'),
      metric('Repeats merged',merged,'No extra tickets created')
    ],['Loop','Item / station','Tag / ticket','Owner or team','First due UTC','Repeat scans','Next step'],
    'At '+clock(now)+' UTC, '+count(closed,'refill')+' completed, '+late+' late. Escalate paired shortages immediately. Use the original ticket number for each tag when confirming a refill.')

  }
}),
{"label":"Refill queue","request":"Please check this station and confirm the refill against the correct bin tag.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-package\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5\" />\n  <path d=\"M12 12l8 -4.5\" />\n  <path d=\"M12 12l0 9\" />\n  <path d=\"M12 12l-8 -4.5\" />\n  <path d=\"M16 5.25l-8 4.5\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-alert-circle\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\" />\n  <path d=\"M12 8v4\" />\n  <path d=\"M12 16h.01\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-arrow-loop-right\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12 21v-13a4 4 0 1 0 -4 4h13\" />\n  <path d=\"M17 16l4 -4l-4 -4\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/bin-refill-board/index.html","guid":"d718df0b-7755-4a8c-bfc5-98ac5e7cc825","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T05",color:"#10647c",advice:(row,level,tables)=>{
  const [loop,station,ticket,owner,at,repeats,status]=row
  const pack=(title,why,action,question)=>({title,why,action,question})
  const stale=repeats==='Verify old refill'
  const due=at+' UTC'
  const ref=loop+' ('+ticket+')'
  if(status.startsWith('Both empty'))return pack('Prioritize both empty bins',
    'Two tickets remain open and the first deadline is '+due+'.',
    stale?'Verify the old refill against the tag before dispatching both current tickets.':'Coordinate one dispatch covering both tags and record each refill separately.',
    'Could you prioritize both tags for '+ref+' and confirm the refill times?')
  if(status.startsWith('Overdue'))return pack('Escalate the missed refill',
    'The current ticket is '+status.slice(8)+' overdue against the '+due+' target.',
    stale?'Verify the old refill against the open ticket before escalating the shortage.':'Check the bin on site and escalate the open ticket to the supply lead.',
    'Could you confirm the current bin status and expected refill time for '+ref+'?')
  if(stale)return pack('Verify the old refill',
    'A repeated refill referenced an earlier ticket while a newer ticket was open for '+loop+'.',
    'Compare the tag and original ticket sequence with the physical bin.',
    'Could you verify which ticket the repeated refill for '+loop+' actually closed?')
  if(status==='Due now')return pack('Check the bin now',
    'The refill deadline of '+due+' matches the review clock.',
    'Verify the physical refill before recording completion on the original ticket.',
    'Could you check whether '+ref+' was refilled by '+due+'?')
  if(status==='Assign pickup')return pack('Assign one pickup',
    'One ticket remains unclaimed with a target of '+due+'.',
    'Assign a runner to the original ticket and record the claim.',
    'Could you confirm who can handle '+ref+' by '+due+'?')
  if(status.startsWith('Refill in'))return pack('Check refill progress',
    'The claimed ticket has '+status.slice(10)+' left until its target.',
    'Check progress with the current runner before creating any additional work.',
    'Could you confirm the expected refill time for '+ref+' against the '+due+' target?')
  if(status==='Refilled · late')return pack('Review the late refill',
    'At least one closed ticket for '+loop+' exceeded the refill target.',
    'Compare the empty and refill timestamps to identify where the delay arose.',
    'Could you confirm the reason for the missed refill target on '+loop+'?')
  if(status==='Refilled')return pack('Refill recorded',
    'No open tickets remain for '+loop+' after the recorded refill.',
    'Retain the completed sequence and wait for a new empty signal.',
    'Could you flag any mismatch between the recorded refill and the physical bins for '+loop+'?')
  return pack('No open signal',
    'The event history for '+loop+' has no open refill ticket.',
    'Verify starting stock before relying on the assumed full bins.',
    'Could you confirm both starting bin levels for '+loop+'?')
}});
