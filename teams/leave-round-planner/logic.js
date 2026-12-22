"use strict";
window.reviewApp=Object.assign(({
  id:'T08',
  name:'Leave Round Planner',
  slug:'leave-round-planner',
  summary:'Simulate ranked leave requests against weekly limits for each role.',
  description:'Prepare a manager review of ranked leave weeks. Apply role-specific limits and existing absences, model one week per worker and explain any fallback to a lower choice. Conflicting equal priorities stay open for a documented manager decision. Export a tentative plan and rerun it after adjusting the priorities.',
  workflow:'Set limits by role and Monday. Enter one worker alias per row, a numeric priority and up to three ranked Mondays. Run the simulation. Resolve conflicts using an approved local priority rule and run again. Review every proposal before sharing.',
  limit:'A planning simulation only. It cannot grant leave, write to a calendar or interpret workplace agreements. A person occupies one role in this round. There is no cross-role coverage calculation.',
  keywords:['ranked leave','vacation bidding','weekly capacity'],
  tables:[
    {name:'Week limits',headers:['Role','Week starting','Maximum off','Already off'],
      hint:'One row per role and Monday, using YYYY-MM-DD. Maximum off includes existing absences. Exclude people already granted a week from the request list.',
      rows:[
        ['Packing','2027-07-05','3','1'],
        ['Packing','2027-07-12','2','1'],
        ['Packing','2027-07-19','1','1'],
        ['Dispatch','2027-07-05','2','1'],
        ['Dispatch','2027-07-12','1','0'],
        ['Dispatch','2027-07-19','2','0']
      ]},
    {name:'Requests',headers:['Worker ID','Role','Priority','First choice','Second choice','Third choice'],
      hint:'Lower priority numbers go first. Use positive whole numbers. At least one choice is required. Each selected Monday must have a limit for this role. Leave unused choices blank.',
      rows:[
        ['W-31','Packing','10','2027-07-05','2027-07-12',''],
        ['W-32','Packing','20','2027-07-05','2027-07-12',''],
        ['W-33','Packing','30','2027-07-05','2027-07-12','2027-07-19'],
        ['W-34','Packing','40','2027-07-12','2027-07-19',''],
        ['W-41','Dispatch','10','2027-07-05','2027-07-12',''],
        ['W-42','Dispatch','10','2027-07-05','2027-07-19',''],
        ['W-43','Dispatch','20','2027-07-12','2027-07-19','']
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

    const limits = check(tables[0],'Week limits',4);
    const requests = check(tables[1],'Requests',6);
    const roles=new Map(), people=new Set();
    function monday(day,description){
      const epoch = time(day,description,true);
      if(new Date(epoch*60000).getUTCDay()!==1)throw Error('Use a Monday for '+description+'.');
      return day;
    }
    let initial=0;
    for(const [role,date,max,used] of limits){
      const name=key(role,'role'), week=monday(date,role+' week');
      if(!roles.has(name)) roles.set(name,{role,weeks:new Map(),requests:[]});
      const group=roles.get(name);
      if(group.weeks.has(week))throw Error('Duplicate limit for '+role+' on '+date+'.');
      const cap=number(max,role+' maximum off',0,100000);
      const already=number(used,role+' already off',0,100000);
      if(already>cap)throw Error('Existing absences exceed the limit for '+role+' on '+date+'. Review limits before simulating.');
      const open=cap-already;
      group.weeks.set(week,{open,used:0});initial+=open;
    }
    for(const [alias,role,pref,...choices] of requests){
      const worker=key(alias,'worker ID'), name=key(role,'requested role'), group=roles.get(name);
      if(people.has(worker))throw Error('Duplicate request for '+alias+'. Use one role and one row per person.');
      people.add(worker);
      if(!group)throw Error('No week limits for the role on '+alias+'.');
      const priority=number(pref,alias+' priority',1,999999999);
      if(!choices[0] || (!choices[1] && choices[2]))throw Error('Enter choices in order without gaps for '+alias+'.');
      const list=choices.filter(Boolean);
      if(new Set(list).size!==list.length)throw Error('Repeated week in the choices for '+alias+'.');
      for(const date of list){
        monday(date,'choice for '+alias);
        if(!group.weeks.has(date))throw Error('Add the '+date+' limit for '+group.role+' before reviewing '+alias+'.');
      }
      group.requests.push({alias,priority,list});
    }
    // A group of equal priority makes a simultaneous proposal to its best open week.
    // Later priority groups in the same role wait if an earlier group needs a tie-break.
    let first=0,proposed=0,ties=0,waiting=0,full=0;
    const result=[];
    for(const group of roles.values()){
      const queue=group.requests.sort((a,b)=>a.priority-b.priority);
      let blocked=null;
      function emit(r,level,status,explain,order,date='',choice=''){
        result.push({level,order,priority:r.priority,row:[r.alias,group.role,String(r.priority),date||'Pending',choice||'None',status,explain]});
      }
      for(let pos=0;pos<queue.length;){
        const rank=queue[pos].priority, demands=new Map();
        do {
          const r=queue[pos++];
          if(blocked!==null){
            waiting++;
            emit(r,'info','On hold','Resolve priority '+blocked+' for '+group.role,1);
            continue;
          }
          const chosen=r.list.find(w=>{const v=group.weeks.get(w);return v.used<v.open;});
          if(!chosen){
            full++;
            emit(r,'warn','Choose again','Full weeks · '+r.list.join(', '),2);
            continue;
          }
          if(!demands.has(chosen))demands.set(chosen,[]);
          demands.get(chosen).push(r);
        }while(pos<queue.length&&queue[pos].priority===rank);
        for(const [date,assigned] of demands){
          const pool=group.weeks.get(date), available=pool.open-pool.used;
          if(assigned.length>available){
            blocked=rank;ties+=assigned.length;
            for(const r of assigned)emit(r,'bad','Priority tie',date+' · '+assigned.length+' request'+(assigned.length===1?'':'s')+' for '+available+' slot'+(available===1?'':'s'),0);
          }else{
            pool.used+=assigned.length;
            for(const r of assigned){
              const index=r.list.indexOf(date);
              proposed++;
              if(index===0)first++;
              const explanation=index===0?'Fits the role limit':'Full · '+r.list.slice(0,index).join(', ');
              emit(r,index?'info':'ok','Proposed',explanation,index?3:4,date,'#'+(index+1));
            }
          }
        }
      }
    }
    result.sort((a,b)=>a.order-b.order||a.priority-b.priority||a.row[0].localeCompare(b.row[0]));
    return {
      metrics:[
        {label:'Weeks proposed',value:String(proposed),hint:first+' first choice'+(first===1?'':'s')+' across '+requests.length+' request'+(requests.length===1?'':'s')},
        {label:'Equal priorities',value:String(ties),hint:waiting+' later '+(waiting===1?'request':'requests')+' held in affected roles'},
        {label:'New choices',value:String(full),hint:'All submitted weeks are full'}
      ],
      headers:['Worker','Role','Priority','Proposed week','Rank','Status','Reason / action'],
      rows:result.map(x=>x.row),levels:result.map(x=>x.level),
      note:'Initial capacity after existing absences is '+initial+' role-week slots. Equal priorities try their best available week together. An oversubscribed tie pauses lower priorities for that role. Apply your approved tie-break and rerun. No leave has been granted.'
    };
  }
}),
{"label":"Proposed weeks","request":"Please check this proposed leave allocation and any unplaced preferences privately before approval.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-calendar-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M11.5 21h-5.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v6\" />\n  <path d=\"M16 3v4\" />\n  <path d=\"M8 3v4\" />\n  <path d=\"M4 11h16\" />\n  <path d=\"M15 19l2 2l4 -4\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-users-group\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M10 13a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />\n  <path d=\"M8 21v-1a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v1\" />\n  <path d=\"M15 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />\n  <path d=\"M17 10h2a2 2 0 0 1 2 2v1\" />\n  <path d=\"M5 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />\n  <path d=\"M3 13v-1a2 2 0 0 1 2 -2h2\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-calendar-repeat\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M12.5 21h-6.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v3\" />\n  <path d=\"M16 3v4\" />\n  <path d=\"M8 3v4\" />\n  <path d=\"M4 11h12\" />\n  <path d=\"M20 14l2 2h-3\" />\n  <path d=\"M20 18l2 -2\" />\n  <path d=\"M19 16a3 3 0 1 0 2 5.236\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/leave-round-planner/index.html","guid":"87fd4735-f1b8-4874-8f79-3c4f6670edb2","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T08",color:"#295d94",advice:(row,level,tables)=>{
  const [id,role,priority,date,rank,status,reason]=row;
  const key=s=>s.trim().normalize('NFC').replace(/ +/g,' ').toUpperCase();
  const request=tables[1].find(r=>key(r[0])===key(id));
  const picks=request.slice(3).filter(Boolean);
  const out=(title,why,action,question)=>({title,why,action,question});
  if(status==='Priority tie'){
    const [week,conflict]=reason.split(' · ');
    const [needed,seats]=conflict.match(/\d+/g);
    return out('Resolve the equal priority',
      needed+(needed==='1'?' request':' requests')+' at priority '+priority+(needed==='1'?' competes for ':' compete for ')+seats+' remaining '+(seats==='1'?'place':'places')+' on '+week+'.',
      'Document the approved tie-break, revise the priority values and rerun before proposing this week.',
      'Could you confirm the approved tie-break rule for the week starting '+week+'?');
  }
  if(status==='On hold'){
    const prior=reason.match(/^Resolve priority (\d+)/)[1];
    return out('Wait for the earlier decision',
      'The tie at priority '+prior+' pauses this role before priority '+priority+' is considered.',
      'Resolve the earlier tie and rerun before treating this request as granted or declined.',
      'Could you confirm when the earlier conflict affecting the request for '+picks[0]+' will be resolved?');
  }
  if(status==='Choose again'){
    const n=picks.length;
    return out('Request another week',
      n===1?'The requested week starting '+picks[0]+' has no open place for this role.':'All '+n+' submitted weeks are full for this role at priority '+priority+'.',
      'Check the remaining role limits and request a different Monday in a private message.',
      'Since the week of '+picks[0]+' is full, could you suggest a week outside your earlier choices?');
  }
  const cap=tables[0].find(r=>key(r[0])===key(role)&&r[1]===date);
  const first=rank==='#1';
  return out(first?'Review the first choice':'Review the fallback week',
    first?'The week of '+date+' fits the limit of '+Number(cap[2])+' with '+Number(cap[3])+' already off before this round.':'Choice '+rank.slice(1)+' fits on '+date+' after the earlier '+(rank==='#2'?'preference filled':'preferences filled')+'.',
    'Recheck live absences for the proposed week before the manager signs off.',
    first?'Could you confirm whether the proposed week starting '+date+' still works for you?':'Would the alternative week starting '+date+' still work for you if approved?');
}});
