// React 18 ships UMD files. React 19 needs a single browser bundle so
// ReactDOM and the DSH factory share one copy of React.
const fs=require('node:fs'),path=require('node:path');
const umd=(pkg)=>path.join(path.dirname(require.resolve(pkg)),'umd',pkg+'.development.js');
if(fs.existsSync(umd('react-dom'))){
  exports.react=fs.readFileSync(umd('react'));
  exports.dom=fs.readFileSync(umd('react-dom'));
}else{
  const {outputFiles}=require('esbuild').buildSync({
    stdin:{contents:"window.React=require('react');window.ReactDOM=require('react-dom/client');",resolveDir:path.dirname(require.resolve('react'))},
    bundle:true,platform:'browser',write:false,define:{'process.env.NODE_ENV':'"development"'}
  });
  exports.react=outputFiles[0].contents;
  exports.dom='';
}
exports.client=fs.readFileSync(process.argv[2]||path.join(__dirname,'../client/client.js'));
