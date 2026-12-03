import { staged,choose } from './common.js';
export default staged('minority',{
  early:true,
  view:()=>({prompt:'你會站哪一邊？',hint:'人越少的一邊越有利。',control:choose([['A','A 方'],['B','B 方']])}),
  resolve(s) {
    const a=[...s.answers.values()].filter(x=>x==='A').length;
    const b=s.answers.size-a;
    s.noPoints=a===0 || b===0;
    for (const [id,value] of s.answers) s.scores[id]=s.noPoints?0:Number(a===b || (a<b)===(value==='A'));
    s.notes.push(`A 方 ${a} 人、B 方 ${b} 人。${s.noPoints?'所有有效答案都在同一邊，本輪無人得分。':a===b?'雙方平手。':a<b?'A 方獲勝。':'B 方獲勝。'}`);
  }
});
