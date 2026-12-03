import { staged,choose,int,label,count } from './common.js';
const wheels={
  low:[['低風險','80% +12、20% +0'],[[80,12],[20,0]]],
  mid:[['中風險','55% +28、30% +5、15% −18'],[[55,28],[30,5],[15,-18]]],
  high:[['高風險','24% +80、26% +15、50% −20'],[[24,80],[26,15],[50,-20]]]
};
export default staged('roulette',{
  steps:4,
  init:()=>({feedback:{}}),
  view(s,id) {
    const options=Object.entries(wheels);
    return {prompt:'這次要轉哪個輪盤？',hint:`第 ${s.stage+1}/4 局 · 只使用虛擬分數`,badges:[`輪盤分數 ${s.scores[id]??'—'}`],
      feedback:s.feedback[id],control:{...choose(options.map(([key,[[name]]])=>[key,name])),
        tones:['#88daa0','#ffc96c','#f49fb1'],optionNotes:Object.fromEntries(options.map(([key,[[,odds]]])=>[key,odds]))}};
  },
  resolve(s,ctx) {
    for (const [id,wheel] of s.answers) {
      let roll=int(1,100);
      const result=wheels[wheel][1].find(([percent])=>{roll-=percent;return roll<=0;})[1];
      s.scores[id]+=result;
      if (result<0) count(s,id,'negative');
      s.feedback[id]={id:s.stage,tone:result>=60?'combo':result>0?'correct':result<0?'wrong':'received',text:`上次輪盤開出 ${result>0?'+':''}${result} 分。`};
      s.notes.push(`${label(ctx,id)}：${result>0?'+':''}${result} 分。`);
    }
  }
});
