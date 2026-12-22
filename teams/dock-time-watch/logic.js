"use strict";
window.reviewApp=Object.assign(({
  id:'T04',
  name:'Dock Time Watch',
  slug:'dock-time-watch',
  summary:'Prioritize dock stops by the next waiting charge and check handoffs.',
  description:'Receiving leads can review vehicle arrivals, agreed start times and waiting tariffs at a chosen point in time. Dock Time Watch separates early arrivals from active waits and completed stops. It highlights the next charge boundary and checks whether the person responsible acknowledged that specific warning. Estimated charges stay separate from confirmed invoices.',
  workflow:'Set the review time and warning windows. Add the contract terms and stop timestamps in UTC. Review upcoming thresholds. Record the time a warning was sent and who acknowledged it. Advance the review time and rerun. Enter the actual end of the billable wait to close a stop.',
  limit:'This is a manual snapshot. It does not notify staff, monitor continuously, book a dock or send invoices. Use confirmed waiting terms with whole minutes and one first-step fee followed by equal subsequent steps. Only SEK is supported.',
  keywords:['dock waiting time','receiving desk','detention charges'],
  tables:[
    {name:'Review clock',headers:['Review UTC','Warn before min','Escalate after min'],rows:[
      ['2026-12-18 10:25','15','5']
    ],hint:'One review timestamp. Use UTC with YYYY-MM-DD HH:mm for all dates. Advance the clock manually. The lead time and response target are in whole minutes.'},
    {name:'Tariffs',headers:['Plan','Free min','Step min','First SEK','Later SEK'],rows:[
      ['Local','30','30','560','720'],['Bulk','60','30','700','700']
    ],hint:'Use the confirmed free period and fees. Each started step beyond the free period counts. Example rates are illustrative.'},
    {name:'Stops',headers:['Stop','Dock','Plan','Arrival UTC','Eligible UTC','Released UTC','Lead'],rows:[
      ['V-071','Bay 3','Local','2026-12-18 09:30','2026-12-18 09:30','','North'],
      ['V-072','Bay 4','Local','2026-12-18 09:45','2026-12-18 10:00','','North'],
      ['V-073','Bay 1','Bulk','2026-12-18 10:10','2026-12-18 10:45','','West'],
      ['V-074','Bay 5','Local','2026-12-18 08:30','2026-12-18 08:30','2026-12-18 09:42','South'],
      ['V-075','Bay 6','Bulk','2026-12-18 09:35','2026-12-18 09:35','','West'],
      ['V-076','Bay 2','Local','2026-12-18 10:20','2026-12-18 10:00','','South']
    ],hint:'The clock starts at the later of physical arrival and agreed eligibility. Repeat the arrival if waiting starts immediately. Released is the end of chargeable waiting, blank while active.'},
    {name:'Warning log',headers:['Stop','Boundary UTC','Sent UTC','Seen UTC','Seen by'],rows:[
      ['V-071','2026-12-18 10:00','2026-12-18 09:50','2026-12-18 09:52','Ops 3'],
      ['V-071','2026-12-18 10:30','2026-12-18 10:17','',''],
      ['V-075','2026-12-18 10:35','2026-12-18 10:21','2026-12-18 10:23','Ops 1']
    ],hint:'Optional. One warning per stop and threshold timestamp. Copy the full next UTC boundary, then record the actual send time. Fill both Seen fields together. Earlier replies never clear later warnings.'}
  ],
  run(tables) {
    const fail = s => { throw new Error(s) }
    const widths = [3,5,7,5]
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
    const result = []
    const emit = (level,...row) => result.push({level,row:row.map(String)})
    const metric = (label,value,hint) => ({label,value:String(value),hint})
    const finish = (metrics,headers,note) => {
      const order={bad:0,warn:1,info:2,ok:3}
      result.sort((a,b)=>order[a.level]-order[b.level])
      return {metrics,headers,rows:result.map(x=>x.row),levels:result.map(x=>x.level),note}
    }
    if(!Array.isArray(tables)||tables.length!==4||tables[0].length!==1)fail('Provide exactly one review clock plus tariffs, stops and warning log.')
    const [[at,warning,escalate]]=tables[0],now=stamp(at,'Review UTC'),lead=int(warning,'Warn before min',1,1440),sla=int(escalate,'Escalate after min',1,1440)
    const plans=new Map(),stops=new Map()
    for(const [id,free,step,first,next] of tables[1]){
      unique(plans,key(id,'Plan'),{free:int(free,'Free min',0,10080),step:int(step,'Step min',1,1440),first:money(first,'First SEK'),next:money(next,'Later SEK')},'tariff '+id)
    }
    for(const [id,dock,plan,arrival,eligible,released,owner] of tables[2]){
      const tariff=plans.get(key(plan,'Plan'))||fail('Unknown plan for '+id+'.')
      const a=stamp(arrival,'Arrival'),start=Math.max(a,stamp(eligible,'Eligibility')),end=released?stamp(released,'Release'):now
      if(a>now||end<a||end>now)fail('Check arrival, release and review order for '+id+'.')
      const mins=Math.max(0,end-start),boundary=start+tariff.free
      const steps=Math.max(0,Math.ceil((mins-tariff.free)/tariff.step))
      const fee=steps?tariff.first+(steps-1)*tariff.next:0
      const next=boundary+steps*tariff.step
      if(!Number.isSafeInteger(fee)||next>Date.UTC(9999,11,31,23,59)/60000)fail('Review interval is too large on '+id+'.')
      unique(stops,key(id,'Stop'),{id,dock:label(dock,'Dock'),owner:label(owner,'Lead'),a,start,end,tariff,released:!!released,mins,boundary,steps,fee,next,logs:new Map()},'stop '+id)
    }
    if(!stops.size)fail('Enter at least one stop.')
    for(const [id,cutoff,sent,seen,who] of tables[3]){
      const s=stops.get(key(id,'Warning stop'))||fail('No stop for warning '+id+'.')
      const t=stamp(cutoff,'Boundary'),a=stamp(sent,'Sent'),b=seen?stamp(seen,'Seen'):null
      if(t<s.boundary||(t-s.boundary)%s.tariff.step!==0)fail('Boundary does not match the current tariff clock for '+id+'.')
      if(a<s.a||a>s.end||a>t)fail('Warning must be sent during the stop and no later than its boundary for '+id+'.')
      if(!!seen!==!!who||seen&&(b<a||b>s.end))fail('Check the response time and reviewer for '+id+'.')
      if(who)label(who,'Seen by')
      unique(s.logs,t,{sent:a,seen:b},'warning for '+id+' at '+cutoff)
    }
    let urgent=0,active=0,snapshot=0,closed=0,attention=0
    for(const s of [...stops.values()].sort((a,b)=>a.next-b.next)){
      const until=s.next-now,log=s.logs.get(s.next),increase=s.steps?s.tariff.next:s.tariff.first
      const due=until<=lead,remaining=Math.max(0,s.boundary-now)
      let status='Monitor',level='info'
      if(s.released){
        status='Closed · '+count(s.steps,'step')
        level=s.fee>0?'info':'ok'
        closed+=s.fee
      }else{
        active++
        snapshot+=s.fee
        if(due)urgent++
        // Moving into the next billing step must not make an unanswered escalation disappear.
        // A later explicit acknowledgement resolves earlier warnings for this same stop.
        const entries=[...s.logs]
        const overdue=entries.some(([cut,entry])=>
          cut<s.next&&entry.seen===null&&now-entry.sent>=sla&&
          !entries.some(([later,reply])=>later>cut&&reply.seen!==null&&reply.seen>=entry.sent))
        if(overdue){
          status='Escalate · prior warning'
          level='bad';attention++
        }else if(log?.seen!=null){
          status='Seen · '+(until===0?'due now':until+' min left')
          level=due?'warn':'ok'
          if(until===0){level='bad';attention++}
        }else if(log&&now-log.sent>=sla){
          status='Escalate · no reply'
          level='bad';attention++
        }else if(due&&until===0){
          status='Act now'
          level='bad';attention++
        }else if(log){
          level='warn';status='Await reply · '+until+' min'
        }else if(due){
          level='warn';status='Warn · '+until+' min left'
        }else if(now<s.start)status='Early · starts '+clock(s.start)
        else if(remaining>0)status='Free · '+remaining+' min left'
        else status='Next in '+until+' min'
      }
      emit(level,s.id,s.dock+' · '+s.owner,s.mins,amount(s.fee),s.released?'–':clock(s.next),s.released?'–':'+'+amount(increase),status)
    }
    if(!Number.isSafeInteger(snapshot+closed))fail('Total fees exceed the supported precision.')
    return finish([
      metric('Near threshold',urgent,'Within '+lead+' min · '+active+' open'),
      metric('Immediate action',attention,'Escalation or boundary due'),
      metric('Active wait cost','SEK '+amount(snapshot),'Estimated charges so far')
    ],['Stop','Dock / lead','Wait min','SEK','Next UTC','Step SEK','Action'],
    'Review at '+at+' UTC. Closed estimates total SEK '+amount(closed)+'. A new step starts after its boundary. Update the manual clock and rerun before acting.')

  }
}),
{"label":"Receiving queue","request":"Please check this stop against the signed time and alert the dock lead where necessary.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-truck-loading\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M2 3h1a2 2 0 0 1 2 2v10a2 2 0 0 0 2 2h15\" />\n  <path d=\"M9 9a3 3 0 0 1 3 -3h4a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-4a3 3 0 0 1 -3 -3l0 -2\" />\n  <path d=\"M7 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />\n  <path d=\"M16 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-clock-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M20.942 13.021a9 9 0 1 0 -9.407 7.967\" />\n  <path d=\"M12 7v5l3 3\" />\n  <path d=\"M15 19l2 2l4 -4\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-receipt\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16l-3 -2l-2 2l-2 -2l-2 2l-2 -2l-3 2m4 -14h6m-6 4h6m-2 4h2\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/dock-time-watch/index.html","guid":"ca4f1dab-87a2-4289-99d2-54e6e687ff47","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T04",color:"#974227",advice:(row,level,tables)=>{
  const [id,dock,mins,cost,cutoff,delta,status]=row
  const [review,lead,sla]=tables[0][0]
  const pack=(title,why,action,question)=>({title,why,action,question})
  const stop='stop '+id
  const next=cutoff+' UTC'
  const fee='SEK '+String(delta).replace(/^\+/,'')
  if(status.startsWith('Closed'))return pack('Verify the closed stop',
    'The recorded wait of '+mins+' min gives an estimated charge of SEK '+cost+'.',
    'Match the release timestamp and tariff to the final carrier invoice.',
    'Could you verify the recorded '+mins+' min wait and invoice amount for '+stop+'?')
  if(status==='Escalate · prior warning')return pack('Escalate the earlier warning',
    'A prior warning remains unanswered beyond the '+sla+' min target after a billing step passed.',
    'Call the receiving lead and confirm responsibility before the next threshold.',
    'Could you take ownership of '+stop+' and confirm the plan before '+next+'?')
  if(status==='Escalate · no reply')return pack('Escalate to the lead',
    'The warning for '+next+' has no reply within the '+sla+' min target.',
    'Contact the backup lead directly and record the actual acknowledgment.',
    'Could you confirm who can act on '+stop+' at the '+next+' threshold?')
  if(status==='Act now'||status.includes('due now'))return pack('Check the dock now',
    'The review clock is at the '+next+' boundary for a step of '+fee+'.',
    'Confirm the actual release time with the dock lead before updating the wait.',
    'Could you confirm whether '+stop+' was released by '+next+'?')
  if(status.startsWith('Seen'))return pack('Track the acknowledged warning',
    'The warning for '+next+' has a reply but the stop remains open.',
    'Verify progress with the lead and enter the release time when known.',
    'Could you confirm the expected release time for '+stop+' ahead of '+next+'?')
  if(status.startsWith('Await reply'))return pack('Check for a reply',
    'A warning was logged for '+next+' without a recorded reply.',
    'Check with the lead and escalate after '+sla+' min without acknowledgment.',
    'Could you acknowledge the warning for '+stop+' at '+next+'?')
  if(status.startsWith('Warn'))return pack('Warn the receiving lead',
    'The '+fee+' step is within the '+lead+' min warning window.',
    'Send a warning to the receiving lead and log the actual send time.',
    'Could you confirm the dock plan for '+stop+' before the '+next+' threshold?')
  if(status.startsWith('Early'))return pack('Confirm the agreed start',
    'The eligible waiting period starts at '+status.slice('Early · starts '.length)+' UTC.',
    'Check the agreed slot before counting any early arrival time.',
    'Could you verify the agreed waiting start for '+stop+' against the booking?')
  if(status.startsWith('Free'))return pack('Monitor the free period',
    'The free period runs to '+next+' at the current tariff.',
    'Advance the review clock before the warning window closes.',
    'Could you confirm whether '+stop+' is expected to clear by '+next+'?')
  return pack('Track the next charge',
    'At '+review+' UTC the estimated wait charge is SEK '+cost+'.',
    'Check the next '+fee+' step against the expected release time.',
    'Could you confirm progress on '+stop+' before the next boundary at '+next+'?')
}});
