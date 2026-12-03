import { staged,choose,shuffle,asRecords,int,range,pick,count } from './common.js';
const colors=['粉紅','黃','紫','藍','綠','橘'];
const tones=['#ff80c5','#ffdf79','#b487ff','#71beff','#8ff2a3','#ffa477'];
const effects=['加 35 分','扣 22 分','從對手偷 20 分','防護罩，抵擋偷分及全體事件','觸發全體加 12 或扣 12 分','沒有作用'];
export default staged('buttons',{
  early:true,
  init(ctx,s) { return {effects:shuffle(effects), clues:asRecords(s.ids,()=>int(0,5))}; },
  view(s,id) {
    const clue=s.clues[id];
    return {prompt:'選一顆神秘按鈕',hint:clue===undefined?'所有人的效果將同時揭曉。':`只給你的情報：${colors[clue]}色會「${s.effects[clue]}」。`,control:{...choose(colors.map((c,i)=>[i,c+'色'])),tones}};
  },
  resolve(s,ctx) {
    const selected=asRecords([...s.answers.keys()],id=>effects.indexOf(s.effects[s.answers.get(id)]));
    const protections=new Set([...s.answers.keys()].filter(id=>selected[id]===3));
    const event=[...s.answers.keys()].some(id=>selected[id]===4)?pick([-12,12]):0;
    for (const id of s.answers.keys()) {
      const effect=selected[id];
      s.scores[id]+=(effect===0?35:effect===1?-22:0)+(protections.has(id)?0:event);
      if (effect===1 || (event<0 && !protections.has(id))) count(s,id,'negative');
      if (effect===2) {
        const targets=[...s.answers.keys()].filter(other=>other!==id && !protections.has(other));
        if (targets.length) {
          const target=pick(targets);
          s.scores[target]-=20;
          count(s,target,'negative');
          s.scores[id]+=20;
        }
      }
    }
    s.notes.push(...range(6).map(i=>`${colors[i]}色：${s.effects[i]}。`));
    if (event) s.notes.push(`全體事件：${event>0?'+':''}${event} 分。`);
  }
});
