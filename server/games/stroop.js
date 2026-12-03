import { int,range,difficulty } from './common.js';
import { quiz } from './quizzes.js';
import { choose } from './common.js';
const names=['紅色','藍色','綠色','黃色','紫色','橘色'];
const colors=['#ff626e','#75a4ff','#67eaab','#ffe575','#ca84ff','#ffab75'];
export default quiz('stroop',{
  total:9,penalty:-330,accelerate:true,
  question(ctx,i) {
    const size=Math.min(6,3+difficulty(ctx)+Math.floor(i/3));
    const word=int(0,size-1), ink=(word+int(1,size-1))%size, match=Boolean(int(0,1));
    return {word,ink,size,match,answer:match?word:ink};
  },
  questionView(q) {
    return {prompt:q.match?'選擇文字的意思':'選擇文字的墨色',stimulus:names[q.word],ink:colors[q.ink],inkLabel:names[q.ink],control:choose(range(q.size).map(i=>[i,names[i]]))};
  }
});
