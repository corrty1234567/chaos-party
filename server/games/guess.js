import { staged,number,label,int } from './common.js';
export default staged('guess',{
  early:true,
  view:()=>({prompt:'大家會選多大的數字？',hint:'最接近平均值 × 0.67 的人獲勝。',control:number(0,100,'輸入 0–100')}),
  bot:()=>int(12,65),
  resolve(s,ctx) {
    if (!s.answers.size) return;
    const average=[...s.answers.values()].reduce((sum,value)=>sum+value,0)/s.answers.size;
    const target=average*.67;
    s.notes.push(`平均值 ${average.toFixed(2)}，目標 ${target.toFixed(2)}。`);
    for (const [id,value] of s.answers) {
      s.scores[id]=-Math.round(Math.abs(value-target)*10000)/10000;
      s.notes.push(`${label(ctx,id)} 選擇 ${value}。`);
    }
  }
});
