import { asRecords, choose, difficulty, int, label, pick, range, shuffle, staged } from './common.js';

const fruit=[['🍓','草莓'],['🍋','檸檬'],['🫐','藍莓']];
const recipes=[
  {name:'莓果派',ingredients:[0,2], points:7},
  {name:'檸檬塔',ingredients:[1,1], points:6},
  {name:'冰沙三重奏',ingredients:[0,1,2], points:10},
  {name:'草莓奶昔',ingredients:[0,0], points:6},
  {name:'藍莓鬆餅',ingredients:[2,2], points:6},
  {name:'檸檬果凍',ingredients:[1,2], points:7},
  {name:'水果聖代',ingredients:[0,1], points:8}
];
const cost=ingredients=>range(fruit.length).map(i=>ingredients.filter(f=>f===i).length);
const enough=(basket,recipe)=>cost(recipe.ingredients).every((qty,i)=>qty<=basket[i]);
const recipeText=recipe=>recipe.ingredients.map(i=>fruit[i][0]).join('＋');

export default staged('rush',{
  steps:5,
  init(ctx,s) {
    return { baskets:asRecords(s.ids,()=>range(3).map(()=>difficulty(ctx)===0?2:1)), served:asRecords(s.ids,()=>0), feedback:{} };
  },
  open(s) {
    s.orders=shuffle(recipes).slice(0,3).map(recipe=>({...recipe,points:recipe.points+(s.stage===4?3:0)}));
  },
  view(s,id) {
    const basket=s.baskets[id];
    const orders=s.orders.flatMap((recipe,i)=>basket&&enough(basket,recipe)?[[`order-${i}`,`${recipe.name} · ${recipe.points} 分`]]:[]);
    const options=[...orders,...fruit.map(([emoji,name],i)=>[`fruit-${i}`,`${emoji} 補貨 ${name} +2`])];
    const snapshots=s.orders.map(recipe=>`${recipe.name} ${recipeText(recipe)} · ${recipe.points} 分`);
    return {
      prompt:s.stage===4?'最後點餐 · 所有訂單 +3 分':'交付甜點，或先補貨？',
      hint:'同一道甜點只收一單。撞單時目前分數較低的人優先，同分抽籤，其他人留著水果並獲 1 分。',
      badges:[`第 ${s.stage+1} / 5 班`,...fruit.map(([emoji],i)=>`${emoji} ${basket?.[i]??'—'}`),`甜點分數 ${s.scores[id]??'—'}`],
      briefing:snapshots,
      feedback:s.feedback[id],
      control:{...choose(options),optionNotes:Object.fromEntries(s.orders.map((recipe,i)=>[`order-${i}`,recipeText(recipe)]))}
    };
  },
  bot(s,id) {
    const slots=s.orders.map((order,i)=>[order,i]).filter(([order])=>enough(s.baskets[id],order)).sort(([a],[b])=>b.points-a.points);
    if (slots.length && int(0,5)>0) return `order-${slots[0][1]}`;
    const low=Math.min(...s.baskets[id]);
    const choice=pick(range(3).filter(i=>s.baskets[id][i]===low));
    return `fruit-${choice}`;
  },
  resolve(s,ctx) {
    const scores={...s.scores};
    for (const [id,action] of s.answers) if (action.startsWith('fruit-')) {
      const choice=Number(action.slice(6));
      s.baskets[id][choice]+=2;
      s.feedback[id]={id:s.stage,tone:'received',text:`${fruit[choice][1]}已補貨 +2`};
    }
    for (const [i,order] of s.orders.entries()) {
      const contenders=shuffle([...s.answers].filter(([,action])=>action===`order-${i}`).map(([id])=>id)).sort((a,b)=>scores[a]-scores[b]);
      const [winner,...others]=contenders;
      if (!winner) continue;
      const quantities=cost(order.ingredients);
      s.baskets[winner]=s.baskets[winner].map((quantity,index)=>quantity-quantities[index]);
      s.scores[winner]+=order.points;
      s.served[winner]++;
      s.feedback[winner]={id:s.stage,tone:'correct',text:`交付${order.name} +${order.points} 分`};
      for (const id of others) {
        s.scores[id]++;
        s.feedback[id]={id:s.stage,tone:'received',text:'撞單！保留水果，補償 +1 分'};
      }
      s.notes.push(`${label(ctx,winner)} 完成${order.name}，獲得 ${order.points} 分。`);
    }
    if (s.stage===4) for (const id of s.active) {
      const remaining=s.baskets[id].reduce((sum,n)=>sum+n,0);
      const points=Math.floor(remaining/2);
      s.scores[id]+=points;
      s.notes.push(`${label(ctx,id)} 完成 ${s.served[id]} 張單，剩餘水果折抵 ${points} 分。`);
    }
  }
});
