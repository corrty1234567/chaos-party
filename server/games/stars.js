import { asRecords, count, difficulty, grid, int, label, live, pick, range, shuffle } from './common.js';

function createWave(size,players,stage,level) {
  const order=shuffle(range(size*size));
  const count=Math.min(size*size-3,Math.max(4,players));
  const tiles=Array(size*size).fill('');
  tiles[order[0]]='gold';
  for (const i of order.slice(1,count)) tiles[i]=stage%4===3?'gold':'star';
  for (const i of order.slice(count,count+1+level)) tiles[i]='trap';
  return tiles;
}

const value={gold:3,star:1,trap:-1};
const display={gold:'★',star:'✦',trap:'✕'};

export default live('stars',{
  init(ctx,s) {
    const size=s.ids.length>8?5:4;
    return {size,waveMs:Math.max(1,Math.min(1700,Math.floor((s.end-s.start)/8))),tiles:createWave(size,s.ids.length,0,difficulty(ctx)),
      combos:asRecords(s.ids,()=>0),best:asRecords(s.ids,()=>0),hits:asRecords(s.ids,()=>0),last:{},feedback:{}};
  },
  view(s,id) {
    return {
      prompt:s.stage%4===3?'金星雨！':'搶先點下發亮的星星',
      hint:'★ 金星 +3　✦ 藍星 +1　✕ 陷阱 −1。連搶三顆再加 2 分。',
      badges:[`星星分數 ${s.scores[id]??'—'}`,`連擊 ${s.combos[id]??'—'}`],
      board:grid(s.size,s.tiles.map(tile=>({text:display[tile],tone:tile,caption:tile==='gold'?'金星':tile==='star'?'藍星':tile==='trap'?'陷阱':undefined}))),
      feedback:s.feedback[id],
      control:{type:'grid',options:s.tiles.flatMap((tile,i)=>tile?[[i,display[tile]]]:[])}
    };
  },
  input(s,id,i) {
    if (s.now-(s.last[id]??-Infinity)<150) return false;
    s.last[id]=s.now;
    const tile=s.tiles[i];
    s.tiles[i]='';
    if (tile==='trap') {
      s.scores[id]=Math.max(0,s.scores[id]-1);
      s.combos[id]=0;
      count(s,id,'negative');
      s.feedback[id]={id:s.now,tone:'wrong',text:'踩到陷阱 −1'};
    } else {
      s.hits[id]++;
      s.combos[id]++;
      s.best[id]=Math.max(s.best[id],s.combos[id]);
      const bonus=s.combos[id]%3===0?2:0;
      s.scores[id]+=value[tile]+bonus;
      s.feedback[id]={id:s.now,tone:bonus?'combo':'correct',text:bonus?`連擊獎勵 +${value[tile]+bonus}`:`搶到${tile==='gold'?'金星':'藍星'} +${value[tile]}`};
    }
    return true;
  },
  tick(s,ctx,now) {
    const stage=Math.floor((now-s.start)/s.waveMs);
    if (stage===s.stage || now>=s.end) return false;
    s.stage=stage;
    s.tiles=createWave(s.size,s.ids.length,stage,difficulty(ctx));
    return true;
  },
  bot(s) {
    const available=s.tiles.flatMap((tile,i)=>tile&&tile!=='trap'?[i]:[]);
    if (available.length && int(0,5)!==0) return pick(available);
  },
  finish(s,ctx) {
    for (const id of s.ids.filter(id=>s.hits[id]>0)) {
      s.notes.push(`${label(ctx,id)} 搶到 ${s.hits[id]} 顆星，最高連擊 ${s.best[id]}。`);
    }
  }
});
