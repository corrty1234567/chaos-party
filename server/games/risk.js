import { staged,choose,asRecords,int,difficulty,label,count } from './common.js';
export default staged('risk',{
  steps:5,
  init(ctx,s) { return { saved:asRecords(s.ids,()=>0), bags:asRecords(s.ids,()=>0), live:new Set(s.ids), chances:[12,21,30,42,52].map(x=>x+difficulty(ctx)*5) }; },
  ids:s=>[...s.live],
  view(s,id) {
    return {prompt:'帶著寶藏回頭，或繼續深入？',hint:`第 ${s.stage+1}/5 步 · 陷阱機率 ${s.chances[s.stage]}% · 成功增加 ${(s.stage+1)*12} 分。最後一步生還則自動保存。`,badges:[`未保存 ${s.bags[id]??'—'} 分`,`已保存 ${s.saved[id]??'—'} 分`],control:s.live.has(id)?choose([['forward','🧗 繼續前進'],['bank','🔒 保存並退出']]):undefined};
  },
  bot(s,id) { if (s.live.has(id)) return int(0,100)<s.chances[s.stage]-4?'bank':'forward'; },
  resolve(s,ctx) {
    const trap=int(1,100)<=s.chances[s.stage];
    for (const id of [...s.live]) {
      const action=s.answers.get(id);
      if (!action) {
        s.bags[id]=0; s.live.delete(id);
      } else if (action==='forward' && trap) {
        s.bags[id]=0; s.live.delete(id); count(s,id,'negative');
        s.notes.push(`${label(ctx,id)} 遭遇陷阱。`);
      } else if (action==='forward') {
        s.bags[id]+=(s.stage+1)*12;
      }
      if (action!=='forward' || s.stage===4) {
        s.saved[id]+=s.bags[id]; s.bags[id]=0; s.live.delete(id);
      }
      s.scores[id]=s.saved[id];
    }
    if (!s.live.size) s.done=true;
  }
});
