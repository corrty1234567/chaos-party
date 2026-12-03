import { staged,grid,range,shuffle,move,moves,pick,label,difficulty } from './common.js';
export default staged('floor',{
  steps:6,
  init(ctx,s) {
    const size=Math.max(4,Math.ceil(Math.sqrt(s.ids.length*3))+1-difficulty(ctx));
    const start=shuffle(range(size*size));
    return {size,positions:Object.fromEntries(s.ids.map((id,i)=>[id,start[i]])),holes:new Set(),alive:new Set(s.ids),targets:start};
  },
  ids:s=>[...s.alive],
  open(s) { s.targets=range(s.size*s.size).filter(i=>!s.holes.has(i)); },
  view(s,id,ctx) {
    const cells=range(s.size*s.size).map(i=>{
      const at=[...s.alive].filter(p=>s.positions[p]===i);
      return {text:s.holes.has(i)?'✕':at.map(p=>p===id?'◎':ctx.players.find(x=>x.id===p)?.avatar).join(''),tone:s.holes.has(i)?'dead':at.includes(id)?'lime':''};
    });
    return {prompt:'哪一塊地板會消失？',hint:`第 ${s.stage+1}/6 步 · ◎ 是你。請先選方向，再選要摧毀的地板。`,board:grid(s.size,cells),control:s.alive.has(id)?{type:'floor',targets:s.targets,directions:moves}:undefined};
  },
  bot(s,id) {
    if (!s.alive.has(id)) return;
    const safe=moves.filter(([d])=>!s.holes.has(move(s.positions[id],d,s.size)));
    const targets=s.targets.filter(i=>i!==s.positions[id]);
    return {direction:pick(safe)[0],target:pick(targets.length?targets:s.targets)};
  },
  resolve(s,ctx) {
    for (const [id,value] of s.answers) s.positions[id]=move(s.positions[id],value.direction,s.size);
    for (const value of s.answers.values()) s.holes.add(value.target);
    for (const id of [...s.alive]) {
      s.scores[id]=s.stage+1;
      if (!s.answers.has(id) || s.holes.has(s.positions[id])) {
        s.alive.delete(id);
        s.notes.push(`${label(ctx,id)} 在第 ${s.stage+1} 步淘汰。`);
      }
    }
    if (s.alive.size<=1 || s.stage===5) {
      for (const id of s.alive) s.scores[id]++;
      s.done=true;
    }
  }
});
