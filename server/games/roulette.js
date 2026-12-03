import { staged,choose,int,label,count } from './common.js';
const wheels={
  low:[['低風險','80% +12、20% +0'],[[80,12],[20,0]]],
  mid:[['中風險','55% +28、30% +5、15% −18'],[[55,28],[30,5],[15,-18]]],
  high:[['高風險','24% +80、26% +15、50% −20'],[[24,80],[26,15],[50,-20]]]
};
export default staged('roulette',{
  steps:4,
  view(s,id) { return {prompt:'今天要賭多大？',hint:`第 ${s.stage+1}/4 局 · 只使用虛擬分數`,badges:[`遊戲內分數 ${s.scores[id]??'—'}`],control:choose(Object.entries(wheels).map(([id,[info]])=>[id,info.join(' | ')]))}; },
  resolve(s,ctx) {
    for (const [id,wheel] of s.answers) {
      let roll=int(1,100);
      const result=wheels[wheel][1].find(([percent])=>{roll-=percent;return roll<=0;})[1];
      s.scores[id]+=result;
      if (result<0) count(s,id,'negative');
      s.notes.push(`${label(ctx,id)}：${result>0?'+':''}${result} 分。`);
    }
  }
});
