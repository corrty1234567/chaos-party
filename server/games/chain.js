import { live,answerText,shuffle,asRecords,int,label,count,difficulty } from './common.js';
const rules=[
  ['包含 7 時輸入 ★',n=>String(n).includes('7'),'★'],
  ['3 的倍數要輸入 !',n=>n%3===0,'!'],
  ['包含重複數字時輸入 #',n=>new Set(String(n)).size<String(n).length,'#'],
  ['5 的倍數要輸入 *',n=>n%5===0,'*']
];
const expected=s=>s.rule[1](s.number)?s.rule[2]:String(s.number);
function go(s,ctx,passed,reason) {
  const id=s.current;
  if (passed) s.right[id]++;
  else { s.lives[id]--; count(s,id,'negative'); s.notes.push(`${label(ctx,id)}${reason}，正解是 ${expected(s)}。`); }
  if (s.ids.filter(i=>s.lives[i]>0).length<=1) { finalize(s); s.done=true; return; }
  do { s.turn=(s.turn+1)%s.order.length; } while (!s.lives[s.order[s.turn]]);
  s.current=s.order[s.turn];
  s.number++;
  s.stage++;
  s.turnEnd=Math.min(s.end,s.now+s.turnTime);
}
function finalize(s) {
  for (const id of s.ids) s.scores[id]=s.lives[id]*1000+s.right[id]*10-s.turnTimeUsed[id]/1e6;
}
export default live('chain',{
  init(ctx,s) {
    const order=shuffle(s.ids);
    const turnTime=Math.round(Math.min(4300,(s.end-s.start)/Math.max(6,s.ids.length+3))-difficulty(ctx)*120);
    return {order,rule:rules[int(0,rules.length-1)],turn:0,current:order[0],turnTime,turnEnd:s.start+turnTime,number:int(9,24),lives:asRecords(s.ids,()=>2),right:asRecords(s.ids,()=>0),turnTimeUsed:asRecords(s.ids,()=>0)};
  },
  view(s,id,ctx) {
    return {prompt:id===s.current?`輪到你：回覆 ${s.number}`:`輪到 ${label(ctx,s.current)}：回覆 ${s.number}`,hint:s.rule[0],deadline:s.turnEnd,badges:s.ids.map(p=>`${label(ctx,p)} · ${'♥'.repeat(s.lives[p])||'淘汰'}`),control:id===s.current?answerText('輸入數字或指定符號',5):undefined};
  },
  input(s,id,value,ctx,adjusted) {
    if (id!==s.current || s.now>=s.turnEnd) return false;
    s.turnTimeUsed[id]+=Math.max(0,adjusted-(s.turnEnd-s.turnTime));
    const correct=value.trim()===expected(s);
    go(s,ctx,correct,'答錯');
    return true;
  },
  bot(s,id) { if (s.current===id && s.turnEnd-s.now<s.turnTime*.6) return int(0,5)===0?String(s.number+1):expected(s); },
  tick(s,ctx,now) {
    if (now>=s.turnEnd && now<s.end) { go(s,ctx,false,'逾時'); return true; }
  },
  finish:finalize
});
