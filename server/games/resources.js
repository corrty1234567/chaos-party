import { staged,choose,asRecords,shuffle,label,count } from './common.js';
const value=r=>r.wood+2*r.metal+4*r.gem;
export default staged('resources',{
  steps:5,
  init(ctx,s) { return { stock:asRecords(s.ids,()=>({wood:3,metal:0,gem:0})) }; },
  view(s,id,ctx) {
    const r=s.stock[id];
    const actions=[['collect','⛏ 採集'],['trade','🤝 交易'],['defend','🛡 防禦']];
    const raids=s.ids.filter(p=>p!==id).map(p=>['raid:'+p,label(ctx,p)]);
    return {prompt:'這一輪你怎麼求生？',hint:`第 ${s.stage+1}/5 局 · 木材值 1 分，金屬值 2 分，寶石值 4 分。`,
      badges:r?[`木材 ${r.wood}`,`金屬 ${r.metal}`,`寶石 ${r.gem}`,`價值 ${value(r)}`]:[],control:{...choose([...actions,...raids]),
        optionNotes:{collect:'拿 2 份金屬',trade:'用 2 木材換 1 寶石',defend:'擋下掠奪，另拿 1 木材'},
        groups:[{size:actions.length},{label:'⚔ 搶奪對手',size:raids.length}]}};
  },
  resolve(s,ctx) {
    for (const [id,act] of s.answers) {
      const r=s.stock[id];
      if (act==='collect') r.metal+=2;
      if (act==='trade') {
        if (r.wood>=2) { r.wood-=2; r.gem++; }
        else r.wood++;
      }
      if (act==='defend') r.wood++;
    }
    for (const [id,act] of shuffle([...s.answers])) {
      if (!act.startsWith('raid:')) continue;
      const opponent=act.slice(5);
      if (s.answers.get(opponent)==='defend') { if (s.stock[id].wood>0) { s.stock[id].wood--; s.stock[opponent].wood++; } count(s,id,'negative'); continue; }
      const r=s.stock[opponent];
      const resource=['gem','metal','wood'].find(x=>r[x]>0);
      if (resource) {
        r[resource]--;
        s.stock[id][resource]++;
        count(s,opponent,'negative');
        s.notes.push(`${label(ctx,id)} 搶了 ${label(ctx,opponent)} 的 1 單位資源。`);
      }
    }
    for (const id of s.ids) s.scores[id]=value(s.stock[id]);
  }
});
