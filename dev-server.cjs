const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const root=__dirname,port=Number(process.env.PORT)||8768;
http.createServer((request,response)=>{
  let name;
  try{name=decodeURIComponent(new URL(request.url,'http://localhost').pathname);}catch{response.writeHead(400).end();return;}
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.writeHead(404).end();return;}
  const ext=path.extname(file);
  response.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.md':'text/plain; charset=utf-8'})[ext]||'application/octet-stream');
  response.setHeader('Cache-Control','no-cache');
  fs.createReadStream(file).pipe(response);
}).listen(port,'127.0.0.1',()=>console.log(`Act II: http://127.0.0.1:${port}/?act=2`));
