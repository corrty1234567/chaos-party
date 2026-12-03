import { staged,choose,shuffle,range,pick,asRecords,label,count } from './common.js';
const effects=['+30 分','−20 分','交換分數','額外開箱','護盾護體','+55 分'];
export default staged('boxes',{
  steps:4,
  init(ctx,s) { return { extras:asRecords(s.ids,()=>false),shield:asRecords(s.ids,()=>false),pending:new Set(s.ids.filter(id=>ctx.hasEffect?.(id,'reroll'))) }; },
  open(s) { s.effects=shuffle(effects); },
  view(s,id) {
    return {prompt:'選一個秘密盲盒',hint:`第 ${s.stage+1}/4 局 · 撞箱時隨機一人獲得效果，其餘各得 5 分。`,badges:[`虛擬分數 ${s.scores[id]??'—'}`,...(s.shield[id]?['護盾生效']:[]),...(s.extras[id]?['本局額外開箱']:[])],control:choose(range(6).map(i=>[i,`🎁 箱子 ${i+1}`]))};
  },
  resolve(s,ctx) {
    const extra=new Set([...s.answers.keys()].filter(id=>s.extras[id]));
    const apply=(id,e,depth=0)=>{
      if (s.pending.delete(id)) e=pick(effects.filter(x=>x!==e));
      if (e==='+30 分' || e==='+55 分') s.scores[id]+=Number(e.slice(1,3));
      if (e==='−20 分') {
        if (s.shield[id]) s.shield[id]=false;
        else { s.scores[id]-=20; count(s,id,'negative'); }
      }
      if (e==='交換分數') {
        const targets=s.ids.filter(p=>p!==id && s.active.has(p));
        if (targets.length) {
          const other=pick(targets);
          if (s.shield[other]) s.shield[other]=false;
          else if (!ctx.blockSwap?.(id) && !ctx.blockSwap?.(other)) [s.scores[id],s.scores[other]]=[s.scores[other],s.scores[id]];
        }
      }
      if (e==='額外開箱') {
        if (s.stage<3) s.extras[id]=true;
        else if (depth===0) apply(id,pick(effects.filter(x=>x!==e)),1);
      }
      if (e==='護盾護體') s.shield[id]=true;
      s.notes.push(`${label(ctx,id)}：${e}。`);
    };
    for (const id of extra) s.extras[id]=false;
    for (const box of range(6)) {
      const players=[...s.answers].filter(([,choice])=>choice===box).map(([id])=>id);
      if (!players.length) continue;
      const winner=pick(players);
      apply(winner,s.effects[box]);
      for (const id of players.filter(id=>id!==winner)) s.scores[id]+=5;
    }
    for (const id of extra) apply(id,pick(effects));
  }
});
