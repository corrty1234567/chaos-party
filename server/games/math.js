import { int,shuffle,pick,difficulty,count } from './common.js';
import { quiz } from './quizzes.js';
import { choose } from './common.js';
export default quiz('math',{
  total:10, prioritizeCorrect:true,
  question(ctx,i) {
    const level=difficulty(ctx);
    const a=int(2,8+level*6), b=int(2,7+level*3), c=int(2,5+level*2);
    const tasks=[
      [`${a} + ${b} × ${c} = ?`,a+b*c],
      [`${a}、${a+b}、${a+2*b}、${a+3*b}、？`,a+4*b],
      [`${b}x + ${c} = ${b*a+c}，x = ?`,a],
      [`有 ${a} 組搭檔，每組 ${b} 人。缺席 ${c} 人後還有多少人？`,a*b-c],
      [`◆ ▲ ● 重複排列，第 ${a+b+c} 個圖形的邊數？（圓形算 0）`,[0,4,3][(a+b+c)%3]],
      [pick(['分一分','平均分配'])+`：${a*b} 顆糖平均給 ${a} 人，每人幾顆？`,b]
    ];
    const [prompt,answer]=tasks[i%tasks.length];
    return {prompt,answer,options:shuffle([answer,answer+1,answer+int(2,5),answer-int(1,4)])};
  },
  questionView:q=>({prompt:q.prompt,control:choose(q.options.map(n=>[n,String(n)]))}),
  stat(s,id) { if (s.correct[id]) count(s,id,'math',s.scores[id]); }
});
