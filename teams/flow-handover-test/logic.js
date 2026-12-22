"use strict";
window.reviewApp=Object.assign(({
  id:'T07',
  name:'Flow Handover Test',
  slug:'flow-handover-test',
  summary:'Check replacement ownership and a witnessed test before an account closes.',
  description:'Operations teams can review channel workflow handovers against planned account exits. Match the replacement owner to a recorded test and require an independent receipt in the expected channel. Separate old tests, missing receipts and late confirmations. Keep a portable review for follow-up without storing webhook addresses.',
  workflow:'List each workflow and channel using aliases. Add planned account exits. Record when the replacement took over, then log a Sent event and a separate Seen or Failed event with the same test ID. Check the newest attempt and export the outstanding items.',
  limit:'Manual evidence review only. The app cannot change owners, test connections, send alerts or verify identities. Use short aliases. Never enter access keys, endpoints, personal data or message contents.',
  keywords:['workflow handover','channel receipt','owner transition'],
  tables:[
    {name:'Workflows',headers:['Flow ID','Channel ID','Current owner','Replacement','Transfer UTC'],
      hint:'Current owner means the outgoing owner. Transfer is when the replacement confirmed ownership and the new connection. Use UTC YYYY-MM-DD HH:mm. Use safe aliases only.',
      rows:[
        ['F-201','Ops-East','U-10','U-21','2026-09-10 09:00'],
        ['F-203','Support','U-10','U-24','2026-09-10 10:00'],
        ['F-210','Dispatch','U-11','U-28','2026-09-10 08:15'],
        ['F-215','Returns','U-12','',''],
        ['F-219','Packing','U-11','U-37','2026-09-09 16:00'],
        ['F-222','Ops-West','U-10','U-23','2026-09-10 09:30']
      ]},
    {name:'Account exits',headers:['Owner ID','Exit UTC'],
      hint:'Add each outgoing account and its deactivation time. Include replacements or witnesses scheduled to leave. Missing exit dates are surfaced for follow-up.',
      rows:[['U-10','2026-09-10 17:00'],['U-11','2026-09-11 12:00'],['U-12','2026-09-14 08:00']]},
    {name:'Test log',headers:['Test ID','Flow ID','Event','Actor ID','Event UTC','Channel ID'],
      hint:'One Sent row per unique test, then one Seen or Failed row with the same ID. Sent uses the replacement owner. Seen uses a separate witness and the actual channel. Give each retest a new ID.',
      rows:[
        ['X-53','F-201','Sent','U-21','2026-09-10 09:10','Ops-East'],
        ['X-53','F-201','Seen','U-41','2026-09-10 09:15','Ops-East'],
        ['X-55','F-203','Sent','U-24','2026-09-10 10:10','Support'],
        ['X-55','F-203','Failed','U-43','2026-09-10 10:13','Support'],
        ['X-56','F-210','Sent','U-28','2026-09-10 08:24','Dispatch'],
        ['X-57','F-219','Sent','U-37','2026-09-09 16:30','Packing'],
        ['X-57','F-219','Seen','U-46','2026-09-09 16:34','Dispatch'],
        ['X-49','F-222','Sent','U-23','2026-09-10 08:00','Ops-West'],
        ['X-49','F-222','Seen','U-41','2026-09-10 08:02','Ops-West']
      ]},
    {name:'Snapshot',headers:['Review UTC','Warning hours'],
      hint:'Use one review time and a warning horizon of 1 to 720 hours. Future test records and unconfirmed transfers cannot close a review.',
      rows:[['2026-09-10 12:00','24']]}
  ],
  run(tables) {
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
    const flows = check(tables[0],'Workflows',5);
    const exits = check(tables[1],'Account exits',2,true);
    const events = check(tables[2],'Test log',6,true,20000);
    const [review] = check(tables[3],'Snapshot',2,false,1);
    const now = time(review[0],'review time');
    const horizon = now + number(review[1],'Warning hours',1,720)*60;
    const accounts=new Map(), register=new Map(), tests=new Map();
    function alias(v, label) {
      v=v.normalize('NFC');
      if(/^(?:pending|unconfirmed|saknas)$/iu.test(v))throw Error('Use an actual alias for '+label+'.');
      if(!/^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,39}$/u.test(v)) throw Error('Use an alias up to 40 characters for '+label+'. No addresses or links.');
      return key(v,label);
    }
    for (const [owner,exitDate] of exits) {
      const o=alias(owner,'account');
      if(accounts.has(o))throw Error('Two exit records for the same account. Keep one for '+owner+'.');
      accounts.set(o,exitDate ? time(exitDate,'exit for '+owner) : null);
    }
    for (const [flow,channel,owner,next,transfer] of flows) {
      const id=alias(flow,'flow ID'), prior=alias(owner,'current owner');
      if(register.has(id))throw Error('Duplicate workflow '+flow+'. Enter each flow once.');
      if(transfer && !next)throw Error('A transfer time needs a replacement owner for '+flow+'.');
      const handover=transfer ? time(transfer,'transfer for '+flow) : null;
      if(handover!==null && handover>now)throw Error('Transfer for '+flow+' is after the review. Record only completed transfers.');
      register.set(id,{flow,channel,target:alias(channel,'channel'),owner,prior,next,backup:next?alias(next,'replacement'):null,handover,due:accounts.get(prior)??null,attempts:[]});
    }
    for (const [test,flow,event,actor,at,destination] of events) {
      const t=alias(test,'test ID'), f=register.get(alias(flow,'test flow')), role=event.toLowerCase();
      if(!f)throw Error('Unknown workflow '+flow+' in the test log.');
      if(!['sent','seen','failed'].includes(role))throw Error('Use Sent, Seen or Failed for '+test+'.');
      let pair=tests.get(t);
      if(!pair) {pair={f,test};tests.set(t,pair);f.attempts.push(pair);}
      if(pair.f!==f)throw Error('Test '+test+' links different workflows. Use a unique ID per test.');
      const field=role==='sent'?'send':'receipt';
      if(pair[field])throw Error('Duplicate or conflicting events for '+test+'. Assign a new test ID to each retry.');
      const moment=time(at,'event '+test);
      if(moment>now)throw Error('Test '+test+' has an event after the review time.');
      pair[field]={role,actor,by:alias(actor,'test actor'),moment,target:alias(destination,'event channel')};
    }
    for(const test of tests.values()) {
      if(test.send && test.receipt && test.send.moment>test.receipt.moment)throw Error('Receipt before test start for '+test.test+'.');
    }
    let complete=0,urgent=0,missing=0;
    const result=[];
    for(const f of register.values()){
      const due=f.due, immediate=due===null || due<=horizon;
      const deadline=due===null?'Unknown':stamp(due);
      const eventTime=a=>a.send?.moment??a.receipt.moment;
      f.attempts.sort((a,b)=>eventTime(b)-eventTime(a));
      const last=f.attempts[0], log=last?.send, seen=last?.receipt;
      const other=f.attempts[1];
      let level=immediate?'bad':'warn', status='', task='';
      const backupExit=accounts.get(f.backup);
      if(!f.backup||f.prior===f.backup) {status='Owner needed';task='Assign a different replacement';}
      else if(accounts.has(f.backup) && (backupExit===null || backupExit<=Math.max(now,due??horizon))) {status='Owner at risk';task='Check replacement availability';}
      else if(f.handover===null) {status='Transfer open';task='Confirm ownership and connection';}
      else if(!last){status='Test needed';task='Run a safe channel test';}
      else if(other && eventTime(last)===eventTime(other)) {status='Time conflict';task='Clarify the latest test or retest';}
      else if(!log){status='Unpaired event';task='Verify the matching Sent ID';}
      else if(log.moment<=f.handover){status='Old test';task='Log a test after transfer';}
      else if(log.by!==f.backup){status='Wrong sender';task='Retest from replacement account';}
      else if(log.target!==f.target){status='Wrong target';task='Retest in '+f.channel;}
      else if(!seen){status='No receipt';task='Ask a separate channel witness';}
      else if(seen.role==='failed'){level='bad';status='Test failed';task='Check connection and retest';}
      else if(f.attempts.some(a=>a!==last && a.receipt?.role==='failed' && a.receipt.moment>=log.moment)) {
        // An older overlapping attempt failed after this attempt started.
        level='bad';status='Overlapping failure';task='Retest after the last failure';
      }
      else if(seen.target!==f.target){level='bad';status='Wrong channel';task='Check routing to '+f.channel;}
      else if(seen.by===f.prior||seen.by===f.backup){status='Witness needed';task='Get independent confirmation';}
      else if(accounts.has(seen.by) && (accounts.get(seen.by)===null||accounts.get(seen.by)<=seen.moment)){status='Check witness';task='Verify witness at receipt time';}
      else if(due===null){status='No exit date';task='Confirm account deactivation time';}
      else if(seen.moment>=due) {status='Late receipt';task='Review and document the gap';}
      else {status='Witnessed';level='ok';task=seen.actor+' · '+stamp(seen.moment);complete++;}
      if(level!=='ok' && immediate) urgent++;
      if(due===null)missing++;
      result.push({level,order:level==='ok'?2:level==='bad'?0:1,due:due??-Infinity,
        row:[f.flow,f.channel,deadline,f.owner+' → '+(f.next||'Unassigned'),last?.test||'No test',status,task]});
    }
    result.sort((a,b)=>a.order-b.order||a.due-b.due||a.row[0].localeCompare(b.row[0]));
    return {
      metrics:[
        {label:'Handover open',value:String(flows.length-complete),hint:'Missing or conflicting evidence'},
        {label:'Priority review',value:String(urgent),hint:'Due within '+review[1]+' h, past or undated'},
        {label:'Witnessed',value:String(complete),hint:'Latest test confirmed before exit'}
      ],
      headers:['Flow','Channel','Exit UTC','Owner change','Latest ID','Status','Action / witness UTC'],
      rows:result.map(x=>x.row),levels:result.map(x=>x.level),
      note:stamp(now)+' UTC. '+missing+' missing exit time'+(missing===1?'':'s')+'. A valid test must start after the transfer minute. Match the newest ID, intended channel and independent witness before closure. Keep all test content outside this review.'
    };
  }
}),
{"label":"Continuity checks","request":"Please verify the ownership transfer and independent receipt of the latest test ID. Keep credentials private.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-plug-connected\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M7 12l5 5l-1.5 1.5a3.536 3.536 0 1 1 -5 -5l1.5 -1.5\" />\n  <path d=\"M17 12l-5 -5l1.5 -1.5a3.536 3.536 0 1 1 5 5l-1.5 1.5\" />\n  <path d=\"M3 21l2.5 -2.5\" />\n  <path d=\"M18.5 5.5l2.5 -2.5\" />\n  <path d=\"M10 11l-2 2\" />\n  <path d=\"M13 14l-2 2\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-alert-circle\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\" />\n  <path d=\"M12 8v4\" />\n  <path d=\"M12 16h.01\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-circle-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" />\n  <path d=\"M9 12l2 2l4 -4\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/flow-handover-test/index.html","guid":"1f1173cf-9e91-4442-8269-14fc7c380611","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T07",color:"#6641a1",advice:(row,level,tables)=>{
  const [id,,deadline,,test,status]=row;
  const key=s=>s.trim().normalize('NFC').replace(/ +/g,' ').toUpperCase();
  const flow=tables[0].find(f=>key(f[0])===key(id));
  const attempts=tables[2].filter(e=>key(e[1])===key(id));
  const pair=attempts.filter(e=>key(e[0])===key(test));
  const send=pair.find(e=>e[2].toLowerCase()==='sent');
  const response=pair.find(e=>e[2].toLowerCase()!=='sent');
  const stamp=s=>s.replace('T',' ')+' UTC';
  const unit=/^[A-Z]{1,6}[-_]?\d{1,6}$/i.test(id)?'flow '+id:'the workflow under review';
  const ref=/^[A-Z]{1,6}[-_]?\d{1,6}$/i.test(test)?'test '+test:'the latest test for '+unit;
  const exit=deadline==='Unknown'?'The outgoing account has no exit time':'The outgoing account has an exit time of '+stamp(deadline);
  const out=(title,why,action,question)=>({title,why,action,question});
  switch(status){
    case 'Owner needed':
      return out('Assign a replacement',exit+' and no distinct replacement is listed.',
        'Nominate another active owner and record the confirmed transfer time.',
        'Could you identify a replacement owner for '+unit+'?');
    case 'Owner at risk':
      return out('Check replacement availability',
        'The proposed replacement also appears in the exit register without confirmed coverage through handover.',
        'Verify the replacement’s exit date or appoint another available owner.',
        'Could you confirm that the replacement for '+unit+' will remain available after handover?');
    case 'Transfer open':
      return out('Verify the transfer',exit+' but the transfer time is missing.',
        'Confirm the replacement owns the connection and record the transfer in UTC.',
        'Could you confirm the time that ownership and the connection changed for '+unit+'?');
    case 'Test needed':
      return out('Arrange a witnessed test',
        'No attempt is logged for the transfer at '+stamp(flow[4])+'.',
        'Ask the replacement to run a harmless test with a unique ID and an independent witness.',
        'Could you arrange a witnessed test for '+unit+' after the transfer at '+stamp(flow[4])+'?');
    case 'Time conflict':
      return out('Resolve tied test times',
        'At least two attempts share the latest recorded minute.',
        'Repeat the test with a fresh ID in a later minute so the sequence is clear.',
        'Could you provide a distinct test ID and timestamp for a new check of '+unit+'?');
    case 'Unpaired event':
      return out('Locate the send event',
        'The event logged at '+stamp(response[4])+' has no matching Sent entry.',
        'Compare the test ID with the sender log before pairing any records.',
        'Could you confirm the original send time and test ID for '+ref+'?');
    case 'Old test':
      return out('Retest after transfer',
        'The attempt at '+stamp(send[4])+' did not start in a later minute than the transfer.',
        'Repeat under the replacement account after '+stamp(flow[4])+' using a new ID.',
        'Could you repeat the channel test for '+unit+' after '+stamp(flow[4])+'?');
    case 'Wrong sender':
      return out('Verify the sending account',
        'The test at '+stamp(send[4])+' came from a different account than the replacement.',
        'Check the connection owner before repeating the test.',
        'Could the replacement owner rerun '+ref+' using a new test ID?');
    case 'Wrong target':
      return out('Correct the destination',
        'The test sent at '+stamp(send[4])+' targeted a different channel than the register specifies.',
        'Compare the target alias with the approved channel and repeat the test there.',
        'Could you confirm the intended channel for '+ref+' before retesting?');
    case 'No receipt':
      return out('Request channel confirmation',
        'The attempt sent at '+stamp(send[4])+' has no matching outcome.',
        'Ask an independent recipient to record Seen or Failed for this exact ID.',
        'Could you confirm whether '+ref+' sent at '+stamp(send[4])+' reached the expected channel?');
    case 'Test failed':
      return out('Investigate failed delivery',
        'A failure was recorded at '+stamp(response[4])+' for the latest attempt.',
        'Check the connection and channel before running a new witnessed test.',
        'Could you investigate the failure recorded at '+stamp(response[4])+' for '+ref+'?');
    case 'Overlapping failure':
      return out('Separate overlapping test runs',
        'An earlier attempt reported failure at or after the latest start at '+stamp(send[4])+'.',
        'Resolve the earlier failure and run a single new test after both attempts finish.',
        'Could you repeat the test for '+unit+' once all overlapping attempts have finished?');
    case 'Wrong channel':
      return out('Check the delivery route',
        'The witness recorded a different channel at '+stamp(response[4])+'.',
        'Verify the route and retest with harmless content in the intended channel.',
        'Could you verify which channel received '+ref+' without forwarding its contents?');
    case 'Witness needed':
      return out('Get an independent receipt',
        'The receipt at '+stamp(response[4])+' came from a party to the transfer.',
        'Use a separate channel member to witness the next test.',
        'Could another channel member independently confirm receipt of '+ref+'?');
    case 'Check witness':
      return out('Check witness availability',
        'The exit register does not confirm witness availability at '+stamp(response[4])+'.',
        'Verify the account timeline or repeat with another independent member.',
        'Could you verify that the witness for '+ref+' had access at the recorded receipt time?');
    case 'No exit date':
      return out('Confirm the exit time',
        'The receipt at '+stamp(response[4])+' cannot be compared with a missing exit time.',
        'Record the verified account shutdown time in UTC and rerun the comparison.',
        'Could you provide the planned account closure time in UTC for '+unit+'?');
    case 'Late receipt':
      return out('Check the service gap',
        'Receipt at '+stamp(response[4])+' was at or after the exit at '+stamp(deadline)+'.',
        'Review missed notifications in the handover window with the operations owner.',
        'Could you check for missed alerts around '+stamp(deadline)+' for '+unit+'?');
    case 'Witnessed':
      return out('Retain the witnessed result',
        'An independent witness confirmed the intended channel at '+stamp(response[4])+' before account closure.',
        'Retain the test ID, transfer time and receipt in the handover record.',
        'Could you confirm the handover record includes the independent receipt for '+ref+'?');
    default:
      return out('Review the handover','The workflow has '+attempts.length+' logged event'+(attempts.length===1?'':'s')+'.',
        'Check event IDs and event times against the account register.',
        'Could you review the recorded events for '+unit+'?');
  }
}});
