// Real scrolling in the shipped workbench with isolated, long, cached observations.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {html}=require('./preview.cjs');
const launch=require('./chromium.cjs');
const out=process.env.SILKLETTER_QA_LAYOUT_DIR||'/tmp/silkletter-layout';
const before=process.env.SILKLETTER_INK_BEFORE==='1';
const origin='http://127.0.0.1:12959/';
const errors=[],rows=[],modules=['inbox','repos','ci','weekly'];
fs.mkdirSync(out,{recursive:true});
function seed(){
  const prefix='dsh-github-pr-report:';
  for(const key of [prefix+'inbox:v1',prefix+'workbench:v1']){
    const cache=JSON.parse(localStorage.getItem(key).replaceAll('demo','paper-cloud'));
    if(cache.accounts['@paper-cloud'].ci){
      const ci=Object.values(cache.accounts['@paper-cloud'].ci)[0];
      ci.checks=Array.from({length:128},(_,i)=>({id:500+i,name:'Test · '+(i+1),status:i?'passed':'failed'}));
    }
    localStorage.setItem(key,JSON.stringify(cache));
  }
}
function measure(){
  const el=sel=>document.querySelector(sel);
  const box=n=>n.getBoundingClientRect();
  const center=n=>box(n).x+box(n).width/2;
  const flow=el('.prr-flow'),scroll=el('.prr-frame'),nav=el('.prr-work-nav'),account=el('.prr-work-foot>span');
  const lang=el('.prr-language'),art=el('.prr-ink-footer');
  const gap=(a,b)=>Math.max(box(a).left-box(b).right,box(b).left-box(a).right,box(a).top-box(b).bottom,box(b).top-box(a).bottom);
  const head=el('.prr-ci-metrics')?.previousElementSibling;
  const proof=head?.textContent.includes('67ac901')?head:head?.previousElementSibling;
  const cards=[...document.querySelectorAll('.prr-ci-metrics .prr-repo-metric')].filter(n=>n.getClientRects().length);
  const panel=box(scroll),cs=getComputedStyle(scroll),q=box(flow);
  const style=(n,pseudo)=>getComputedStyle(n,pseudo);
  const rgb=color=>color.match(/[.\d]+/g).slice(0,3).map(Number);
  function luminance(values){
    return values.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
      .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);
  }
  const contrast=(node,bg)=>{
    const a=luminance(rgb(style(node).color)),b=luminance(bg);
    return +((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2);
  };
  const paper=rgb(style(el('.prr-page')).backgroundColor);
  const controls=[account,...lang.querySelectorAll('button')];
  // Bound the contrast at the darkest/lightest theoretical point of the mask.
  function cardContrast(card){
    const wash=style(card,'::before'),alpha=wash.content==='none'?0:Number(wash.opacity);
    const tint=rgb(style(card).color);
    const bottom=rgb(style(card).backgroundColor).map((x,i)=>x*(1-alpha)+tint[i]*alpha);
    return Math.min(...[...card.children].map(n=>contrast(n,bottom)));
  }
  return {
    scroll:scroll.scrollTop,max:scroll.scrollHeight-scroll.clientHeight,overflow:cs.overflowY,
    top:panel.top,clearance:panel.top-q.bottom,waveWidth:q.width,
    waveEvents:getComputedStyle(flow).pointerEvents,
    controlContrast:controls.map(n=>contrast(n,n===account?paper:rgb(style(n).backgroundColor))),
    otherCards:[...document.querySelectorAll('.prr-week-metrics .prr-repo-metric')].some(n=>style(n,'::before').content!=='none'),
    artOpacity:Number(getComputedStyle(art).opacity),artGap:Math.min(gap(account,art),gap(lang,art)),
    labelDelta:Math.abs(center(account)-center(lang)),accountX:center(account)-center(nav),
    headingGap:Math.min(...['.prr-brand','.prr-nav-caption'].map(sel=>gap(el(sel),flow))),
    inkMotion:flow.getAnimations().length,
    overflowX:scroll.scrollWidth-scroll.clientWidth,
    cards:cards.length?{
      sha:proof.textContent.includes('67ac901'),shaY:box(proof).top-panel.top,
      values:cards.map(n=>n.querySelector('.prr-repo-status').textContent),
      y:cards.map(n=>box(n.querySelector('.prr-repo-status')).y),
      left:box(cards[0]).left-box(el('.prr-compact-head')).left,
      right:box(cards.at(-1)).right-box(el('.prr-compact-head')).right,
      ink:cards.map(n=>{const s=style(n,'::before');return s.content!=='none'&&s.maskImage!=='none'&&s.pointerEvents==='none'?Number(s.opacity):0;}),
      contrast:Math.min(...cards.map(cardContrast)),
      border:getComputedStyle(cards[0]).borderColor,
    }:null
  };
}
(async()=>{
 const browser=await launch();
 try{
  const page=await browser.newPage({viewport:{width:1200,height:740},locale:'zh-CN',timezoneId:'Asia/Shanghai',serviceWorkers:'block',reducedMotion:'reduce'});
  page.setDefaultTimeout(5500);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  await page.route('**/*',route=>{
    if(route.request().url()===origin)return route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:html});
    errors.push('unexpected network request');return route.abort();
  });
  await page.addInitScript(()=>{window.testHost=true;});
  await page.clock.setFixedTime(new Date('2026-01-06T02:00:00Z'));
  await page.goto(origin);
  await page.locator('.prr-page').waitFor();
  await page.evaluate(seed);
  await page.reload();
  const frame=page.locator('.prr-frame'),links=page.locator('.prr-work-link');
  await frame.waitFor();
  const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const shot=name=>page.locator('.prr-page').screenshot({path:path.join(out,'ink-'+name+'.png'),animations:'disabled'});
  for(const lang of ['zh','en']){
   await page.getByRole('button',{name:lang==='en'?'EN':'中',exact:true}).click();
   for(const [width,height,host=width,scheme='light',motion='reduce'] of [
    [1200,740],[390,740],[1440,820],[1024,690],[768,660],[680,660],[681,660],
    [360,410,1440],[390,590,1440,'dark'],[820,610,1440,'dark'],[1024,720,1440,'light','no-preference']
   ]){
    await page.setViewportSize({width:host,height});
    await page.emulateMedia({colorScheme:scheme,reducedMotion:motion});
    await page.evaluate(width=>{document.getElementById('root').style.width=width+'px';},width);
    const id=lang+'-'+width+(width!==host?'-embedded':'');
    for(let i=0;i<modules.length;i++){
      await links.nth(i).click();
      await frame.evaluate(n=>n.scrollTop=0);
      await page.evaluate(()=>document.fonts.ready);
      await settle();
      if(motion==='no-preference')await page.evaluate(()=>Promise.all(document.querySelector('.prr-flow').getAnimations().map(a=>a.finished)));
      const start=await page.evaluate(measure);
      const row={id,module:modules[i],width,host,lang,motion,scheme,start,positions:[]};
      assert.ok(start.max>0,'fixture must scroll '+id+' '+modules[i]);
      assert.equal(start.scroll,0);
      assert.equal(start.overflow,'auto');
      if(!before){
        if(width===360)assert.equal(start.waveWidth,0,'No room for the corner wash in a short host');
        assert.ok(start.clearance>=19.9&&start.headingGap>=0,'wave on text '+id);
        assert.ok(start.artOpacity<.1&&start.artGap>=6,'ink under controls '+id);
        assert.ok(start.labelDelta<=1&&Math.abs(start.accountX)<=1,'account not centered '+id);
        assert.ok(Math.min(...start.controlContrast)>=4.5,'footer contrast '+id);
        assert.ok(start.overflowX<=1&&!start.otherCards,'overflow or weekly wash '+id);
      }
      if(i===2){
        assert.ok(start.cards?.sha);
        if(!before){
          const c=start.cards;
          assert.ok(Math.max(...c.y)-Math.min(...c.y)<1.1&&Math.abs(c.left)<=1.1&&Math.abs(c.right)<=1.1,'card alignment '+id);
          assert.ok(c.ink.length===3&&c.ink.every(x=>x>0&&x<=.12)&&c.contrast>=4.5,'card contrast '+id+' '+JSON.stringify(c));
        }
        assert.equal(start.cards.values[1],'128');
        if([1200,390].includes(width)&&host===width)await shot(id+'-ci');
      }
      const r=await frame.boundingBox();
      await page.mouse.move(r.x+r.width*.6,r.y+r.height*.55);
      await page.mouse.wheel(0,96);
      await page.waitForFunction(()=>document.querySelector('.prr-frame').scrollTop>0);
      const offsets=['wheel',.5*start.max,start.max];
      if(i===2)offsets.push(start.cards.shaY-3);
      for(const value of offsets){
        if(value!=='wheel')await frame.evaluate((n,x)=>n.scrollTop=x,value);
        await settle();
        const m=await page.evaluate(measure);
        assert.equal(m.top,start.top);
        if(!before)assert.ok(m.clearance>=19.9&&m.artGap>=6,id+' scroll clearance');
        assert.equal(m.waveEvents,'none');
        if(motion==='reduce')assert.equal(m.inkMotion,0);
        if(value!=='wheel')assert.ok(Math.abs(m.scroll-Math.min(value,m.max))<1.1);
        row.positions.push({scroll:m.scroll,clearance:m.clearance,shaY:m.cards?.shaY});
      }
      if(i===2){
        const last=row.positions.at(-1);
        assert.ok(Math.abs(last.shaY-3)<1.1,'SHA must reach upper edge '+id+' '+last.shaY);
        row.proofHit=await page.evaluate(()=>{
          const n=[...document.querySelectorAll('.prr-frame .prr-note')].find(n=>n.textContent.includes('67ac901')&&n.getClientRects().length);
          const range=document.createRange();
          range.selectNodeContents(n);
          const line=range.getClientRects()[0];
          return n.contains(document.elementFromPoint(line.left+line.width/2,line.top+line.height/2));
        });
        assert.ok(row.proofHit,'CI receipt must be unobstructed '+id);
        if([1200,390,820].includes(width)||width===681)await shot(id+'-edge');
      }
      rows.push(row);
    }
   }
  }
  assert.equal(rows.length,88);
  assert.deepEqual(await page.evaluate(()=>window.receipts),[]);assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'ink-scroll.json'),JSON.stringify(rows,null,2)+'\n');
  console.log(before?'Baseline':'Candidate',rows.length,'module states,',rows.reduce((n,r)=>n+r.positions.length,0),'scroll positions, minimum clearance',Math.min(...rows.map(r=>r.start.clearance)),'px. No API traffic.');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
