import { staged,number,int,pick,asRecords,label } from './common.js';
export default staged('auction',{
  steps:4,
  init(ctx,s) { return { purse:asRecords(s.ids,()=>100), loot:asRecords(s.ids,()=>0) }; },
  open(s) { s.value=int(15,64); s.treasure=['月光水晶','太空隕石','黃金手把','混亂王冠'][s.stage]; },
  view(s,id) { return { prompt:`${s.treasure} · 價值 ${s.value}`,hint:`第 ${s.stage+1}/4 件`, badges:[`籌碼 ${s.purse[id]??'—'}`,`收藏 ${s.loot[id]??'—'}`],control:number(0,s.purse[id]??0,'你的出價，0 表示跳過') }; },
  bot(s,id) { return Math.min(s.purse[id],int(0,s.value)); },
  resolve(s,ctx) {
    const highest=Math.max(0,...s.answers.values());
    if (!highest) { s.notes.push(`${s.treasure}流標。`); return; }
    const id=pick([...s.answers].filter(([,bid])=>bid===highest))[0];
    s.purse[id]-=highest;
    s.loot[id]+=s.value;
    s.scores[id]=s.purse[id]+s.loot[id]-100;
    s.notes.push(`${label(ctx,id)} 以 ${highest} 枚籌碼標得價值 ${s.value} 的${s.treasure}。`);
  }
});
