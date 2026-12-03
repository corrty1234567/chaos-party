import { int,range,pick,grid,difficulty } from './common.js';
import { quiz } from './quizzes.js';
const symbols=['●','▲','◆','★','■','⬟','✚','◈'];
export default quiz('shapes',{
  total:8,penalty:-360,
  question(ctx,i) {
    const size=i<3?3:4, answer=int(0,size*size-1), target=pick(symbols);
    const decoys=symbols.filter(s=>s!==target).slice(0,3+difficulty(ctx));
    return {size,answer,target,cells:range(size*size).map(j=>j===answer?target:pick(decoys))};
  },
  questionView(q) {
    return {prompt:`找到 ${q.target}`,hint:'其他形狀都是陷阱。',board:grid(q.size,q.cells.map(text=>({text}))),control:{type:'grid',options:q.cells.map((text,i)=>[i,text])}};
  }
});
