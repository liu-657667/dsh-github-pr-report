import { github, githubCooldown } from './report.js';

const loginPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const repoPattern = /^[a-z\d-]+\/[a-z\d_.-]+$/i;
const validRepo = v => typeof v === 'string' && v.length <= 200 && repoPattern.test(v) && !v.split('/').some(p => p === '.' || p === '..');
const DAY = 86400000;
const day = ms => new Date(ms).toISOString().slice(0,10);
export const kinds = ['commits','opened','merged','releases'];
export function validEnd(value,now){
  if(value===undefined)return true;
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return false;
  const ms=Date.parse(value),today=Date.parse(day(now));
  return Number.isFinite(ms)&&day(ms)===value&&ms<=today&&ms>=today-15*DAY;
}
export function windowFor(now,chosen) {
  if(!validEnd(chosen,now))throw Error('Invalid report end date');
  const end = Date.parse(chosen??day(now)) + DAY;
  return {days:Array.from({length:14},(_,i)=>day(end-(14-i)*DAY)),start:day(end-14*DAY),end:day(end-DAY),endExclusive:day(end)};
}
const sameLogin = (name,login) => typeof name==='string' && name.toLowerCase()===login.toLowerCase();
const dateOf = (value,w,now) => {
  const ms=Date.parse(value);
  return Number.isFinite(ms)&&ms<=now&&ms>=Date.parse(w.start)&&ms<Date.parse(w.endExclusive)?day(ms):null;
};
const text = (v,max=240) => typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max):'';
async function search(get,path,convert){
  const rows=new Map();
  let total=null, complete=true, fetched=0;
  for(let p=1;p<=3;p++){
    let data;
    try{data=await get(path+'&per_page=100&page='+p);}
    catch(e){if(p===1)throw e;complete=false;break;}
    if(!Array.isArray(data?.items)||!Number.isSafeInteger(data.total_count)||data.total_count<0){if(p===1)throw Error('Invalid search response');complete=false;break;}
    if(total===null)total=data.total_count;
    complete &&= data.incomplete_results===false && total===data.total_count;
    fetched+=data.items.length;
    for(const item of data.items){const row=convert(item);if(row)rows.set(row.id,row);else complete=false;}
    if(data.items.length<100||fetched>=total)break;
  }
  return {rows:[...rows.values()],complete:complete&&rows.size===total,total};
}
async function releaseEvents(get,login,w,now){
  const rows=new Map(), seen=new Set();let complete=true, covered=false;
  for(let p=1;p<=3;p++){
    let list;
    try{list=await get('/users/'+encodeURIComponent(login)+'/events/public?per_page=100&page='+p);}
    catch(e){if(p===1)throw e;complete=false;break;}
    if(!Array.isArray(list)){if(p===1)throw Error('Invalid events response');complete=false;break;}
    for(const e of list){
      if(typeof e.id!=='string'||seen.has(e.id)){complete=false;continue;}seen.add(e.id);
      const at=Date.parse(e.created_at);
      if(Number.isFinite(at)&&at<Date.parse(w.start))covered=true;
      if(e.type!=='ReleaseEvent'||e.payload?.action!=='published')continue;
      const date=dateOf(e.created_at,w,now), repo=e.repo?.name;
      if(!date)continue;
      const r=e.payload?.release;
      if(e.public!==true||!sameLogin(e.actor?.login,login)||!validRepo(repo)||!Number.isSafeInteger(r?.id)||r.id<=0){complete=false;continue;}
      rows.set(repo.toLowerCase()+':'+r.id,{id:repo.toLowerCase()+':'+r.id,repo,date,label:text(r.tag_name)||text(r.name)||'Release',url:'https://github.com/'+repo+'/releases'});
    }
    if(covered||list.length<100){covered=true;break;}
  }
  // Public events are an observed sample; even a complete page range may be delayed.
  return {rows:[...rows.values()],complete:complete&&covered,total:null};
}
export async function weeklyReport(input,options={}){
  if(typeof input?.login!=='string'||!loginPattern.test(input.login))throw Error('Invalid GitHub username');
  const login=input.login,now=(options.clock??Date.now)(),w=windowFor(now,input.end),get=github(options);
  const range=w.start+'..'+w.end, q=(kind,query,sort='')=>'/search/'+kind+'?q='+encodeURIComponent(query)+(sort?'&sort='+sort+'&order=desc':'');
  function prRow(i,kind){
    const repo=i.repository_url?.startsWith('https://api.github.com/repos/')?i.repository_url.slice(29):null;
    const date=dateOf(kind==='merged'?i.pull_request?.merged_at:i.created_at,w,now);
    if(!validRepo(repo)||!i.pull_request||!sameLogin(i.user?.login,login)||!Number.isSafeInteger(i.number)||i.number<=0||!date)return null;
    return {id:repo.toLowerCase()+'#'+i.number,repo,date,label:text(i.title),url:'https://github.com/'+repo+'/pull/'+i.number};
  }
  const jobs=[
    ()=>search(get,q('commits','is:public author:'+login+' author-date:'+range,'author-date'),i=>{
      const repo=i.repository?.full_name,date=dateOf(i.commit?.author?.date,w,now);
      if(!validRepo(repo)||i.repository?.private!==false||!sameLogin(i.author?.login,login)||!date||!/^[a-f0-9]{40}$/i.test(i.sha??''))return null;
      return {id:repo.toLowerCase()+':'+i.sha,repo,date,label:text(i.commit?.message?.split('\n')[0]),url:'https://github.com/'+repo+'/commit/'+i.sha};
    }),
    ()=>search(get,q('issues','is:pr is:public author:'+login+' created:'+range,'created'),i=>prRow(i,'opened')),
    ()=>search(get,q('issues','is:pr is:public is:merged author:'+login+' merged:'+range),i=>prRow(i,'merged')),
    ()=>releaseEvents(get,login,w,now)
  ];
  const sources={};
  // Sequential reads keep the anonymous search quota predictable; no background polling.
  for(let i=0;i<jobs.length;i++){
    if(options.signal?.aborted)throw options.signal.reason;
    try{const v=await jobs[i]();sources[kinds[i]]={...v,available:true};}
    catch{sources[kinds[i]]={rows:[],complete:false,total:null,available:false};}
  }
  if(options.signal?.aborted)throw options.signal.reason;
  if(!Object.values(sources).some(s=>s.available))throw Error('Weekly sources unavailable; refresh later');
  const daily=w.days.map(date=>({date,...Object.fromEntries(kinds.map(k=>[k,sources[k].available?sources[k].rows.filter(r=>r.date===date).length:null]))}));
  const totals=Object.fromEntries(kinds.map(k=>[k,{current:sources[k].available?daily.slice(7).reduce((a,d)=>a+d[k],0):null,previous:sources[k].available?daily.slice(0,7).reduce((a,d)=>a+d[k],0):null,complete:sources[k].complete,available:sources[k].available}]));
  const perRepo=new Map();
  for(const k of kinds)for(const row of sources[k].rows)if(row.date>=w.days[7]){
    const key=row.repo.toLowerCase();if(!perRepo.has(key))perRepo.set(key,{repo:row.repo,...Object.fromEntries(kinds.map(k=>[k,sources[k].available?0:null]))});
    perRepo.get(key)[k]++;
  }
  const repositories=[...perRepo.values()].sort((a,b)=>kinds.reduce((s,k)=>s+(b[k]??0)-(a[k]??0),0)||a.repo.localeCompare(b.repo));
  const recent=Object.fromEntries(['merged','releases'].map(k=>[k,sources[k].rows.filter(r=>r.date>=w.days[7]).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,20)]));
  return {login,days:w.days,daily,totals,repositories,recent,checkedAt:new Date(now).toISOString(),...(options.cooldown?.until>now?{retryAt:options.cooldown.until}:{})};
}
export function weeklyRoute(inspect=weeklyReport,cooldown=githubCooldown,clock=Date.now){
  let inFlight=false;
  const reply=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
  return {path:'/api/dsh-github-pr-report/weekly',methods:['POST'],requestBody:'buffered',async fetch(request){
    if(request.headers.get('x-dsh-pr-report')!=='1'||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))return reply({error:'Invalid request'},415);
    let input;
    try{const raw=await request.text();if(raw.length>128)throw Error();input=JSON.parse(raw);}catch{return reply({error:'Invalid JSON'},400);}
    if(typeof input?.login!=='string'||!loginPattern.test(input.login)||Object.keys(input).some(k=>!['login','end'].includes(k))||!validEnd(input.end,clock()))return reply({error:'Invalid GitHub username'},400);
    if(cooldown.until>clock())return reply({error:'GitHub API cooldown',retryAt:cooldown.until},429);
    if(inFlight)return reply({error:'Weekly request already running'},409);
    inFlight=true;
    try{return reply(await inspect(input,{signal:AbortSignal.any([request.signal,AbortSignal.timeout(90000)]),cooldown,clock}));}
    catch{return reply({error:'Weekly report unavailable',...(cooldown.until>clock()?{retryAt:cooldown.until}:{})},cooldown.until>clock()?429:502);}
    finally{inFlight=false;}
  }};
}
