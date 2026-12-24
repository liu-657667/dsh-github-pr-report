// Inspect the actual npm tarball without installing it or opening a DSH profile.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'silkletter-pack-'));
async function verify(){
  const [info]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',tmp],
    {cwd:root,encoding:'utf8',env:{...process.env,npm_config_cache:path.join(tmp,'cache')}}));
  const tgz=path.join(tmp,info.filename);
  execFileSync('tar',['-xzf',tgz,'-C',tmp]);
  const dir=path.join(tmp,'package');
  for(const file of info.files){
    assert.ok(!/^(?:test|qa|node_modules|\.github)\//.test(file.path),file.path);
    const content=fs.readFileSync(path.join(dir,file.path));
    assert.ok(content.equals(fs.readFileSync(path.join(root,file.path))),file.path);
  }
  const manifest=JSON.parse(fs.readFileSync(path.join(dir,'package.json')));
  assert.equal(manifest.private,true);
  assert.equal(manifest.exports['./client'],'./client/client.js');
  assert.equal(manifest.dsh.client.platform,'web');
  for(const entry of [manifest.dsh.bundle.patch,...Object.values(manifest.bin),...Object.values(manifest.exports)])
    assert.ok(fs.statSync(path.join(dir,entry)).isFile(),entry);
  const plugin=await import(pathToFileURL(path.join(dir,manifest.exports['.'])));
  const routes=[],commands=[];
  plugin.apply({inject(keys,cb){assert.deepEqual(keys,['connection']);cb({connection:{fetch:{register:r=>routes.push(r)}}});},
    commands:{register:c=>commands.push(c)}});
  assert.deepEqual(commands.map(c=>c.name),['github-pr-report']);
  assert.deepEqual(routes.map(r=>r.path.split('/').pop()).sort(),['account','ci','repositories','scan','weekly']);
  for(const route of routes)assert.deepEqual(route.methods,['POST']);
  const client=fs.readFileSync(path.join(dir,manifest.exports['./client']),'utf8');
  const slots={};
  require('node:vm').runInNewContext(client,{window:{__ModuleLoader__:{load({id,factory}){
    assert.equal(id,manifest.name);
    factory(key=>{assert.equal(key,'react');return {};}).apply({on(){},slots:{
      inject(name,next){next();},register(o,render){slots[o.name]={o,render};}
    }});
  }}}});
  assert.equal(slots.main.o.key,slots['sidebar.panellist'].o.id);
  assert.equal(typeof slots['shell.overlay'].render,'function');
  const assets=JSON.parse(client.match(/const inkAssets = (\{.*?\});/)[1]);
  for(const file of fs.readdirSync(path.join(dir,'client/art'))){
    const uri=assets[path.parse(file).name];
    assert.ok(uri&&Buffer.from(uri.split(',')[1],'base64').equals(fs.readFileSync(path.join(dir,'client/art',file))),file);
  }
  console.log('PASS: packed',info.files.length,'byte-identical files,',info.size,'bytes,',Object.keys(assets).length,'inline art assets, five routes, command and ModuleLoader slots.');
  const out=process.env.SILKLETTER_PACKAGE_DIR;
  if(out){
    fs.mkdirSync(out,{recursive:true});
    const target=path.join(out,'silkletter-v1-local-review.tgz');
    fs.copyFileSync(tgz,target);
    console.log('Local review archive',target);
  }
}
verify().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));
