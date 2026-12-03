import { grid,range,pick,int,difficulty } from './common.js';
import { quiz } from './quizzes.js';
const pairs=[['己','已'],['日','曰'],['○','◯'],['土','士'],['O','0'],['未','末'],['人','入']];
export default quiz('odd',{
  total:7, prioritizeCorrect:true,
  question(ctx,i) {
    const size=Math.min(8,3+Math.floor(i/2)+difficulty(ctx)), answer=int(0,size*size-1);
    const [similar,different]=pick(pairs);
    return {size,answer,cells:range(size*size).map(j=>j===answer?different:similar)};
  },
  questionView(q) {
    return {prompt:'哪一格長得不一樣？',board:grid(q.size,q.cells.map(text=>({text}))),control:{type:'grid',options:q.cells.map((text,i)=>[i,text])}};
  }
});
