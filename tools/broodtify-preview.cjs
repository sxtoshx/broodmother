/* Local-only preview, no dependencies. Run from the repo: node tools/broodtify-preview.cjs */
const http = require('node:http');
const fs = require('node:fs/promises');
const {createReadStream} = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'..');
const port = Number(process.env.BT_PORT||8413);
const type = {'.mp3':'audio/mpeg','.wav':'audio/wav','.mp4':'video/mp4','.ogg':'audio/ogg','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'};
const csp = "connect-src 'self'; script-src 'self' 'unsafe-inline'; frame-src 'self'";
let latestCatalog, fetchedAt = 0;
async function catalog() {
  if (latestCatalog && Date.now()-fetchedAt<30000) return latestCatalog;
  const src = await fs.readFile(path.join(root,'js','photos.js'),'utf8');
  const service = src.match(/SUPABASE_URL\s*=\s*'(https:\/\/[a-z0-9]+\.supabase\.co)'/)?.[1];
  const key = src.match(/SUPABASE_KEY\s*=\s*'([A-Za-z0-9_.-]+)'/)?.[1];
  if (!service || !key || /^(sb_secret_)/.test(key)) throw Error('Public catalog config missing');
  if (!key.startsWith('sb_publishable_')) {
    const body = JSON.parse(Buffer.from(key.split('.')[1]||'', 'base64url'));
    if (body.role !== 'anon') throw Error('Expected anon key');
  }
  const endpoint = new URL('/rest/v1/music_tracks', service);
  endpoint.search = new URLSearchParams({select:'id,title,path,created_at',order:'created_at.desc,id.desc',limit:'1000'});
  const response = await fetch(endpoint,{method:'GET',headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(14000)});
  if (!response.ok) throw Error('Catalog unavailable');
  const rows=await response.json();
  if (!Array.isArray(rows)) throw Error('Bad catalog');
  fetchedAt=Date.now(); latestCatalog=rows; return rows;
}

http.createServer(async(req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const url=new URL(req.url,'http://127.0.0.1');
    if(url.pathname==='/__bt_public_catalog'){
      try {
        const payload=JSON.stringify(await catalog());
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
        res.end(req.method==='HEAD'?undefined:payload);
      }catch(_){res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"public catalog unavailable"}');}
      return;
    }
    const parts=decodeURIComponent(url.pathname).split('/').filter(Boolean);
    if(parts.some(part=>part.startsWith('.')||part.includes('\\'))){res.writeHead(403);res.end();return;}
    let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
    let st=await fs.stat(file);
    if(st.isDirectory()){file=path.join(file,'index.html');st=await fs.stat(file);}
    const header={'Content-Type':type[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','Content-Security-Policy':csp};
    if(file===path.join(root,'index.html')){
      const data=(await fs.readFile(file,'utf8')).replace('</head>','<script src="/tools/broodtify-preview.js"></script>\n</head>');
      res.writeHead(200,{...header,'Content-Length':Buffer.byteLength(data)});res.end(req.method==='HEAD'?undefined:data);return;
    }
    const match=(req.headers.range||'').match(/^bytes=(\d+)-(\d*)$/);
    if(st.size===0){res.writeHead(200,{...header,'Content-Length':0});res.end();return;}
    const start=match?Number(match[1]):0, end=match&&match[2]?Math.min(st.size-1,Number(match[2])):st.size-1;
    if(start>end){res.writeHead(416,{...header,'Content-Range':'bytes */'+st.size});res.end();return;}
    const contentRange=match?{'Content-Range':'bytes '+start+'-'+end+'/'+st.size}:{};
    res.writeHead(match?206:200,{...header,...contentRange,'Accept-Ranges':'bytes','Content-Length':end-start+1});
    if(req.method==='HEAD'){res.end();return;}
    const stream=createReadStream(file,{start,end});stream.on('error',()=>res.destroy());stream.pipe(res);
  }catch(_){if(!res.headersSent)res.writeHead(404);res.end();}
}).listen(port,'127.0.0.1',()=>console.log('BROODTIFY demo (только чтение публичного каталога): http://127.0.0.1:'+port+'/#broodtify'));
