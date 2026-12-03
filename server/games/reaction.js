import { live,choose,range,int,difficulty } from './common.js';
const slot = s => (s.end-s.start)/5;
export default live('reaction',{
  init(ctx) { return { waits:range(5).map(()=>int(1050,2600-difficulty(ctx)*180)), taps:new Set(), go:false }; },
  view(s,id) { return {prompt:s.go?'🟢 綠燈 · 按！':'🛑 紅燈 · 停！',signal:s.go?'go':'stop',hint:`第 ${s.stage+1}/5 次 · 紅燈搶跑扣 400`,locked:s.taps.has(id),control:choose([['tap','按下']])}; },
  input(s,id,value,ctx,adjusted) {
    if (s.taps.has(id)) return false;
    s.taps.add(id);
    const greenAt=s.start+s.stage*slot(s)+s.waits[s.stage];
    const time=adjusted-greenAt;
    if (!s.go || time<-35) { s.scores[id]-=400; return true; }
    s.scores[id]+=Math.max(100,1000-Math.max(65,time));
    return true;
  },
  tick(s,ctx,now) {
    const stage=Math.min(4,Math.floor((now-s.start)/slot(s)));
    const go=now>=s.start+stage*slot(s)+s.waits[stage];
    if (stage===s.stage && go===s.go) return false;
    if (stage!==s.stage) s.taps.clear();
    Object.assign(s,{stage,go});
    return true;
  },
  bot(s,id) {
    if (!s.taps.has(id) && (s.go || int(0,100)===0)) return 'tap';
  },
  finish(s) { s.notes.push('每次合法綠燈點擊均以伺服器接收時間與延遲估計結算。'); }
});
