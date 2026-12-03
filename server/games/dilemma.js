import { staged,choose,shuffle,label,count,int } from './common.js';
export default staged('dilemma',{
  steps:3,
  init:()=>({feedback:{}}),
  open(s) {
    const ring=[...s.ids];
    if (ring.length%2) ring.push('system');
    const order=shuffle(ring);
    s.pairs=[];
    for (let i=0;i<order.length;i+=2) s.pairs.push([order[i],order[i+1]]);
  },
  view(s,id,ctx) {
    const pair=s.pairs.find(pair=>pair.includes(id));
    return { prompt:'合作，還是背叛？', hint:pair ? `第 ${s.stage+1}/3 局 · 你的搭檔是 ${label(ctx,pair.find(other=>other!==id))}` : `第 ${s.stage+1}/3 局`,
      feedback:s.feedback[id],badges:[`配對總分 ${s.scores[id]??'—'}`],control:{...choose([['share','🤝 合作'],['betray','🗡️ 背叛']]),
        optionNotes:{share:'對方合作 +60，對方背叛 +0',betray:'對方合作 +100，對方背叛 +10'}} };
  },
  resolve(s,ctx) {
    for (const [id,other] of s.pairs) {
      const choices=[id,other].map(p=>p==='system'?(int(0,1)?'share':'betray'):s.answers.get(p) ?? 'betray');
      const payouts=choices[0]===choices[1] ? choices.map(x=>x==='share'?60:10) : choices.map(x=>x==='share'?0:100);
      [id,other].forEach((p,i)=>{
        if (!s.answers.has(p)) return;
        s.scores[p]+=payouts[i];
        const ally=i===0?other:id;
        const theirChoice=choices[1-i]==='share'?'合作':'背叛';
        s.feedback[p]={id:s.stage,tone:payouts[i]>10?'correct':'wrong',text:`${label(ctx,ally)} 選擇${theirChoice}，你拿到 ${payouts[i]} 分。`};
        if (payouts[i]===100) count(s,p,'betrayal');
      });
    }
    s.notes.push(`第 ${s.stage+1} 局完成 ${s.pairs.length} 組配對。`);
  }
});
