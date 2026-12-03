import { range,pick,choose,difficulty,int } from './common.js';
import { quiz } from './quizzes.js';
const symbols=['🍓','🍋','🍇','🥝','🍉','🍒'];
export default quiz('memory',{
  total:5, prioritizeCorrect:true,
  question(ctx,i) {
    const wait=2500-difficulty(ctx)*350;
    const sequence=range(2+i+difficulty(ctx)).map(()=>pick(symbols));
    const answer=sequence.join(' ');
    const options=new Set([answer]);
    while (options.size<4) {
      const fake=[...sequence];
      const j=int(0,fake.length-1);
      fake[j]=pick(symbols.filter(s=>s!==fake[j]));
      options.add(fake.join(' '));
    }
    return {answer,wait,options:[...options].sort()};
  },
  questionView(q,s) {
    const showing=s.now-s.stageStart<q.wait;
    return {prompt:showing?'記住這個順序':'還原剛才的順序',stimulus:showing?q.answer:undefined,control:showing?undefined:choose(q.options)};
  }
});
