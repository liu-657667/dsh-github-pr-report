// The fixture drives the same browser entry point on macOS and Linux.
const {chromium}=require('playwright');
module.exports=async function launch(){
  if(process.env.SILKLETTER_CHROMIUM){
    return chromium.launch({executablePath:process.env.SILKLETTER_CHROMIUM,headless:true});
  }
  if(process.platform==='linux'&&process.env.SILKLETTER_SPARTICUZ==='1'){
    const sp=require('@sparticuz/chromium').default;
    return chromium.launch({executablePath:await sp.executablePath(),args:sp.args,headless:true});
  }
  return chromium.launch({headless:true});
};
