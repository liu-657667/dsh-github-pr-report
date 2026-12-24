// One isolated browser profile per script. Fail the run if any fixture fails.
const {spawnSync}=require('node:child_process');
const {mkdirSync,mkdtempSync}=require('node:fs');
const {join,resolve}=require('node:path');
const {tmpdir}=require('node:os');
const out=resolve(process.env.SILKLETTER_QA_LAYOUT_DIR||mkdtempSync(join(tmpdir(),'silkletter-')));
mkdirSync(out,{recursive:true});
const env={...process.env,SILKLETTER_QA_LAYOUT_DIR:out,SILKLETTER_QA_DESKTOP:join(out,'desktop.png'),
  SILKLETTER_QA_NARROW:join(out,'narrow.png'),SILKLETTER_QA_BUTTONS:join(out,'buttons.png')};
delete env.SILKLETTER_LAYOUT_ONLY_EMPTY;
delete env.SILKLETTER_LAYOUT_BASELINE;
delete env.SILKLETTER_INK_BEFORE;
delete env.SILKLETTER_ROWS_BEFORE;
delete env.SILKLETTER_ALIGNMENT_BEFORE;
const client=resolve(process.argv[2]||join(__dirname,'../client/client.js'));
console.log('Browser evidence',out,'Client',client,'Node',process.version,'React',require('react').version,'Playwright',require('playwright/package.json').version);
for(const [script,options] of [
  ['browser-smoke'],['picker-ci'],['ci-copy'],['ci-rows'],['ci-job-alignment'],['clipboard-host'],['review-flow'],['ink-scroll'],['layout-audit',{SILKLETTER_LAYOUT_ONLY_EMPTY:'1'}],['layout-audit']
]){
  console.log('Running',script,options||'');
  const result=spawnSync(process.execPath,[join(__dirname,script+'.cjs'),client],{env:{...env,...options},stdio:'inherit',timeout:180000});
  if(result.error)console.error(result.error);
  if(result.status!==0)process.exitCode=1;
}
