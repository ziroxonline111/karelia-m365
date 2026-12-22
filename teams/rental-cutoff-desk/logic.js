"use strict";
window.reviewApp=Object.assign(({
  id: 'T06',
  name: 'Rental Cutoff Desk',
  slug: 'rental-cutoff-desk',
  summary: 'Track hire cutoffs, outstanding supplier receipts and late rental charges.',
  description: 'Site supervisors can check upcoming equipment renewal deadlines across suppliers. Record a keep, transfer or off-hire decision. Review missing confirmations and spot charges beyond the confirmed final billing day. Share the review with purchasing as a local export. All records and dates come from the user.',
  workflow: 'Set the review time and currency. Enter one current hire per machine and supplier. Add decisions and the latest supplier evidence. Compare invoice end dates with confirmed final bill dates, then send the export to purchasing through your usual channel.',
  limit: 'Manual snapshot in UTC. No supplier requests, automatic alerts or contract changes. The next-period rate is a reference amount. It cannot establish an invoice error or a saving.',
  keywords: ['equipment rental', 'off hire', 'renewal cutoff'],
  tables: [
    {name: 'Active hires', headers: ['Hire ID','Machine','Project','Supplier','Next rate','Cutoff UTC'],
      hint: 'One current hire per supplier and machine. Enter one period price, e.g. 1450.50 or 1 450,50. Use YYYY-MM-DD HH:mm for all UTC times.',
      rows: [
        ['H-142','Lift 07','Mill Road','Lake Rental','1450','2026-09-10 14:00'],
        ['H-159','Tower 12','Mill Road','Urban Tools','790','2026-09-10 15:00'],
        ['H-160','Roller 05','East Pier','Lake Rental','1120','2026-09-10 11:00'],
        ['H-171','Drill 20','Elm Works','Urban Tools','320','2026-09-11 13:30'],
        ['H-175','Pump 14','East Pier','Hill Supply','425.50','2026-09-10 14:20'],
        ['H-177','Loader 08','Mill Road','Hill Supply','1840','2026-09-10 13:30'],
        ['H-180','Saw 22','Elm Works','Lake Rental','565','2026-09-11 10:00']
      ]},
    {name: 'Decisions', headers: ['Hire ID','Action','New project','Requested UTC','Supplier ref','Final bill day','Billed through'],
      hint: 'One row per decision. Keep needs only the ID. Move needs a new project. For End, record the request time when sent, then supplier evidence and invoice date if available. Dates use YYYY-MM-DD. Leave undecided hires out.',
      rows: [
        ['H-142','End','','2026-09-10 11:15','','',''],
        ['H-160','End','','2026-09-09 16:40','LR-308','2026-09-09','2026-09-10'],
        ['H-171','Move','East Pier','','','',''],
        ['H-175','Keep','','','','',''],
        ['H-177','End','','2026-09-10 12:20','HS-227','2026-09-10','2026-09-10']
      ]},
    {name: 'Review',headers:['Review UTC','Currency','Look ahead hours'],
      hint: 'One row. Use a single three-letter currency such as SEK and a window from 1 to 720 hours. Refresh the time for each review.',
      rows: [['2026-09-10 12:45','SEK','24']]}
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
    const hires = check(tables[0],'Active hires',6);
    const decisions = check(tables[1],'Decisions',7,true);
    const [review] = check(tables[2],'Review',3,false,1);
    const now = time(review[0],'review time');
    const currency = review[1].toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw Error('Use a three-letter currency code in Review.');
    const look = number(review[2],'Look ahead hours',1,720) * 60;
    const amount = cents => (cents / 100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
    const machines = new Set(), register = new Map(), actions = new Map();
    for (const [hire,machine,project,supplier,rate,cutoff] of hires) {
      const id = key(hire,'hire ID');
      if (register.has(id)) throw Error('Duplicate hire ID ' + hire + '. Use one active row per hire.');
      const machineKey = key(supplier,'supplier') + '|' + key(machine,'machine');
      if (machines.has(machineKey)) throw Error('The same supplier and machine occur twice. Check ' + hire + '.');
      machines.add(machineKey);
      key(project, 'project for ' + hire);
      const rawRate = /^\d{1,3}(?:[ \u00a0\u202f]\d{3}){1,2}(?:[.,]\d{1,2})?$/.test(rate) ? rate.replace(/[ \u00a0\u202f]/g,'') : rate;
      if (!/^\d{1,9}([.,]\d{1,2})?$/.test(rawRate)) throw Error('Enter a nonnegative amount up to 999999999.99 without thousands separators for ' + hire + '.');
      const cents = Math.round(Number(rawRate.replace(',','.')) * 100);
      register.set(id,{hire,machine,project,supplier,cents,cut:time(cutoff,'cutoff for ' + hire)});
    }
    for (const [hire,action,newSite,requested,receipt,finalDay,billed] of decisions) {
      const id = key(hire,'decision hire ID'), job=register.get(id), act=action.toLowerCase();
      if (!job) throw Error('Unknown hire ID ' + hire + ' in Decisions.');
      if (actions.has(id)) throw Error('Duplicate decision for ' + hire + '. Keep the latest only.');
      if (!['end','keep','move'].includes(act)) throw Error('Use End, Keep or Move for ' + hire + '.');
      if (act==='move' && key(newSite,'new project for ' + hire)===key(job.project,'project')) throw Error('Move needs a different project for ' + hire + '.');
      if (act!=='move' && newSite) throw Error('Only Move uses a new project. Check ' + hire + '.');
      if (act!=='end' && (requested||receipt||finalDay||billed)) throw Error('Only End can have a request or supplier evidence. Check ' + hire + '.');
      const sent = requested ? time(requested,'request for ' + hire) : null;
      if (sent !== null && sent > now) throw Error('Request is later than the review time for ' + hire + '.');
      const ref=/^(?:n\/a|not applicable|not received|unknown|none|null|pending|awaiting|missing|tbd|tbc|okänd|saknas|ej angivet|ej angiven)$/iu.test(receipt)?'':receipt;
      if (ref) key(ref,'supplier reference for ' + hire);
      const end = finalDay ? time(finalDay,'final bill day for ' + hire,true) : null;
      const through = billed ? time(billed,'billed through for ' + hire,true) : null;
      actions.set(id,{act,newSite,sent,receipt:ref,end,through,finalDay,billed});
    }
    let open = 0, near = 0, atRisk = 0, invoices = 0;
    const result = [];
    for (const [id,h] of register) {
      const a = actions.get(id), remaining = h.cut - now;
      const horizon = remaining <= look;
      let order = 6, level = 'info', status = 'Undecided', next = 'Plan a site review', evidence = h.supplier;
      if (!a || (a.act==='end' && (a.sent===null || !a.receipt || a.end===null))) {
        if (horizon) { near++; atRisk += h.cents; }
        level = remaining<=0 ? 'bad' : horizon ? 'warn' : 'info';
        order = remaining<=0 ? 1 : horizon ? 2 : 4;
        if (!a) {
          status = remaining<=0 ? 'Cutoff reached' : horizon ? 'Decision due' : 'Planned review';
          next = remaining<=0 ? 'Check renewal with supplier' : 'Choose Keep, Move or End';
        } else {
          open++;
          status = 'End pending';
          next = a.sent===null ? (a.receipt||a.end!==null ? 'Verify request time' : 'Send request to supplier') : !a.receipt && a.end===null ? 'Get reference and final day' : !a.receipt ? 'Get supplier reference' : 'Confirm final bill day';
          if (a.sent!==null && a.sent>=h.cut) {status='Late request'; level='bad';order=1;}
          if (remaining<=0 && a.sent===null && !a.receipt && a.end===null) next='Confirm current terms before ending';
          evidence=[h.supplier,a.receipt,a.finalDay].filter(Boolean).join(' · ');
          if (a.end!==null && a.through!==null && a.through>a.end) {
            invoices++;status='Charge and receipt';level='bad';order=0;
            next='Review invoice and missing evidence';
            evidence += ' · billed ' + a.billed;
          }
        }
      } else if (a.act==='end') {
        evidence=h.supplier+' · '+a.receipt+' · '+a.finalDay;
        if (a.through!==null && a.through>a.end) {
          invoices++; order=0;level='bad';status='Check invoice';
          next=(a.through-a.end)/1440 + ' extra calendar day' + (a.through-a.end===1440 ? '' : 's') + ' to review';
          evidence += ' · billed '+a.billed;
        } else if (a.end < Math.floor(a.sent / 1440)*1440) {
          open++;
          if(horizon){ near++;atRisk+=h.cents; }
          order=1;level='warn';status='Check dates';next='Verify final day before request date';
        } else if (a.through===null) {
          order=3;status='End confirmed';next='Compare next invoice';
        } else {
          order=7;status='End confirmed';next='No charge past final day';level='ok';
        }
      } else if(a.act==='move') {
        order=5;status='Move planned';next='Confirm transfer to '+a.newSite;
      } else {
        order=7;level='ok';status='Keep';next='Set next cutoff after renewal';
      }
      result.push({order,cut:h.cut,level,row:[h.hire,h.machine+' · '+h.project,stamp(h.cut),amount(h.cents),status,next,evidence]});
    }
    result.sort((a,b)=>a.order-b.order||a.cut-b.cut||a.row[0].localeCompare(b.row[0]));
    return {
      metrics:[
        {label:'Action due',value:String(near),hint:'Open or overdue within '+review[2]+' hour'+(Number(review[2])===1?'':'s')},
        {label:'Pending off-hire',value:String(open),hint:'Need a request or supplier evidence'},
        {label:'Rates under review',value:amount(atRisk),hint:currency+' for one period per due hire'}
      ],
      headers:['Hire','Machine / site','Cutoff UTC','Rate '+currency,'Decision','Next step','Supplier / evidence'],
      rows:result.map(x=>x.row),levels:result.map(x=>x.level),
      note:stamp(now)+' UTC. '+invoices+' invoice date conflict'+(invoices===1?'':'s')+'. Confirm the final bill day with each supplier. Rates are reference amounts and may span different periods. Keep and Move decisions continue the hire.'
    };
  }
}),
{"label":"Equipment decisions","request":"Please confirm the machine decision, supplier reference and final billing date.","icons":["<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-calendar-time\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M11.795 21h-6.795a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v4\" />\n  <path d=\"M14 18a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" />\n  <path d=\"M15 3v4\" />\n  <path d=\"M7 3v4\" />\n  <path d=\"M3 11h16\" />\n  <path d=\"M18 16.496v1.504l1 1\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-file-check\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M14 3v4a1 1 0 0 0 1 1h4\" />\n  <path d=\"M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2\" />\n  <path d=\"M9 15l2 2l4 -4\" />\n</svg>","<svg aria-hidden=\"true\" focusable=\"false\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n  class=\"icon icon-tabler icons-tabler-outline icon-tabler-coins\"\n>\n  <path stroke=\"none\" d=\"M0 0h24v24H0z\" fill=\"none\" />\n  <path d=\"M9 14c0 1.657 2.686 3 6 3s6 -1.343 6 -3s-2.686 -3 -6 -3s-6 1.343 -6 3\" />\n  <path d=\"M9 14v4c0 1.656 2.686 3 6 3s6 -1.344 6 -3v-4\" />\n  <path d=\"M3 6c0 1.072 1.144 2.062 3 2.598s4.144 .536 6 0c1.856 -.536 3 -1.526 3 -2.598c0 -1.072 -1.144 -2.062 -3 -2.598s-4.144 -.536 -6 0c-1.856 .536 -3 1.526 -3 2.598\" />\n  <path d=\"M3 6v10c0 .888 .772 1.45 2 2\" />\n  <path d=\"M3 11c0 .888 .772 1.45 2 2\" />\n</svg>"],"url":"https://apps.karelialabs.com/teams/rental-cutoff-desk/index.html","guid":"b19d08ad-b2a6-4f95-8386-556da15268e8","extra":"Personal review in Microsoft Teams. Reports use the rows you provide. Downloaded files are local. When the host supports sharing, you can explicitly open a Teams share dialog with a selected draft and app link. No automatic messages, shared database or background monitoring.","agent":null,"rate":""});

Object.assign(window.reviewApp,{code:"T06",color:"#874119",advice:(row,level,tables)=>{
  const [id,,cutoff,rate,status]=row;
  const key=s=>s.trim().normalize('NFC').replace(/ +/g,' ').toUpperCase();
  const decision=tables[1].find(d=>key(d[0])===key(id))||[];
  const [, , ,sent,receipt,final,billed]=decision;
  const [review,unit]=tables[2][0];
  const min=s=>Date.parse(s.replace(' ','T')+'Z')/60000;
  const when=s=>s.replace('T',' ')+' UTC';
  const period=unit.toUpperCase()+' '+rate;
  const tagged=/^[A-Z]{1,6}[-_]?\d{1,6}$/i.test(id);
  const tag=tagged?'hire '+id:'the hire due at '+when(cutoff);
  const gap=Math.abs(min(cutoff)-min(review));
  const lead=(gap>=60?Math.floor(gap/60)+' h ':'')+(gap%60)+' min';
  const missing=[
    !sent?'request time':'',
    !receipt||/^(n\/a|not applicable|not received|unknown|none|null|pending|awaiting|missing|tbd|tbc|okänd|saknas|ej angivet|ej angiven)$/iu.test(receipt)?'supplier reference':'',
    !final?'final bill day':''
  ].filter(Boolean).join(' and ');
  const out=(title,why,action,question)=>({title,why,action,question});
  if(status==='Check invoice'||status==='Charge and receipt'){
    const days=(Date.parse(billed)-Date.parse(final))/86400000;
    return out('Reconcile billing dates',
      'The invoice runs '+days+' calendar day'+(days===1?'':'s')+' past the recorded final day of '+final+'.',
      missing?'Collect the missing '+missing+' before querying the extra dates.':'Compare the supplier receipt with charges through '+billed+' before disputing any amount.',
      'Could you reconcile the '+final+' end date with billing through '+billed+' for '+tag+'?');
  }
  switch(status){
    case 'Check dates':
      return out('Check the date sequence',
        'The final bill day of '+final+' precedes the request dated '+sent.slice(0,10)+'.',
        'Check for an agreed retroactive end date in the supplier record.',
        'Could you confirm whether the '+final+' final day was agreed retrospectively for '+tag+'?');
    case 'Late request':
      return out('Check renewal terms',
        'The request at '+when(sent)+' met or passed the cutoff at '+when(cutoff)+'.',
        'Confirm which period applies and obtain the missing '+missing+'.',
        'Could you confirm the effective off-hire date and any renewal charge for '+tag+'?');
    case 'End pending':
      return out('Complete the off-hire record',
        'The cutoff is '+when(cutoff)+' and the record lacks the '+missing+'.',
        !sent&&!receipt&&!final?'Check whether the site already requested closure before contacting the supplier.':'Recover the '+missing+' from the original correspondence.',
        'Could you verify the off-hire request and final billing details for '+tag+'?');
    case 'End confirmed':
      if(billed)return out('File the billing evidence',
        'Billing through '+billed+' stays within the recorded end date of '+final+'.',
        'Retain the receipt with this invoice and check any remaining periods.',
        'Could you confirm whether there are further invoices pending for '+tag+' after '+billed+'?');
      return out('Check the next invoice',
        'A supplier reference supports '+final+' but the invoice end date is missing.',
        'Enter the latest billed-through date when the invoice arrives.',
        'Could you provide the last invoiced date for '+tag+' ending on '+final+'?');
    case 'Move planned':
      return out('Verify the project transfer',
        'The move continues a hire priced at '+period+' for the next period.',
        'Obtain the receiving supervisor’s confirmation and check cost allocation.',
        'Can the receiving site confirm the transfer timing and cost owner for '+tag+'?');
    case 'Keep':
      return out('Schedule the next review',
        'The keep decision leaves a next-period rate of '+period+'.',
        'Check the renewal terms and enter the next actual cutoff after renewal.',
        'Could you confirm the next cutoff after '+when(cutoff)+' for '+tag+'?');
    case 'Cutoff reached':
      return out('Verify renewal before deciding',
        gap?'No decision was recorded by this review, '+lead+' after the cutoff.':'No decision was recorded at the '+when(cutoff)+' cutoff.',
        'Check the current rental period and applicable terms before requesting closure.',
        'Could you confirm which billing period now applies to '+tag+'?');
    default:
      return out(status==='Decision due'?'Settle the site decision':'Plan the site review',
        'At review time, '+lead+' remained before a potential '+period+' renewal.',
        'Record Keep, Move or End with the site lead before '+when(cutoff)+'.',
        'Could you confirm whether to keep, move or end '+tag+(tagged?' before '+when(cutoff):'')+'?');
  }
}});
