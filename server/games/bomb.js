import { live,pick,int,choose,asRecords,label,count,shuffle } from './common.js';
function question(s) { s.question=[int(2,9),int(2,9)]; s.options=shuffle([0,1,2,3].map(i=>s.question[0]+s.question[1]+i-2)); }
function nextFuse(s,ctx) { return s.now+int(ctx.difficulty==='hard'?3900:5200,9800); }
function passOptions(s,ctx) { return s.ids.filter(id=>id!==s.holder && s.lives[id]>0).map(id=>[id,label(ctx,id)]); }
export default live('bomb',{
  init(ctx,s) {
    const data={now:s.start,holder:pick(s.ids),lives:asRecords(s.ids,()=>2),unlocked:false,predictions:new Map(),bonus:asRecords(s.ids,()=>0)};
    question(data);
    data.fuse=nextFuse(data,ctx);
    return data;
  },
  view(s,id,ctx) {
    const prediction=s.predictions.get(id);
    const watching=s.lives[id]>0&&prediction===undefined;
    return {prompt:s.holder===id?'💣 炸彈在你手上！':`💣 ${label(ctx,s.holder)} 持有炸彈`,badges:s.ids.map(p=>`${label(ctx,p)} · ${'♥'.repeat(s.lives[p])||'淘汰'}`),
      hint:s.holder===id?(s.unlocked?'選擇下一棒':`先解題：${s.question[0]} + ${s.question[1]} = ?`):prediction?`你猜會炸到 ${label(ctx,prediction)}。`:'引信時間保密。猜中爆炸時的持有者，可在存活成績相同時優先排名。',
      control:s.holder===id?choose(s.unlocked?passOptions(s,ctx):s.options.map(n=>[n,String(n)])):watching?choose(s.ids.filter(p=>s.lives[p]>0).map(p=>[p,'預測 '+label(ctx,p)])):undefined};
  },
  input(s,id,value,ctx) {
    if (s.fuse<=s.now) return false;
    if (id!==s.holder) { s.predictions.set(id,value); return true; }
    if (!s.unlocked) {
      if (value===s.question[0]+s.question[1]) s.unlocked=true;
      else question(s);
    } else {
      s.holder=value;
      s.unlocked=false;
      s.stage++;
      question(s);
    }
    return true;
  },
  bot(s,id,ctx) {
    if (s.holder!==id) {
      if (s.lives[id]&&!s.predictions.has(id)) return s.holder;
      return;
    }
    return s.unlocked?pick(passOptions(s,ctx))[0]:s.question[0]+s.question[1];
  },
  tick(s,ctx,now) {
    if (now<s.fuse || now>=s.end) return false;
    const id=s.holder;
    for (const [predictor,prediction] of s.predictions) if (prediction===id) s.bonus[predictor]+=.01;
    s.predictions.clear();
    s.lives[id]--;
    count(s,id,'negative');
    s.notes.push(`${label(ctx,id)} 遭遇爆炸，剩下 ${s.lives[id]} 條生命。`);
    const alive=s.ids.filter(p=>s.lives[p]>0);
    if (!s.lives[id]) s.scores[id]=now-s.start+s.bonus[id];
    if (alive.length<=1) { this.finish(s); s.done=true; return true; }
    s.holder=pick(alive);
    s.unlocked=false;
    s.fuse=nextFuse(s,ctx);
    s.stage++;
    question(s);
    return true;
  },
  finish(s) { for (const id of s.ids.filter(id=>s.lives[id]>0)) s.scores[id]=1e6+s.lives[id]+s.bonus[id]; }
});
