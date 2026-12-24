// Self-contained owner preview. Only this fixture substitutes storage and API results.
// The packaged DSH client is loaded unchanged. No DSH installation or external scripts.
const fs=require('node:fs'),path=require('node:path');
const {react,dom,client}=require('./fixture-runtime.cjs');

function fixture(){
  const login='demo', repo='demo/ink-calendar', head='67ac901e8db3f20dad06aa045d0ee169b0c71235';
  const base='https://github.com/'+repo, run=base+'/actions/runs/871';
  const at=new Date().toISOString(), day=n=>new Date(Date.parse(at)-n*86400000).toISOString().slice(0,10);
  const old=day(1)+'T00:00:00.000Z';
  const metadata=[
    [42,'修复跨年周报的 UTC 日期偏移','failed',false,'CI 作业失败'],
    [43,'调整窄屏下的日历与历史快照选择框','running',false,'主 CI 运行中'],
    [39,'为英文版补齐周报导出说明','passed',true,'合并冲突'],
    [37,'统一远端 Fork 的上游分支名称','passed',false,'人工要求修改'],
    [35,'保留部分核验失败时的历史记录',null,false,'CI 未核实']
  ];
  const seen={},unread={},observations=[],inboxIndex={},lines=[];
  for(const [number,title,ci,conflict,label] of metadata){
    const id=repo+'#'+number,review=number===37?'17:CHANGES_REQUESTED':null;
    const row={id,title,state:'open',conflict,review,...(ci?{ci}:{}),verified:{ci:!!ci,review:true,conflict:true}};
    observations.push(row);
    const meta=inboxIndex[id]={updatedAt:new Date(Date.parse(at)-(44-number)*1800000).toISOString(),
      reviewRequested:number===43,changesRequested:number===37};
    seen[id]={...row,...meta,verifiedAt:{ci:ci?at:old,review:at,conflict:at}};
    if(!ci)seen[id].ci='passed';
    const field=conflict?'conflict':review?'review':'ci';
    unread[id]={title,changes:{[field]:ci?label:'主 CI 通过'}};
    lines.push('- ['+id+']('+base+'/pull/'+number+') '+title+'：'+label+(ci==='passed'?'；主 CI 通过':''));
  }
  const report=['# GitHub PR 报告：@demo','生成时间（UTC）：'+at,
    '公开 PR 搜索：开放 **5**，已合并 **0**，关闭未合并 **0**；已发现 5 条。',
    '## 需要处理',lines[0],lines[2],lines[3],'## 等待、通过或待核实',lines[1],lines[4]].join('\n');
  const rows=Array.from({length:28},(_,i)=>({repo:'demo/'+(['paper-tools','ink-calendar','brush-notes','letter-kit','cloud-atlas','tide-table'][i]||'module-'+(i+1)),defaultBranch:'main'}));
  const compare=(row,behind)=>({repo:row.repo,upstream:row.repo.replace('demo/','studio/'),branch:'main',upstreamBranch:'main',ahead:0,behind,checkedAt:at});
  const comparisons=Object.fromEntries([12,0].map((behind,i)=>[rows[i].repo,compare(rows[i],behind)]));
  const ci={repo,number:42,head,headConfirmed:true,missing:[],title:metadata[0][1],checkedAt:at,
    runs:[{id:871,name:'CI',status:'failed',url:run}],
    checks:[{id:18,name:'Build',status:'passed'},{id:19,name:'Lint',status:'passed'}],statuses:[]};
  const jobs={head,runId:871,checkedAt:at,runStatus:'failed',complete:true,jobs:[
    {id:38,name:'build',status:'passed',category:'passed',url:run+'/job/38',
      steps:[{name:'Checkout',status:'passed'},{name:'Install dependencies',status:'passed'},{name:'Build',status:'passed'}]},
    {id:39,name:'check-plan',status:'failed',category:'test',url:run+'/job/39',
      steps:[{name:'Checkout',status:'passed'},{name:'Install dependencies',status:'passed'},{name:'Run tests · 跨年日期测试',status:'failed'}]}]};
  function week(end){
    const days=Array.from({length:14},(_,i)=>new Date(Date.parse(end)+(i-13)*86400000).toISOString().slice(0,10));
    const daily=days.map((date,i)=>({date,commits:[2,4,0,3,2,2,1,4,7,3,6,2,0,3][i],opened:i%3===1?1:0,merged:i%4===0?1:0,releases:i===11?1:0}));
    const totals={};
    for(const key of ['commits','opened','merged','releases']){
      const sum=offset=>daily.slice(offset,offset+7).reduce((n,r)=>n+r[key],0);
      totals[key]={current:sum(7),previous:sum(0),complete:true,available:true};
    }
    return {login,days,daily,totals,checkedAt:at,repositories:[{repo,...Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,v.current]))}],
      recent:{merged:[8,12].map((i,j)=>({id:repo+'#'+(22+j),repo,date:days[i],label:['调整周报范围','补齐双语说明'][j],url:base+'/pull/'+(22+j)})),
        releases:[{id:repo+':1',repo,date:days[11],label:'demo-build',url:base+'/releases'}]}};
  }
  const sunday=new Date(at).getUTCDay()||7, prev=day(sunday+7), last=day(sunday);
  const forks={rows,checkedAt:at,truncated:false};
  const cache={forks,comparisons,ci:{[repo+'#42']:ci},weekly:{[prev]:week(prev),[last]:week(last)}};
  const inbox={login,accounts:{'@demo':{seen,unread,checkedAt:at,report}}};
  const unified={version:1,retryAt:0,accounts:{'@demo':cache}};
  const prefix='dsh-github-pr-report:';
  if(!window.testHost){
    const memory=new Map();
    Object.defineProperty(window,'localStorage',{value:{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,String(v))}});
    document.addEventListener('click',e=>{
      if(e.target.closest('a[target="_blank"]')){
        e.preventDefault();
        document.getElementById('hint').textContent='演示链接仅供核对，未打开外部网站';
      }
    });
  }
  if(!window.emptyFixture&&!localStorage.getItem('seeded')){
    localStorage.setItem(prefix+'inbox:v1',JSON.stringify(inbox));
    localStorage.setItem(prefix+'workbench:v1',JSON.stringify(unified));
    localStorage.setItem('seeded','yes');
  }
  window.receipts=[];
  window.fetch=async(url,opts)=>{
    const api=url.pathname.split('/').pop(), input=JSON.parse(opts.body);
    if(opts.method!=='POST'||opts.headers['x-dsh-pr-report']!=='1'||!url.pathname.endsWith('/api/dsh-github-pr-report/'+api))throw Error('Unexpected request');
    window.receipts.push({api,...input});
    await new Promise(resolve=>setTimeout(resolve,90));
    const ok=v=>Response.json(v);
    if(window.failNext){window.failNext=false;return Response.json({error:'示例核验未完成'},{status:502});}
    if(input.login&&input.login!=='demo')return Response.json({error:'演示账号仅支持 demo'},{status:400});
    if(api==='scan')return ok({checkedAt:at,report,observations,inboxIndex});
    if(api==='account')return ok({login});
    if(api==='weekly')return ok(week(input.end));
    if(api==='repositories'){
      if(input.action==='list')return ok(forks);
      if(input.action==='local')return ok({rows:[],configured:0,checkedAt:at});
      return ok(compare({repo:'demo/'+input.repo},input.repo==='paper-tools'?12:0));
    }
    if(api==='ci'&&input.repo===repo&&input.number===42)return ok(input.action==='summary'?ci:jobs);
    return Response.json({error:'请选择演示 PR demo/ink-calendar#42'},{status:400});
  };
  window.__ModuleLoader__={load({id,factory}){
    if(id!=='dsh-github-pr-report')throw Error('Wrong plugin');
    const slots={};
    const runtime=factory(key=>{if(key!=='react')throw Error('Unexpected dependency');return window.React;});
    runtime.apply({on(name,cb){if(name==='command/executed')window.commandEvent=cb;},
      slots:{inject(name,next){next();},register(o,r){slots[o.name]={o,r};}}});
    if(slots.main.o.key!==slots['sidebar.panellist'].o.id)throw Error('Sidebar registration mismatch');
    window.Panel=slots.main.r;
    window.Overlay=slots['shell.overlay'].r;
    window.demoReport=report;
  }};
}
const script=src=>'<script>'+Buffer.from(src).toString('utf8').replace(/<\/script/gi,'<\\/script')+'</script>';
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'">'+
  '<title>尺素 · Silkletter v1.0.0 · 离线示例</title><style>body{margin:0;font:13px system-ui;background:#f7f3ea;color:#333}#hint{box-sizing:border-box;text-align:center;line-height:32px;height:32px;overflow:hidden;border-bottom:1px solid #c9c2b4;font-size:12px}#root{height:calc(100dvh - 32px)}</style>'+
  '<div id="hint">本地预览 · 模拟数据 · 核验与外链均离线</div><div id="root"></div>'+
  script(react)+script(dom)+script('('+fixture.toString()+')()')+script(client)+
  script("ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(React.Fragment,null,React.createElement(Panel),React.createElement(Overlay)))")+
  '<!--\n'+['react','react-dom'].map(pkg=>fs.readFileSync(path.join(path.dirname(require.resolve(pkg)),'LICENSE'),'utf8')).join('\n')+'\n--></html>';
exports.html=html;
if(require.main===module){
  const file=path.resolve(process.env.SILKLETTER_QA_LAYOUT_DIR||'.','Silkletter-preview.html');
  fs.writeFileSync(file,html);
  console.log('Preview',file);
}
