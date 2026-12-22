"use strict";
window.reviewApp=Object.assign(({
  id:'T10',
  name:'Course Reserve Desk',
  slug:'course-reserve-desk',
  summary:'Review open course seats and identify the next eligible reserve.',
  description:'For internal course coordinators, compare session capacity with an approved reserve queue. Review time-limited offers, late replies and capacity changes. Keep one offer active per session, recheck attendance before booking and share the next actions with a colleague. All booking decisions stay with the coordinator.',
  workflow:'Update each session count from your booking system and enter a review time. List reserves in approved rank order. When you send an offer yourself, record its time. Log any reply and refresh counts before confirming in the booking system.',
  limit:'Manual snapshot. No offer is sent and no seat is reserved. A reply is an expression of interest. Check live availability, eligibility and timetable conflicts separately before booking. Use participant aliases.',
  keywords:['course waitlist','reserve queue','group cancellation'],
  tables:[
    {name:'Sessions',headers:['Session ID','Course','Start UTC','Capacity','Booked','Offer minutes','Checked UTC'],
      hint:'One row per session. Booked includes any confirmed reserves. Checked is the time of the latest live seat count. Use UTC YYYY-MM-DD HH:mm throughout.',
      rows:[
        ['S-61','Lean basics','2026-09-11 13:00','12','10','30','2026-09-10 12:35'],
        ['S-63','Site tour','2026-09-11 15:00','8','8','30','2026-09-10 12:44'],
        ['S-64','Drawing lab','2026-09-11 09:00','10','9','30','2026-09-10 12:40'],
        ['S-68','Stock control','2026-09-12 08:00','15','14','30','2026-09-10 12:40'],
        ['S-72','Team briefing','2026-09-12 15:00','6','6','20','2026-09-10 12:36'],
        ['S-80','Print workshop','2026-09-14 08:00','10','9','60','2026-09-10 10:00']
      ]},
    {name:'Reserve queue',headers:['Session ID','Reserve ID','Rank','Approved','Offered UTC','Outcome','Outcome UTC'],
      hint:'Rank 1 goes first. Approved is Yes or No. Leave unsent offers and pending outcomes blank. Log Yes, No, Cancelled or Booked with a time. Booked means a completed live booking counted in Sessions.',
      rows:[
        ['S-61','R-110','1','Yes','2026-09-10 11:15','Yes','2026-09-10 12:02'],
        ['S-61','R-117','2','No','','',''],
        ['S-61','R-124','3','Yes','','',''],
        ['S-61','R-128','4','Yes','','',''],
        ['S-63','R-204','1','Yes','2026-09-10 12:15','Yes','2026-09-10 12:32'],
        ['S-64','R-225','1','Yes','2026-09-10 12:30','Yes','2026-09-10 12:36'],
        ['S-68','R-240','1','Yes','2026-09-10 12:39','',''],
        ['S-68','R-244','2','Yes','','',''],
        ['S-72','R-248','1','Yes','','',''],
        ['S-80','R-260','1','Yes','','','']
      ]},
    {name:'Snapshot',headers:['Review UTC','Max count age minutes'],
      hint:'Set one review time and the maximum age of a live count from 1 to 1440 minutes. Offers expire at the deadline or at the start of the course, whichever is earlier.',
      rows:[['2026-09-10 12:45','20']]}
  ],
  run(tables){
    function check(rows, name, size, optional = false, max = 5000) {
      if (!Array.isArray(rows) || (!rows.length && !optional) || rows.length > max) throw Error(name + ' requires ' + (optional ? '0' : '1') + ' to ' + max + ' rows.');
      return rows.map((r, i) => {
        if (!Array.isArray(r) || r.length !== size || r.some(v => typeof v !== 'string' || v.length > 180 || /[\u0000-\u001f]/u.test(v))) throw Error('Check the cells in ' + name + ' row ' + (i + 1) + '.');
        return r.map(v => v.trim());
      });
    }
    function key(s, label) {
      // A placeholder is not evidence that two records refer to one real entity.
      s=s.normalize('NFC');
      if (/^(?:n\/a|not applicable|unknown|none|null|undefined|unassigned|tbd|tbc|okänd|ej angivet|ej angiven)$/iu.test(s)) throw Error('Replace the placeholder in '+label+' with a real ID or alias.');
      if (!/^[\p{L}\p{N}][\p{L}\p{N} _.@()+/-]{0,71}$/u.test(s) || s.includes('://')) throw Error('Check ' + label + '. Use a short label starting with a letter or digit.');
      return s.normalize('NFC').replace(/ +/g,' ').toUpperCase();
    }
    function number(s, label, min, max) {
      if (!/^\d+$/.test(s) || +s < min || +s > max) throw Error(label + ' must be a whole number from ' + min + ' to ' + max + '.');
      return +s;
    }
    function time(s, label, dayOnly = false) {
      const t = dayOnly ? s + ' 00:00' : s.replace('T', ' ');
      const fmt = dayOnly ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm in UTC';
      if (!/^[1-9]\d{3}-\d\d-\d\d \d\d:\d\d$/.test(t)) throw Error('Use ' + fmt + ' for ' + label + '.');
      const iso = t.replace(' ', 'T') + ':00Z';
      const n = Date.parse(iso);
      if (!Number.isFinite(n) || new Date(n).toISOString().slice(0,16) !== iso.slice(0,16)) throw Error('Check the calendar date and time for ' + label + '.');
      return n / 60000;
    }
    function stamp(t) {
      return new Date(t * 60000).toISOString().slice(0,16).replace('T',' ');
    }
    const courses=check(tables[0],'Sessions',7);
    const people=check(tables[1],'Reserve queue',7,true,20000);
    const [review]=check(tables[2],'Snapshot',2,false,1);
    const now=time(review[0],'review time');
    const age=number(review[1],'Max count age',1,1440);
    const list=new Map();
    for(const [sid,course,start,cap,count,windowMin,when] of courses){
      const id=key(sid,'session ID');
      if(!course)throw Error('Missing course for '+sid+'.');
      if(list.has(id))throw Error('Duplicate session '+sid+'.');
      const begins=time(start,'start of '+sid);
      const capacity=number(cap,'Capacity for '+sid,1,100000);
      const booked=number(count,'Booked for '+sid,0,100000);
      const window=number(windowMin,'Offer minutes for '+sid,1,10080);
      const checked=when?time(when,'count check for '+sid):null;
      if(checked!==null && checked>now)throw Error('Count check for '+sid+' follows the review time.');
      list.set(id,{sid,course,begins,open:capacity-booked,booked,window,checked,seen:new Set(),ranks:new Set(),queue:[]});
    }
    for(const [sid,rid,rawRank,approved,offered,outcome,reply] of people){
      const session=list.get(key(sid,'session for reserve'));
      if(!session)throw Error('Unknown session '+sid+' in Reserve queue.');
      const person=key(rid,'reserve ID');
      const rank=number(rawRank,'Rank for '+rid,1,99999999);
      if(session.seen.has(person))throw Error('Duplicate reserve '+rid+' for '+sid+'. Keep one row per person and session.');
      if(session.ranks.has(rank))throw Error('Resolve equal ranks in '+sid+' first.');
      session.seen.add(person);session.ranks.add(rank);
      if(!/^(yes|no)$/i.test(approved))throw Error('Approved needs Yes or No for '+rid+'.');
      const eligible=approved.toLowerCase()==='yes';
      const action=outcome.toLowerCase();
      if(!['','yes','no','booked','cancelled'].includes(action))throw Error('Unknown outcome for '+rid+'. Use Yes, No, Cancelled, Booked or blank.');
      const sent=offered?time(offered,'offer for '+rid):null;
      const at=reply?time(reply,'outcome for '+rid):null;
      if((sent!==null&&sent>now)||(at!==null&&at>now))throw Error('Offer or outcome is after the review for '+rid+'.');
      if(sent!==null&&sent>=session.begins)throw Error('Offer for '+rid+' must precede the session.');
      if(action&&(sent===null||at===null))throw Error('Record both offer and outcome times for '+rid+'.');
      if(!action&&at!==null)throw Error('Enter the outcome for '+rid+'.');
      if(at!==null&&at<sent)throw Error('Outcome precedes the offer for '+rid+'.');
      const expires=sent===null?null:Math.min(session.begins,sent+session.window);
      const accepted=action==='yes'&&at<expires;
      const awaiting=sent!==null&&!action&&now<expires;
      const late=action==='yes'&&at>=expires;
      session.queue.push({person,rid,rank,eligible,sent,action,at,expires,accepted,awaiting,late});
    }
    const result=[];
    let lateCount=0,expired=0,inReview=0;
    for(const s of list.values()){
      const queue=s.queue.sort((a,b)=>a.rank-b.rank);
      const confirmed=queue.filter(p=>p.action==='booked');
      const active=queue.filter(p=>p.accepted||p.awaiting);
      const candidate=queue.find(p=>p.eligible&&p.sent===null);
      const late=queue.filter(p=>p.late).length;
      lateCount+=late;
      expired+=queue.filter(p=>p.sent!==null&&!p.action&&!p.awaiting).length;
      const latest=confirmed.length?Math.max(...confirmed.map(p=>p.at)):null;
      let status='',task='',level='info',order=5;
      let who=active[0]?.rid||'None', until=active[0]?stamp(active[0].expires):'None';
      const live=active[0];

      if(s.open<0){
        status='Over capacity';level='bad';order=0;task='Check live attendance immediately';
      }else if(active.length>1){
        status='Offer conflict';level='bad';order=0;who=active.length+' active';until='—';task='Resolve overlapping offers before booking';
      }else if(confirmed.length>s.booked||confirmed.some(p=>!p.eligible||p.at>=s.begins)){
        status='Check booking';level='bad';order=0;task='Review eligibility and booking totals';
      }else if(now>=s.begins){
        status='Started';task=live?'Resolve outstanding interest':'No new offers';level=live?'warn':'ok';
      }else if(s.checked===null||now-s.checked>age||(latest!==null&&latest>=s.checked)){
        status='Refresh count';level='warn';order=1;task='Check live seats and update Sessions';
      }else if(s.open===0){
        status=live?'Seat filled':'Full';level=live?'bad':'ok';order=live?0:6;task=live?'Reconcile interest before proceeding':'No action';
      }else if(live){
        if(!live.eligible){status='Review approval';level='bad';order=0;task='Resolve eligibility or cancel the offer';}
        else if(candidate&&candidate.rank<live.rank){
          status='Rank conflict';level='bad';order=0;task='Verify skipped approved rank '+candidate.rank;
        }
        else if(live.accepted){
          // Within one timestamp minute we cannot prove that the count came after the reply.
          if(s.checked<=live.at){status='Recheck seat';level='warn';order=1;task='Refresh the count after the reply';}
          else {status='Ready to verify';order=2;task='Recheck in booking tool, then confirm if free';}
        }else{status='Waiting';order=4;task='Hold further offers until reply or expiry';}
      }else if(candidate){
        status='Offer next';order=3;who=candidate.rid;until=stamp(Math.min(s.begins,now+s.window));
        task='Contact rank '+candidate.rank+' and log offer'+(late?' · '+late+' late':'');
      }else{
        status='No reserve';level='warn';order=5;task=late?'Late reply needs separate review':'Find an eligible reserve';
      }
      result.push({s,level,order,status,task,who,until});
    }
    // A duplicated first-choice person across simultaneous sessions is a manual decision.
    const demand=new Map();
    for(const item of result){
      if(item.s.begins<=now)continue;
      for(const p of item.s.queue){
        if(!p.accepted&&!p.awaiting&&p.action!=='booked'&&!(item.status==='Offer next'&&item.who===p.rid))continue;
        const id=p.person+'|'+item.s.begins;
        if(!demand.has(id))demand.set(id,[]);
        demand.get(id).push({item,person:p.rid});
      }
    }
    const collisions=new Map();
    for(const items of demand.values())if(items.length>1)for(const {item,person} of items){
      if(!collisions.has(item))collisions.set(item,[]);
      collisions.get(item).push(person);
    }
    for(const [item,people] of collisions){
      // A confirmed participant can conflict while a different reserve is waiting.
      const names=people.join(', ');
      if(item.order===0){item.task+=' · Time conflict for '+names;continue;}
      item.status='Time conflict';item.order=0;item.level='bad';
      item.task='Check simultaneous sessions for '+names;
      if(item.who!==names)item.until='None';
      item.who=names;
    }
    result.sort((a,b)=>a.order-b.order||a.s.begins-b.s.begins||a.s.sid.localeCompare(b.s.sid));
    inReview=result.filter(x=>x.level==='warn'||x.level==='bad').length;
    return {
      metrics:[
        {label:'Offer next',value:String(result.filter(x=>x.status==='Offer next').length),hint:'One candidate per ready session'},
        {label:'Ready to verify',value:String(result.filter(x=>x.status==='Ready to verify').length),hint:'Interest received, final check needed'},
        {label:'Needs attention',value:String(inReview),hint:'Seat, count or queue exceptions'}
      ],
      headers:['Session','Course','Open seats','Reserve','Deadline UTC','Status','Coordinator action'],
      rows:result.map(x=>[x.s.sid,x.s.course,x.s.open<0?'Over by '+(-x.s.open):String(x.s.open),x.who,x.until,x.status,x.task]),
      levels:result.map(x=>x.level),
      note:stamp(now)+' UTC. '+lateCount+' late affirmative '+(lateCount===1?'reply':'replies')+' and '+expired+' expired unanswered '+(expired===1?'offer':'offers')+'. New deadlines assume immediate sending. Recheck seats and timetable conflicts in the booking tool. No seats have been reserved.'
    };
  }
}),
{"label":"Reserve decisions","request":"Please recheck the remaining seats and reserve status before confirming a booking.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-armchair-2\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M5 10v-4a3 3 0 0 1 3 -3h8a3 3 0 0 1 3 3v4\" />\n  <path d=\"M16 15v-2a3 3 0 1 1 3 3v3h-14v-3a3 3 0 1 1 3 -3v2\" />\n  <path d=\"M8 12h8\" />\n  <path d=\"M7 19v2\" />\n  <path d=\"M17 19v2\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-calendar-time\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M11.795 21h-6.795a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v4\" />\n  <path d=\"M14 18a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" />\n  <path d=\"M15 3v4\" />\n  <path d=\"M7 3v4\" />\n  <path d=\"M3 11h16\" />\n  <path d=\"M18 16.496v1.504l1 1\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-users-group\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M10 13a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />\n  <path d=\"M8 21v-1a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v1\" />\n  <path d=\"M15 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />\n  <path d=\"M17 10h2a2 2 0 0 1 2 2v1\" />\n  <path d=\"M5 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />\n  <path d=\"M3 13v-1a2 2 0 0 1 2 -2h2\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/course-reserve-desk/index.html","guid":"767300ae-c92d-46b4-a324-f649466a9048","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T10",color:"#764061",advice:(row,level,tables)=>{
  const [id,,open,reserve,deadline,status,task]=row;
  const key=s=>s.trim().normalize('NFC').replace(/ +/g,' ').toUpperCase();
  const session=tables[0].find(s=>key(s[0])===key(id));
  const queue=tables[1].filter(e=>key(e[0])===key(id));
  const candidate=queue.find(e=>e[1]===reserve);
  const stamp=s=>s.replace('T',' ')+' UTC';
  const review=tables[2][0][0], ageLimit=Number(tables[2][0][1]);
  const [, ,start,cap,booked,,checked]=session;
  const tagged=/^[A-Z]{1,6}[-_]?\d{1,6}$/i.test(id);
  const tag=tagged?'session '+id:'the session starting at '+stamp(start);
  const seats=open+' open '+(open==='1'?'seat':'seats');
  const out=(title,why,action,question)=>({title,why,action,question});
  switch(status){
    case 'Over capacity':
      return out('Reconcile excess bookings',
        'The session lists '+Number(booked)+' booking'+(Number(booked)===1?'':'s')+' against a capacity of '+Number(cap)+'.',
        'Pause new offers and reconcile the live register with the approved capacity.',
        'Could you verify the capacity and current bookings for '+tag+'?');
    case 'Offer conflict':
      return out('Resolve overlapping offers',
        reserve+' offers exceed the one-offer limit for this session.',
        'Reconcile the offer log with the coordinator before sending any further invitation.',
        'Could you check which outstanding offer should remain active for '+tag+'?');
    case 'Check booking':{
      const n=queue.filter(q=>q[5].toLowerCase()==='booked').length;
      return out('Audit recorded bookings',
        n>Number(booked)?'The queue shows '+n+' confirmed reserve'+(n===1?'':'s')+' against '+Number(booked)+' total booking'+(Number(booked)===1?'':'s')+'.':'A booked reserve lacks approval or has a booking time at or after '+stamp(start)+'.',
        'Verify the booking time, approval and seat count against the live register.',
        'Could you check the reserve booking entries for '+tag+' against the live attendance list?');
    }
    case 'Started':
      return out('Close the invitation window',
        'The recorded start at '+stamp(start)+' has been reached.',
        level==='warn'?'Resolve outstanding interest directly with the coordinator before finalizing attendance.':'Archive the final register and avoid issuing more invitations.',
        'Could you confirm the final attendance for '+tag+'?');
    case 'Refresh count':{
      const age=checked?(Date.parse(review.replace(' ','T')+'Z')-Date.parse(checked.replace(' ','T')+'Z'))/60000:null;
      const why=age===null?'No live attendance check is recorded for the '+stamp(start)+' session.':
        age>ageLimit?'The seat count is '+age+' minute'+(age===1?'':'s')+' old against a '+ageLimit+'-minute limit.':
        'A completed booking was logged at or after the last seat check at '+stamp(checked)+'.';
      return out('Refresh the live count',why,
        'Reopen the booking tool and record the current count with a new UTC timestamp.',
        'Could you confirm the live booked total and check time for '+tag+'?');
    }
    case 'Seat filled':
      return out('Resolve the occupied seat',
        'The session is at capacity with '+Number(cap)+' booked and an unresolved reserve offer.',
        'Check the booking history and clarify the outstanding offer before making any commitment.',
        'Could you verify whether the outstanding offer for '+tag+' is already reflected in the booked total?');
    case 'Full':
      return out('Keep the queue on hold',
        'The last check shows '+Number(booked)+' booked out of '+Number(cap)+'.',
        'Leave the queue intact until a fresh count confirms a cancellation.',
        'Could you flag any confirmed cancellation for '+tag+' before another offer goes out?');
    case 'Review approval':
      return out('Confirm reserve eligibility',
        'An open offer has no current approval for the session starting at '+stamp(start)+'.',
        'Verify approval privately and withdraw the offer if eligibility cannot be established.',
        'Could you verify the approval status of the outstanding offer for '+tag+'?');
    case 'Rank conflict':
      return out('Review the skipped rank',
        'The active offer at rank '+Number(candidate[2])+' bypasses an earlier approved reserve.',
        'Check the earlier rank and document the reason for the sequence before booking.',
        'Could you verify the approved invitation order for '+tag+'?');
    case 'Recheck seat':
      return out('Recheck after the reply',
        'The count at '+stamp(checked)+' does not establish availability after the response at '+stamp(candidate[6])+'.',
        'Refresh the booked total in a later minute before considering confirmation.',
        'Could you check live availability for '+tag+' after the reply at '+stamp(candidate[6])+'?');
    case 'Ready to verify':
      return out('Verify before booking',
        'A timely expression of interest is recorded with '+seats+' on the last check.',
        'Recheck eligibility, timetable and live availability before confirming in the booking tool.',
        'Could you verify current availability and approval for '+tag+' before confirming a seat?');
    case 'Waiting':
      return out('Wait for a response',
        'An unanswered offer has a deadline of '+stamp(deadline)+'.',
        'Log the response or wait for expiry, then refresh capacity before proceeding.',
        'Could you let us know by '+stamp(deadline)+' if you are interested in '+tag+'?');
    case 'Offer next':
      return out('Contact one eligible reserve',
        'Rank '+Number(candidate[2])+' is next in the eligible queue with '+seats+' at the last check.',
        'Recheck live capacity, contact only this reserve and record the actual send time.',
        'Would you be interested in '+tag+(tagged?' starting at '+stamp(start):'')+', subject to final availability?');
    case 'No reserve':
      return out('Review the reserve list',
        'The last check shows '+seats+' with no eligible unsent invitation remaining.',
        task.startsWith('Late')?'Refer the late response to the coordinator without promising a seat.':'Ask the coordinator for additional approved candidates.',
        'Could you review the remaining options for filling '+tag+'?');
    case 'Time conflict':
      return out('Resolve simultaneous sessions',
        'The same reserve appears in multiple sessions starting at '+stamp(start)+'.',
        'Compare the overlapping session records privately and resolve the conflict before any further offer.',
        'Could you verify the scheduling conflict affecting '+tag+(tagged?' at '+stamp(start):'')+'?');
    default:
      return out('Review the session','The session starts at '+stamp(start)+'.',
        'Reconcile the queue, live count and session time before proceeding.',
        'Could you check the latest register for '+tag+'?');
  }
}});
