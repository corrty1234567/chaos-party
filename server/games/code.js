import { live,answerText,asRecords,int,range,difficulty } from './common.js';
export function matches(secret,guess) {
  const exact=range(secret.length).filter(i=>secret[i]===guess[i]).length;
  const any=range(10).reduce((sum,digit)=>sum+Math.min(secret.split(String(digit)).length-1,guess.split(String(digit)).length-1),0);
  return [exact,any-exact];
}
export default live('code',{
  init(ctx,s) {
    const len=3+difficulty(ctx);
    return {len,secret:range(len).map(()=>int(0,difficulty(ctx)===0?4:9)).join(''),guesses:asRecords(s.ids,()=>[]),solved:new Set(),last:{}};
  },
  view(s,id) {
    const history=s.guesses[id]??[];
    return {prompt:`破解 ${s.len} 位數字密碼`,hint:`允許重複與前導 0${s.len===3?'，每碼為 0–4':''}。A = 正確位置，B = 正確數字但位置錯誤。`,history,locked:s.solved.has(id),control:answerText('輸入你的猜測',s.len,(s.len===3?'^[0-4]{':'^[0-9]{')+s.len+'}$')};
  },
  input(s,id,value,ctx,adjusted) {
    if (s.solved.has(id) || s.now-(s.last[id]??0)<350 || s.guesses[id].some(line=>line.startsWith(value+' ·'))) return false;
    s.last[id]=s.now;
    const [a,b]=matches(s.secret,value);
    s.guesses[id].push(`${value} · ${a}A ${b}B`);
    s.scores[id]=Math.max(s.scores[id],10*a+b);
    if (a===s.len) { s.solved.add(id); s.scores[id]=1e6-Math.max(0,adjusted-s.start); }
    return true;
  },
  bot(s,id) {
    if (s.solved.has(id)) return;
    const guess=range(s.len).map(()=>int(0,s.len===3?4:9)).join('');
    return s.guesses[id].length>8 && int(0,9)===0?s.secret:guess;
  },
  tick(s) {
    if (s.solved.size===s.ids.length) { s.done=true; s.notes.push(`密碼：${s.secret}`); return true; }
  },
  finish(s) { s.notes.push(`密碼：${s.secret}`); }
});
