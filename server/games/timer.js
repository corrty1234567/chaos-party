import { live,choose,int,difficulty,label,count } from './common.js';
export default live('timer',{
  init(ctx) {
    const seconds=ctx.difficulty==='normal' ? 10 : difficulty(ctx)===0?int(6,8):int(9,12);
    return {seconds, errors:{}, botAt:{}};
  },
  view(s,id) {
    return {prompt:`數到 ${s.seconds} 秒！`,hint:s.errors[id]===undefined?'計時已開始，憑感覺按下按鈕。':`已記錄。你的誤差為 ${(s.errors[id]/1000).toFixed(3)} 秒。`,hideTimer:true,locked:s.errors[id]!==undefined,control:choose([['tap','⏱ 就是現在']])};
  },
  input(s,id,value,ctx,adjusted) {
    if (s.errors[id]!==undefined) return false;
    const elapsed=Math.max(0,adjusted-s.start);
    s.errors[id]=Math.abs(elapsed-s.seconds*1000);
    s.scores[id]=-s.errors[id];
    count(s,id,'timer',1/(1+s.errors[id]));
    return true;
  },
  bot(s,id) {
    s.botAt[id] ??= s.start+s.seconds*1000+int(-950,1350);
    if (s.now>=s.botAt[id] && s.errors[id]===undefined) return 'tap';
  },
  tick(s,ctx) {
    if (s.active.size===s.ids.length && s.now-s.start>=1500) {
      this.finish(s,ctx);
      s.done=true;
      return true;
    }
  },
  finish(s,ctx) {
    for (const [id,error] of Object.entries(s.errors)) s.notes.push(`${label(ctx,id)} 的誤差為 ${(error/1000).toFixed(3)} 秒。`);
  }
});
