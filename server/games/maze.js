import { live,grid,range,shuffle,move,moves,pick,asRecords,difficulty,int } from './common.js';
const directions=moves.filter(([key])=>key!=='stay');
const key=(a,b)=>Math.min(a,b)+':'+Math.max(a,b);

export function makeMaze(size) {
  const rows=Array.from({length:size},()=>Array(size).fill(false));
  const cells=rows.flat();
  const edges=new Set();
  const stack=[0];
  const seen=new Set(stack);
  const distance={0:0};
  cells[0]=true;
  while (stack.length) {
    const current=stack.at(-1);
    const next=shuffle(directions.map(([dir])=>move(move(current,dir,size),dir,size)).filter(n=>!seen.has(n) && n%size%2===0 && Math.floor(n/size)%2===0))[0];
    if (next===undefined || next===current) { stack.pop(); continue; }
    const middle=(current+next)/2;
    cells[middle]=cells[next]=true;
    edges.add(key(current,middle));
    edges.add(key(middle,next));
    distance[next]=distance[current]+2;
    distance[middle]=distance[current]+1;
    seen.add(next);
    stack.push(next);
  }
  const goal=Object.keys(distance).map(Number).sort((a,b)=>distance[b]-distance[a])[0];
  const route=[goal];
  while (route.at(-1)!==0) {
    const at=route.at(-1);
    route.push(directions.map(([dir])=>move(at,dir,size)).find(next=>edges.has(key(at,next)) && distance[next]===distance[at]-1));
  }
  const gate=route[Math.floor(route.length/2)];
  const portals=shuffle([...seen].filter(n=>n!==0 && n!==goal && n!==gate)).slice(0,2);
  const shortcuts={};
  const gaps=shuffle(range(cells.length).filter(c=>!cells[c]));
  for (const wall of gaps) {
    const [d1,,d2]=wall%2===0?directions: [directions[1],directions[0],directions[2]];
    const from=move(wall,d1[0],size), to=move(wall,d2[0],size);
    if (from===wall || to===wall || from===to || !cells[from] || !cells[to] || portals.includes(from) || from===gate || to===gate || shortcuts[from]) continue;
    shortcuts[from]={to,arrow:d2[1].slice(0,1)};
    if (Object.keys(shortcuts).length>=3) break;
  }
  return {size,cells,edges,route:route.reverse(),goal,gate,portals,shortcuts};
}

export default live('maze',{
  init(ctx,s) {
    const maze=makeMaze(7+2*difficulty(ctx));
    return {...maze,positions:asRecords(s.ids,()=>0),opened:new Set(),last:{},finished:new Set(),progress:asRecords(s.ids,()=>0)};
  },
  view(s,id) {
    const at=s.positions[id];
    const controls=[...directions];
    if (s.shortcuts[at]) controls.push(['oneway','單向捷徑 '+s.shortcuts[at].arrow]);
    if (s.portals.includes(at)) controls.push(['portal','傳送']);
    if (!s.opened.has(id) && directions.some(([d])=>s.gate===move(at,d,s.size))) controls.push(['switch','打開障礙']);
    const racerCells=at===undefined?Object.values(s.positions):[];
    const cells=s.cells.map((open,i)=>({text:i===at?'◎':i===s.goal?'🏁':racerCells.includes(i)?'●':i===s.gate?(s.opened.has(id)?'◇':'▣'):s.portals.includes(i)?'◉':s.shortcuts[i]?.arrow??'',tone:open?(i===at?'lime':'path'):'dead'}));
    return {prompt:'找出迷宮出口',hint:'◎ 你的所在位置 · ◉ 傳送門 · ▣ 靠近後可切換障礙 · 箭頭是單向捷徑',board:grid(s.size,cells),locked:s.finished.has(id),control:{type:'move',options:controls}};
  },
  input(s,id,val,ctx,adjusted) {
    if (s.finished.has(id) || s.now-(s.last[id]??0)<94) return false;
    const at=s.positions[id];
    if (val==='switch') { s.opened.add(id); s.last[id]=s.now; return true; }
    let next;
    if (val==='oneway') next=s.shortcuts[at].to;
    else if (val==='portal') next=s.portals.find(c=>c!==at);
    else {
      next=move(at,val,s.size);
      if (!s.edges.has(key(at,next))) return false;
    }
    if (next===s.gate && !s.opened.has(id)) return false;
    s.positions[id]=next;
    s.last[id]=s.now;
    s.progress[id]=Math.max(s.progress[id],s.route.indexOf(next));
    s.scores[id]=s.progress[id];
    if (next===s.goal) { s.finished.add(id); s.scores[id]=1e6-Math.max(0,adjusted-s.start); }
    return true;
  },
  bot(s,id) {
    if (s.finished.has(id) || int(0,4)===0) return;
    const at=s.positions[id];
    const next=s.route[s.route.indexOf(at)+1];
    return next===s.gate && !s.opened.has(id)?'switch':directions.find(([dir])=>move(at,dir,s.size)===next)?.[0];
  },
  tick(s) { if (s.finished.size===s.ids.length) { s.done=true; return true; } },
  finish(s) { s.notes.push(`${s.finished.size} 人成功抵達出口。`); }
});
