// Local / self-hosted server: serves public/ and routes /api/<name> to api/<name>.js.
// On Vercel the same api/ files run as serverless functions and this file is not used.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { env } from './lib/env.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const pub = path.join(root, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.mp3':'audio/mpeg' };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/[^a-z0-9-]/gi, '');
    const file = path.join(root, 'api', name + '.js');
    if (!fs.existsSync(file)) { res.statusCode = 404; return res.end('{"error":"not_found"}'); }
    try {
      req.query = Object.fromEntries(url.searchParams);
      const mod = await import(pathToFileURL(file).href);
      await mod.default(req, res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) { res.statusCode = 500; res.end('{"error":"server_error"}'); }
    }
    return;
  }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.statusCode=400;return res.end(); }
  if (['/prototype', '/prototype/', '/prototype/index.html'].includes(url.pathname)) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    fs.createReadStream(path.join(root, 'prototype', 'index.html')).pipe(res);
    return;
  }
  let file = path.resolve(pub, '.' + pathname);
  if (file !== pub && !file.startsWith(pub + path.sep)) { res.statusCode = 403; return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    if (path.extname(pathname)) {res.statusCode=404;return res.end();}
    file = path.join(pub, 'index.html');
  }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  if (file.endsWith('sw.js')) res.setHeader('Cache-Control', 'no-cache');
  const size=fs.statSync(file).size;
  let start=0, end=size-1;
  if(file.endsWith('.mp3')) {
    res.setHeader('Accept-Ranges','bytes');
    const range=req.headers.range;
    if(range){
      const match=/^bytes=(\d*)-(\d*)$/.exec(range);
      if(match && (match[1] || match[2])){
        start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
        end=match[1] && match[2]?Math.min(size-1,Number(match[2])):size-1;
      }
      if(!match || !(match[1] || match[2]) || start>end || start>=size){
        res.statusCode=416;res.setHeader('Content-Range','bytes */'+size);return res.end();
      }
      res.statusCode=206;res.setHeader('Content-Range','bytes '+start+'-'+end+'/'+size);
    }
  }
  res.setHeader('Content-Length',Math.max(0,end-start+1));
  if(req.method==='HEAD' || !size) return res.end();
  fs.createReadStream(file,{start,end}).on('error',()=>res.destroy()).pipe(res);
});
const port = +env('PORT', '3000');
server.listen(port, () => console.log(`Rooted running at http://localhost:${port}`));
