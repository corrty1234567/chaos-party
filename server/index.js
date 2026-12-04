import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, extname, resolve, sep } from 'node:path';
import { randomBytes } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { Rooms } from './rooms.js';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'../public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.ico':'image/x-icon'};
const typeOf=name=>mime[extname(name)]||'application/octet-stream';

async function serve(request,response) {
  const reply=(status,body,type='text/plain; charset=utf-8',cache='no-store')=>{
    response.writeHead(status,{'Content-Type':type,'Cache-Control':cache,'X-Content-Type-Options':'nosniff'});
    response.end(request.method==='HEAD'?undefined:body);
  };
  if (!['GET','HEAD'].includes(request.method)) return reply(405,'Method Not Allowed');
  try {
    const url=new URL(request.url,'http://localhost');
    if (url.pathname==='/health') return reply(200,'{"ok":true}','application/json');
    const name=url.pathname==='/'?'index.html':decodeURIComponent(url.pathname.slice(1));
    const file=resolve(root,name);
    if (!file.startsWith(root+sep) || !mime[extname(file)]) return reply(404,'Not Found');
    const content=await readFile(file);
    return reply(200,content,typeOf(file),['.png','.webp','.jpg'].includes(extname(file))?'public, max-age=86400':'no-cache');
  } catch {
    return reply(404,'Not Found');
  }
}

export function createPartyServer(options={}) {
  const origins = (options.origins??process.env.ALLOWED_ORIGINS??'').split(',').map(value=>value.trim()).filter(Boolean);
  let lastArenaUpdate,lastArenaMessage;
  const roomEngine=new Rooms({...options,send(socket,data) {
    if (socket.readyState!==WebSocket.OPEN) return;
    if (socket.bufferedAmount>512*1024) return socket.terminate();
    if (data.type!=='arena') return socket.send(JSON.stringify(data));
    if (socket.bufferedAmount>32*1024) return;
    if (lastArenaUpdate!==data) {
      lastArenaUpdate=data;
      lastArenaMessage=JSON.stringify(data);
    }
    socket.send(lastArenaMessage);
  },drop:socket=>socket.close(4001,'Session moved')});
  const server=createServer(serve);
  const sockets=new WebSocketServer({noServer:true,maxPayload:8*1024,perMessageDeflate:false});
  server.on('upgrade',(request,socket,head)=>{
    let allowed=false;
    try {
      const secure=request.socket.encrypted || request.headers['x-forwarded-proto']==='https';
      const ownOrigin=(secure?'https://':'http://')+request.headers.host;
      const origin=request.headers.origin;
      allowed=new URL(request.url,'http://localhost').pathname==='/ws'
        && (!origin || origin===ownOrigin || origins.includes(origin));
    } catch { /* malformed upgrade */ }
    if (!allowed) { socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); socket.destroy(); return; }
    sockets.handleUpgrade(request,socket,head,client=>sockets.emit('connection',client));
  });

  sockets.on('connection',socket=>{
    let allowance=34;
    let updated=Date.now();
    let entries=12;
    let pending=null;
    socket.pulse=()=>{
      if (pending && Date.now()-pending.at>10000) {socket.terminate();return;}
      if (pending) return;
      const key=randomBytes(6);
      pending={key,at:Date.now()};
      socket.ping(key);
    };
    socket.on('pong',key=>{
      if (!pending || !key.equals(pending.key)) return;
      roomEngine.heartbeat(socket,Date.now()-pending.at);
      pending=null;
    });
    socket.on('error',()=>socket.terminate());
    socket.on('close',()=>roomEngine.leaveSocket(socket));
    socket.on('message',(data,binary)=>{
      const now=Date.now();
      allowance=Math.min(34,allowance+(now-updated)*.032);
      updated=now;
      if (binary || allowance--<1) return;
      let message;
      try { message=JSON.parse(data.toString()); } catch { return; }
      if (!message || typeof message!=='object' || typeof message.type!=='string') return;
      if (['create','join','practice','resume'].includes(message.type)&&entries--<=0) return socket.close(1008,'Too many room attempts');
      roomEngine.receive(socket,message);
    });
  });
  const timer=setInterval(()=>roomEngine.tick(),options.tickRate??20);
  const ping=setInterval(()=>{for (const socket of sockets.clients) socket.pulse();},2000);
  timer.unref();
  ping.unref();
  server.on('close',()=>{clearInterval(timer);clearInterval(ping);});
  return {
    server,
    engine:roomEngine,
    close() {
      for (const socket of sockets.clients) socket.terminate();
      sockets.close();
      return new Promise((accept,reject)=>server.close(error=>error?reject(error):accept()));
    }
  };
}

if (process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href) {
  const party=createPartyServer();
  const port=Number(process.env.PORT??3000);
  const host=process.env.BIND_HOST??'0.0.0.0';
  party.server.listen(port,host,()=>console.log(`CHAOS PARTY · http://localhost:${party.server.address().port}`));
  const stop=()=>party.close().then(()=>process.exit(0));
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
}
