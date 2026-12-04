import { arenaCorePoints,arenaPowers,arenaWorld } from './arena-rules.js';

const {w,h}=arenaWorld;
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
function disk(ctx,x,y,r) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
}
function line(ctx,x,y,x2,y2) {
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x2,y2);
  ctx.stroke();
}

function showStorm(ctx,[x,y,r,at,until],now) {
  if (now>=until) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(22,22,w-44,h-44);
  ctx.moveTo(x+r,y);
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle=now<at?'#f4778530':'#f151733d';
  ctx.fill('evenodd');
  ctx.setLineDash(now<at?[12,7]:[]);
  disk(ctx,x,y,r);
  ctx.strokeStyle=now<at?'#ffd6a2':'#ff8298';
  ctx.lineWidth=4;
  ctx.stroke();
  ctx.restore();
}

function showSweep(ctx,[vertical,direction,at,until],now) {
  if (now>=until) return;
  const size=vertical?w:h;
  const pct=clamp((now-at)/(until-at),0,1);
  const active=now>=at;
  const position=clamp(size*(direction>0?pct:1-pct),26,size-26);
  const x=vertical?position:26,y=vertical?26:position;
  ctx.fillStyle=active?'#ff486c66':'#ff86a653';
  if (vertical) ctx.fillRect(x-25,y,50,h-52);
  else ctx.fillRect(x,y-25,w-52,50);
  ctx.lineWidth=active?8:3;
  ctx.strokeStyle=active?'#ffe0ec':'#ffa7bc';
  line(ctx,x,y,vertical?x:w-26,vertical?h-26:y);
}

function showWind(ctx,[x,y,until],now,reduced) {
  if (now>=until) return;
  ctx.strokeStyle='#b7edfa68';
  ctx.lineWidth=2;
  const phase=reduced?0:now%6800;
  const length=reduced?45:22+phase%360/16;
  for (let i=0;i<29;i++) {
    const fromX=53+(i*331+phase*x*.0013+(w-112)*3)%(w-112);
    const fromY=55+(i*157+phase*y*.0013+(h-110)*3)%(h-110);
    line(ctx,fromX,fromY,fromX+Math.sign(x)*length,fromY+Math.sign(y)*length);
  }
}

function showPickup(ctx,[id,x,y,key],time,reduced) {
  const power=arenaPowers[key];
  if (!power) return;
  const lift=reduced?0:Math.sin(time/220+id)*2.5;
  ctx.save();
  ctx.translate(x,y+lift);
  ctx.rotate(Math.PI/4);
  ctx.beginPath();ctx.roundRect(-17,-17,34,34,6);
  ctx.fillStyle=power.color;ctx.fill();
  ctx.strokeStyle='#fffadc';ctx.lineWidth=2;ctx.stroke();
  ctx.rotate(-Math.PI/4);
  ctx.font='900 22px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#233451';ctx.fillText(power.icon,0,1,29);
  ctx.restore();
}

function showVault(ctx,[x,y,r,at],now) {
  const awaiting=now<at;
  ctx.save();
  disk(ctx,x,y,r);ctx.fillStyle=awaiting?'#ffd76d3d':'#ffd76d1a';ctx.fill();
  ctx.lineWidth=awaiting?4:2;ctx.strokeStyle='#ffdf84';
  if (awaiting) ctx.setLineDash([10,6]);
  ctx.stroke();
  ctx.font='900 19px system-ui, sans-serif';ctx.textAlign='center';
  ctx.lineWidth=5;ctx.strokeStyle='#50371c';ctx.fillStyle='#fff2bd';
  const label=awaiting?`空投 ${((at-now)/1000).toFixed(1)} 秒`:'搶金星';
  ctx.strokeText(label,x,y-r+26);
  ctx.fillText(label,x,y-r+26);
  ctx.restore();
}

function showCore(ctx,[x,y,at,released],now,reduced) {
  ctx.save();
  ctx.translate(x,y);
  const ripple=!reduced&&released?5*Math.sin(now/95):0;
  const size=(released?72:88)+ripple;
  disk(ctx,0,0,size);
  ctx.fillStyle='#ff9a4548';
  ctx.fill();
  ctx.strokeStyle='#ffe590';
  ctx.lineWidth=3;
  ctx.setLineDash(released?[]:[7,8]);
  ctx.stroke();
  ctx.setLineDash([]);
  disk(ctx,0,0,size+10);
  ctx.lineWidth=1.5;
  ctx.strokeStyle='#ffab65a8';
  ctx.stroke();
  ctx.textAlign='center';
  ctx.fillStyle='#fff1a1';
  ctx.font='950 22px system-ui, sans-serif';
  ctx.lineWidth=6;
  ctx.strokeStyle='#23174f';
  const title=released?`星核 +${arenaCorePoints}`:`星核 ${(Math.max(0,at-now)/1000).toFixed(1)} 秒`;
  ctx.strokeText(title,0,-size-16);
  ctx.fillText(title,0,-size-16);
  ctx.restore();
}

