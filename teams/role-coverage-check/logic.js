"use strict";
window.reviewApp=Object.assign(({
  id:'T09',
  name:'Role Coverage Check',
  slug:'role-coverage-check',
  summary:'Find time windows where one person cannot cover two required roles.',
  description:'Review a shift plan against role demand and recorded qualification dates at one site. Split overnight shifts at every change in coverage. Match distinct workers to simultaneous roles and separate confirmed shortfalls from gaps that depend on incomplete records. Export intervals for a supervisor to verify.',
  workflow:'Enter one site in UTC. Add on-duty intervals, required role counts and skill validity periods. Inspect the first conflict, review possible assignments, correct missing records and recalculate before sharing the review with the planner.',
  limit:'Manual planning aid. It cannot certify eligibility or authorize work. The calculation permits role changes at interval boundaries and uses only the supplied on-duty times. Exclude breaks, travel and other commitments.',
  keywords:['minimum staffing','skill expiry','shift conflict'],
  tables:[
    {name:'On duty',headers:['Worker ID','Start UTC','End UTC'],
      hint:'One site per review. Use YYYY-MM-DD HH:mm UTC. Enter full dates for overnight shifts. End times are exclusive. Split at breaks. Non-overlapping periods are allowed.',
      rows:[
        ['W-11','2026-09-10 22:00','2026-09-11 03:00'],
        ['W-14','2026-09-10 22:00','2026-09-10 23:00'],
        ['W-17','2026-09-11 00:00','2026-09-11 01:00'],
        ['W-19','2026-09-11 01:00','2026-09-11 03:00']
      ]},
    {name:'Role demand',headers:['Role','Start UTC','End UTC','Needed'],
      hint:'Set the full simultaneous requirement for each role. Do not overlap two demand rows for the same role. A worker can fill just one role at a time.',
      rows:[
        ['Packing','2026-09-10 22:00','2026-09-11 03:00','1'],
        ['Scanning','2026-09-10 22:00','2026-09-11 02:00','1']
      ]},
    {name:'Qualifications',headers:['Worker ID','Role','Valid from UTC','Valid until UTC'],
      hint:'Use the first minute outside validity as the end. Blank dates or no record at all for a worker mean unverified. For listed workers, roles without a row are unavailable. Use scheduled workers only.',
      rows:[
        ['W-11','Packing','2026-01-01 00:00','2026-09-11 02:30'],
        ['W-11','Scanning','2026-01-01 00:00','2027-01-01 00:00'],
        ['W-14','Packing','2026-05-01 00:00','2027-01-01 00:00'],
        ['W-17','Scanning','2026-01-01 00:00',''],
        ['W-19','Scanning','2026-01-01 00:00','2027-01-01 00:00']
      ]}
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
    const shifts=check(tables[0],'On duty',3,true,3000);
    const needs=check(tables[1],'Role demand',4,false,2000);
    const skills=check(tables[2],'Qualifications',4,true,5000);
    const ends=new Set(), workerNames=new Map(), roleNames=new Map();
    const demand=new Map(), assigned=new Map(), ledger=new Map(), qualificationIDs=new Set();
    function period(start,end,label){
      const a=time(start,'start of '+label), b=time(end,'end of '+label);
      if(a>=b)throw Error('End must be after start for '+label+'. Check the date on overnight periods.');
      ends.add(a);ends.add(b);return {a,b};
    }
    function addTo(map,id,item){
      if(!map.has(id))map.set(id,[]);
      map.get(id).push(item);
    }
    function validate(map,names,label){
      for(const [id,spans] of map){
        spans.sort((a,b)=>a.a-b.a);
        for(let i=1;i<spans.length;i++) if(spans[i].a<spans[i-1].b)throw Error('Overlapping '+label+' periods for '+names.get(id)+'. Merge or split the rows.');
      }
    }
    for(const [name,start,end] of shifts){
      const id=key(name,'worker ID');
      if(!workerNames.has(id))workerNames.set(id,name);
      addTo(assigned,id,period(start,end,name));
    }
    for(const [role,start,end,count] of needs){
      const id=key(role,'required role'), n=number(count,'Required count for '+role,1,1000);
      if(!roleNames.has(id))roleNames.set(id,role);
      addTo(demand,id,{...period(start,end,role),n});
    }
    validate(assigned,workerNames,'on-duty');validate(demand,roleNames,'role demand');
    if(roleNames.size>100)throw Error('Review at most 100 distinct roles for one site at a time.');
    for(const [worker,role,from,until] of skills){
      const id=key(worker,'skill holder'), r=key(role,'skill role');
      if(!workerNames.has(id))throw Error('No matching on-duty row for '+worker+'.');
      const a=from?time(from,'start of validity for '+worker):-Infinity;
      const b=until?time(until,'end of validity for '+worker):Infinity;
      if(a>=b)throw Error('Check the validity interval for '+worker+' and '+role+'.');
      if(from)ends.add(a);if(until)ends.add(b);
      const ref=[id,r,a,b].join('|');
      if(qualificationIDs.has(ref))throw Error('Duplicate qualification for '+worker+' and '+role+'.');
      qualificationIDs.add(ref);
      if(!ledger.has(id))ledger.set(id,new Map());
      addTo(ledger.get(id),r,{a,b,known:!!from&&!!until});
    }
    const idx=Array.from(ends).sort((a,b)=>a-b);
    const inSpan=(span,t)=>span.a<=t&&t<span.b;
    // Each edge represents one eligible worker for a role in this interval.
    // Reassigning an earlier worker can free a uniquely qualified person for a second role.
    function match(roles, edges){
      const taken=new Map();
      function seek(r,visited){
        if(visited.has(r))return false;
        visited.add(r);
        for(const who of edges.get(r)){
          const existing=taken.get(who);
          if(!existing||seek(existing,visited)){
            taken.set(who,r);
            return true;
          }
        }
        return false;
      }
      for(const [r,slots] of roles)for(let k=0;k<slots;k++)if(!seek(r,new Set()))break;
      return taken;
    }
    function compact(parts,n){
      return parts.slice(0,n).join(', ')+(parts.length>n?' +'+(parts.length-n):'');
    }
    const spans=[];
    let first=null,shortMins=0,unknownMins=0,peakShort=0,work=0,staffMinutes=0;
    for(let i=0;i<idx.length-1;i++){
      const start=idx[i],end=idx[i+1],roles=new Map();
      let total=0;
      for(const [r,arr] of demand){
        const span=arr.find(s=>inSpan(s,start));
        if(span){roles.set(r,span.n);total+=span.n;}
      }
      if(!roles.size)continue;
      const present=[...assigned].filter(([,arr])=>arr.some(x=>inSpan(x,start))).map(([k])=>k).sort();
      work+=present.length*roles.size;
      if(work>4500000||present.length>500)throw Error('This review is too large. Split by day or reduce the on-duty list to 500 people at a time.');
      const confirmed=new Map(),possible=new Map(),pending=new Set();
      for(const r of roles.keys()){
        const sure=[],maybe=[];
        for(const who of present){
          const record=ledger.get(who), pool=record?.get(r)||[];
          if(pool.some(x=>x.known&&inSpan(x,start)))sure.push(who);
          else if(!record||pool.some(x=>!x.known&&inSpan(x,start))){maybe.push(who);pending.add(who);}
        }
        confirmed.set(r,sure);possible.set(r,sure.concat(maybe));
      }
      const known=match(roles,confirmed), best=pending.size?match(roles,possible):known;
      const short=total-best.size, unverified=best.size-known.size;
      if(short||unverified){if(first===null)first=start;}
      if(short)shortMins+=end-start;
      if(unverified)unknownMins+=end-start;
      staffMinutes+=short*(end-start);
      peakShort=Math.max(peakShort,short);
      const status=short?'Short':unverified?'Check records':'Covered';
      const level=short?'bad':unverified?'warn':'ok';
      const roleLabels=[...roles].map(([r,n])=>roleNames.get(r)+' × '+n);
      const identities=[...known].map(([w,r])=>workerNames.get(w)+' / '+roleNames.get(r));
      const union=new Set([...possible.values()].flat());
      const unresolved=[...roles].filter(([r,n])=>possible.get(r).length<n).map(([r])=>roleNames.get(r));
      const conflicts=unresolved.length?'Need '+compact(unresolved,3):'Shared workers across roles';
      const deficiency=present.length<total?'Only '+present.length+' on duty':union.size<total&&unresolved.length===0?'Only '+union.size+' distinct candidate'+(union.size===1?'':'s'):conflicts;
      const reviewList=compact([...pending].map(w=>workerNames.get(w)),4);
      const why=[short?deficiency:'',unverified?'Verify '+reviewList:'',(!short&&!unverified)?compact(identities,4):''].filter(Boolean).join(' · ');
      const detail=[compact(roleLabels,4),known.size+' / '+total,String(short),String(unverified),status+' · '+why];
      // Only merge truly equivalent adjacent intervals, including assignment and eligibility changes.
      const signature=JSON.stringify([[...roles],[...confirmed],[...possible],present]);
      const prev=spans.at(-1);
      if(prev&&prev.end===start&&prev.signature===signature)prev.end=end;
      else spans.push({start,end,level,detail,signature});
      if(spans.length>4000)throw Error('More than 4,000 intervals. Review a shorter date range.');
    }
    return {
      metrics:[
        {label:'First concern UTC',value:first===null?'None':stamp(first).slice(5),hint:first===null?'No uncovered demand':stamp(first).slice(0,10)+' · month-day / time'},
        {label:'Short minutes',value:String(shortMins),hint:staffMinutes+' unfilled worker-minutes'},
        {label:'Unverified minutes',value:String(unknownMins),hint:'Coverage depends on missing evidence'}
      ],
      headers:['From UTC','Until UTC','Demand','Matched','Short','Unverified','Review / possible staffing'],
      rows:spans.map(s=>[stamp(s.start),stamp(s.end),...s.detail]),
      levels:spans.map(s=>s.level),
      note:'Peak shortage is '+peakShort+' even if unknown records prove valid. Time with missing evidence can overlap shortage time. Counts assume one role per person at each instant. The supervisor must check actual eligibility and placement.'
    };
  }
}),
{"label":"Staffing intervals","request":"Please verify the recorded qualifications and check this staffing interval before assigning any work.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-clock-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M20.942 13.021a9 9 0 1 0 -9.407 7.967\" />\n  <path d=\"M12 7v5l3 3\" />\n  <path d=\"M15 19l2 2l4 -4\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-alert-triangle\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12 9v4\" />\n  <path d=\"M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0\" />\n  <path d=\"M12 16h.01\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-certificate\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12 15a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" />\n  <path d=\"M13 17.5v4.5l2 -1.5l2 1.5v-4.5\" />\n  <path d=\"M10 19h-5a2 2 0 0 1 -2 -2v-10c0 -1.1 .9 -2 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -1 1.73\" />\n  <path d=\"M6 9l12 0\" />\n  <path d=\"M6 12l3 0\" />\n  <path d=\"M6 15l2 0\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/role-coverage-check/index.html","guid":"91fdba91-aa43-4139-ba36-c6251e89c686","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T09",color:"#00635c",advice:(row,level,tables)=>{
  const [start,end,,matched,shortRaw,uncertainRaw,reason]=row;
  const [known,total]=matched.split(' / ').map(Number);
  const short=Number(shortRaw),unverified=Number(uncertainRaw);
  const clock=s=>Date.parse(s.replace(' ','T')+'Z')/60000;
  const minutes=clock(end)-clock(start);
  const window=start+' to '+(start.slice(0,10)===end.slice(0,10)?end.slice(11):end)+' UTC';
  const need=short+' additional '+(short===1?'person':'people');
  const onDuty=tables[0].filter(([,a,b])=>clock(a)<=clock(start)&&clock(start)<clock(b)).length;
  const span=minutes+' minute'+(minutes===1?'':'s');
  const roles=total===1?'position':'positions';
  const out=(title,why,action,question)=>({title,why,action,question});
  if(short){
    const why=unverified?
      'Even if '+unverified+' unverified '+(unverified===1?'match is':'matches are')+' confirmed, '+short+' of '+total+' '+roles+' '+(short===1?'remains':'remain')+' open for '+span+'.':
      known+' of '+total+' required '+roles+' can be matched for '+span+'.';
    if(onDuty<total){
      return out('Arrange additional coverage',why,
        'Find '+need+' with the required skills and recheck all qualifications for the full interval.',
        'Could you identify '+need+' to cover the required roles from '+window+'?');
    }
    if(reason.includes(' · Need ')){
      return out('Check role validity',why,
        'Inspect the listed role requirements and validity end times before assigning a qualified substitute.',
        'Could you verify which qualified substitutes are available from '+window+'?');
    }
    return out('Separate simultaneous assignments',why,
      'Reassign overlapping roles to different qualified workers or arrange additional cover.',
      'Could you verify distinct coverage for all '+total+' simultaneous positions from '+window+'?');
  }
  if(unverified){
    return out('Verify the missing qualifications',
      unverified+' of '+total+' required '+roles+' '+(unverified===1?'depends':'depend')+' on incomplete records for '+span+'.',
      'Obtain the missing validity dates from the training register and rerun before assigning anyone.',
      'Could you verify qualification dates for the unresolved coverage from '+window+'?');
  }
  return out('Verify the staffing plan',
    'The records support '+known+' distinct '+(known===1?'assignment':'assignments')+' for '+span+'.',
    'Confirm that the proposed workers are available between shifts and can change roles at the recorded boundaries.',
    'Could you confirm the proposed coverage from '+window+' accounts for breaks and transfer time?');
}});
