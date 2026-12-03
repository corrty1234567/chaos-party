import { live,asRecords,range,int,pick } from './common.js';

export function quiz(id, rules) {
  return live(id,{
    init(ctx,s) {
      const total=rules.total;
      const weights=range(total).map(i=>rules.accelerate?1.25-.5*i/(total-1):1);
      const unit=(s.end-s.start)/weights.reduce((sum,weight)=>sum+weight,0);
      let elapsed=0;
      const deadlines=weights.map(weight=>s.start+Math.round(elapsed+=unit*weight));
      return { questions:range(total).map(i=>rules.question(ctx,i)), deadlines, total, answered:new Set(), times:asRecords(s.ids,()=>0), correct:asRecords(s.ids,()=>0), feedback:{},stageStart:s.start };
    },
    view(s,id,ctx) {
      const view=rules.questionView(s.questions[s.stage],s,ctx);
      return {...view, locked:s.answered.has(id), feedback:s.feedback[id],deadline:s.deadlines[s.stage], badges:[`第 ${s.stage+1} / ${s.total} 題`,`答對 ${s.correct[id] ?? '—'} 題`,...(view.badges??[])] };
    },
    input(s,id,value,ctx,adjusted) {
      if (s.answered.has(id)||s.now>=s.deadlines[s.stage]) return false;
      const question=s.questions[s.stage];
      const elapsed=Math.max(0,adjusted-s.stageStart-(question.wait??0));
      const correct=question.answer===value;
      s.answered.add(id);
      s.feedback[id]={id:s.stage,tone:correct?'correct':'wrong',text:correct?'答對！稍等下一題。':'這題答錯了。下一題再追回來！'};
      if (correct) { s.correct[id]++; s.times[id]+=elapsed; }
      s.scores[id]+=correct?1000-elapsed/100:rules.penalty??0;
      return true;
    },
    tick(s,ctx,now) {
      const next=s.deadlines.findIndex(deadline=>now<deadline);
      const stage=next===-1?s.total-1:next;
      if (stage!==s.stage) {
        s.stage=stage;
        s.stageStart=s.deadlines[stage-1]??s.start;
        s.answered.clear();
        s.feedback={};
        s.flag=false;
        return true;
      }
      if (s.questions[stage].wait && !s.flag && now-s.stageStart>=s.questions[stage].wait) {
        s.flag=true;
        return true;
      }
      return false;
    },
    bot(s,id,ctx) {
      if (s.answered.has(id)) return;
      const question=s.questions[s.stage];
      const view=rules.questionView(question,s,ctx);
      if (!view.control) return;
      return int(0,4)>0 ? question.answer : pick(view.control.options)[0];
    },
    finish(s) {
      for (const id of s.ids) {
        if (rules.prioritizeCorrect) s.scores[id]=s.correct[id]*1e6-s.times[id];
        rules.stat?.(s,id);
      }
      s.notes.push(`最高答對 ${Math.max(...Object.values(s.correct))} 題，共 ${s.total} 題。`);
    }
  });
}
