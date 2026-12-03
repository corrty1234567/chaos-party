import { live,grid,range,shuffle,move,moves,neighbors,pick,asRecords } from './common.js';
const powers=['⚡','🛡','✦'];
export default live('territory',{
  init(ctx,s) {
    const size=Math.max(5,Math.ceil(Math.sqrt(s.ids.length*5)));
    const order=shuffle(range(size*size));
    const positions=Object.fromEntries(s.ids.map((id,i)=>[id,order[i]]));
    const control=Object.fromEntries(s.ids.map(id=>[positions[id],id]));
    const items=Object.fromEntries(order.slice(s.ids.length,s.ids.length+Math.floor(size*size/5)).map((cell,i)=>[cell,powers[i%3]]));
    return {size,positions,control,items,last:{},buffs:asRecords(s.ids,()=>({shield:0,boost:0}))};
  },
  view(s,id,ctx) {
    const people=Object.fromEntries(ctx.players.map(p=>[p.id,p]));
    const cells=range(s.size*s.size).map(i=>{
      const owner=people[s.control[i]];
      const at=s.ids.filter(p=>s.positions[p]===i).map(p=>p===id?'◎':people[p].avatar);
      return {text:at.join('')||s.items[i]||'',color:owner?.color,tone:owner?.id===id?'owned':''};
    });
    return {prompt:'佔住最多的地板',hint:'⚡ 加速、🛡 保護領地、✦ 向四周擴張。',badges:[`你的領地 ${Object.values(s.control).filter(p=>p===id).length} 格`],board:grid(s.size,cells),control:{type:'move',options:moves.filter(([d])=>d!=='stay')}};
  },
  input(s,id,value) {
    const buff=s.buffs[id];
    if (s.now-(s.last[id]??0)<(buff.boost>s.now?135:265)) return false;
    const target=move(s.positions[id],value,s.size);
    if (target===s.positions[id]) return false;
    s.last[id]=s.now;
    s.positions[id]=target;
    function claim(cell) { if (!(s.buffs[s.control[cell]]?.shield>s.now) || s.control[cell]===id) s.control[cell]=id; }
    claim(target);
    const power=s.items[target];
    if (power==='⚡') buff.boost=s.now+3200;
    if (power==='🛡') buff.shield=s.now+4000;
    if (power==='✦') neighbors(target,s.size).forEach(claim);
    delete s.items[target];
    return true;
  },
  bot(s,id) {
    const options=moves.filter(([d])=>move(s.positions[id],d,s.size)!==s.positions[id]);
    const unclaimed=options.filter(([d])=>s.control[move(s.positions[id],d,s.size)]!==id);
    return pick(unclaimed.length?unclaimed:options)[0];
  },
  finish(s) { for (const id of s.ids) s.scores[id]=Object.values(s.control).filter(p=>p===id).length; }
});