function showBall(ctx,[x,y,gx,gy,r],time,reduced) {
  ctx.save();
  disk(ctx,gx,gy,r);ctx.fillStyle='#ffd37228';ctx.fill();
  ctx.setLineDash([10,5]);ctx.lineDashOffset=reduced?0:-time/44;
  ctx.strokeStyle='#ffe189';ctx.lineWidth=5;ctx.stroke();
  ctx.setLineDash([]);
  disk(ctx,x+3,y+4,17);ctx.fillStyle='#111b47aa';ctx.fill();
  disk(ctx,x,y,16);ctx.fillStyle='#e4fdff';ctx.fill();ctx.strokeStyle='#70ddff';ctx.lineWidth=3;ctx.stroke();
  disk(ctx,x-3,y-3,7);ctx.fillStyle='#90bbea';ctx.fill();
  ctx.restore();
}

function showPulse(ctx,[kind,x,y,r,until],now) {
  const progress=clamp(1-(until-now)/620,0,1);
  if (progress>=1) return;
  const explosive=['detonate','mine','goal'].includes(kind);
  ctx.save();
  ctx.globalAlpha=(1-progress)*.72;
  disk(ctx,x,y,Math.max(6,r*(.18+progress*.82)));
  ctx.strokeStyle=arenaPowers[kind]?.color??(['core','impact'].includes(kind)?(kind==='core'?'#ffcf58':'#ff79ae'):explosive?'#ffe193':'#9fffea');
  ctx.lineWidth=explosive?9:5;
  ctx.stroke();
  if (explosive) {
    ctx.globalAlpha*=.30;
    ctx.fillStyle=ctx.strokeStyle;ctx.fill();
  }
  ctx.restore();
}

export function drawArenaEffects(ctx,frame,now,time,reduced,ballVisual) {
  if (frame.storm) showStorm(ctx,frame.storm,now);
  if (frame.sweep) showSweep(ctx,frame.sweep,now);
  if (frame.wind) showWind(ctx,frame.wind,now,reduced);
  if (frame.finalRush) {
    ctx.strokeStyle=reduced?'#ffdeb2':'#ffe5a3b3';
    ctx.lineWidth=5;
    ctx.beginPath();ctx.roundRect(27,27,w-54,h-54,21);ctx.stroke();
  }
  for (const vault of frame.vaults??[]) showVault(ctx,vault,now);
  if (frame.core) showCore(ctx,frame.core,now,reduced);
  for (const crate of frame.crates??[]) showPickup(ctx,crate,time,reduced);
  for (const [x,y,at] of frame.mines??[]) {
    ctx.save();ctx.translate(x,y);
    disk(ctx,0,0,15);ctx.fillStyle=now>=at?'#ffd48b':'#ffcfa976';ctx.fill();
    ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(8,6);ctx.lineTo(-8,6);ctx.closePath();
    ctx.fillStyle='#864947';ctx.fill();ctx.restore();
  }
  if (ballVisual) showBall(ctx,[ballVisual.x,ballVisual.y,...frame.ball.slice(2)],time,reduced);
  for (const effect of frame.effects??[]) showPulse(ctx,effect,now);
}

export function showBomb(ctx,x,y,until,now) {
  const remaining=Math.max(0,(until-now)/1000);
  ctx.save();
  ctx.translate(x,y);
  ctx.beginPath();ctx.roundRect(-23,-11,46,22,8);
  ctx.fillStyle=remaining<=2?'#ffd395':'#ffb4c8';ctx.fill();
  ctx.strokeStyle='#fff3db';ctx.lineWidth=2;ctx.stroke();
  ctx.font='900 13px system-ui';ctx.fillStyle='#54244d';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(remaining.toFixed(1)+'s',0,1);
  disk(ctx,-27,-8,5);ctx.fillStyle='#3d294b';ctx.fill();
  ctx.restore();
}
