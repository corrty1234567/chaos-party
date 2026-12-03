import { live,grid,range,int,asRecords } from './common.js';
const interval=1350;
function stopped(s) { return s.stage%5===3; }
export default live('clicks',{
  init(ctx,s) { return { targets:range(Math.ceil((s.end-s.start)/interval)+1).map(()=>int(0,8)), last:asRecords(s.ids,()=>0) }; },
  view(s,id) {
    const target=s.targets[s.stage];
    const stop=stopped(s);
    return {prompt:stop?'🛑 禁止點擊':'追著閃電點！',hint:'目標會移動，每次有效點擊需間隔至少 85 毫秒。',badges:[`有效點擊 ${s.scores[id]??'—'} 次`],board:grid(3,range(9).map(i=>({text:i===target&&!stop?'⚡':'',tone:i===target&&!stop?'lime':''}))),control:{type:'grid',options:stop?[]:[[target,'⚡']]}};
  },
  input(s,id) {
    if (s.now-s.last[id]<85) return false;
    s.last[id]=s.now;
    s.scores[id]++;
    return true;
  },
  tick(s,ctx,now) {
    const stage=Math.floor((now-s.start)/interval);
    if (s.stage===stage) return false;
    s.stage=stage;
    return true;
  },
  bot(s) { if (!stopped(s)) return s.targets[s.stage]; }
});
