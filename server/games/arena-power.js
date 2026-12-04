import { arenaPowers,arenaWorld } from '../../public/arena-rules.js';
import { int,shuffle } from './common.js';
import { blocked,clip,distance,low,safePoint } from './arena-geometry.js';

const order=Object.keys(arenaPowers);
const {w,h,radius}=arenaWorld;
const shockReach=156;

export function arenaEffect(s,kind,point,r,now) {
  s.effects.push({kind,x:point.x,y:point.y,r,until:now+620,id:++s.effectId});
}

export function supply(s,count,now,replace=false) {
  if (!s.itemsEnabled||now<s.itemStart) return;
  const cap=Math.min(16,5+s.players.length);
  if (replace) s.crates.splice(0,Math.max(0,s.crates.length+count-cap));
  for (let i=0;i<count && s.crates.length<cap;i++) {
    const source=s.crates.length?safePoint(s):safePoint(s,{x:w/2,y:h/2},255);
    const same=s.crates.some(crate=>distance(crate,source)<64);
    if (same) continue;
    if (!s.powerDeck.length) s.powerDeck=shuffle(s.starRound?['shield','magnet','shock']:order);
    s.crates.push({...source,id:++s.crateId,power:s.powerDeck.pop(),until:now+16000});
  }
}

function blink(s,p) {
  for (let step=216;step>=42;step-=22) {
    const x=clip(p.x+Math.cos(p.angle)*step,low,w-low),y=clip(p.y+Math.sin(p.angle)*step,low,h-low);
    if (Math.hypot(x-p.x,y-p.y)<37||blocked(s.layout,x,y)) continue;
    p.x=x;
    p.y=y;
    return true;
  }
  return false;
}

export function usePower(s,p,now,impact) {
  if (!p.item || !p.online || now<p.stunned) return false;
  const power=p.item;
  const from={x:p.x,y:p.y};
  switch (power) {
    case 'shield': p.shieldUntil=now+5600; break;
    case 'magnet': p.magnetUntil=now+5200; break;
    case 'shock':
      for (const target of s.players) if (target.online&&target!==p&&distance(target,p)<shockReach) impact(s,target,p,now);
      break;
    case 'blink':
      if (!blink(s,p)) return false;
      arenaEffect(s,power,from,50,now);
      break;
    case 'mine':
      s.mines.push({x:p.x,y:p.y,owner:p.id,at:now+680,until:now+8000});
      break;
    default: return false;
  }
  p.item='';
  p.itemUses++;
  arenaEffect(s,power,p,power==='shock'?shockReach:50,now);
  return true;
}

export function autoUsePower(s,p,now,impact) {
  if (!p.autoItem||!p.item||p.item==='blink'||now<p.stunned) return;
  const reach=p.item==='shock'?shockReach:p.item==='mine'?110:0;
  if (reach&&!s.players.some(other=>other!==p&&other.online&&distance(p,other)<reach)) return;
  usePower(s,p,now,impact);
}

export function collectPower(s,online,now) {
  if (!s.itemsEnabled) return;
  s.crates=s.crates.filter(crate=>{
    if (now>=crate.until) return false;
    const owners=online.filter(p=>s.active.has(p.id)&&!p.item&&distance(p,crate)<(p.magnetUntil>now?94:radius+22));
    if (!owners.length) return true;
    owners.sort((a,b)=>distance(a,crate)-distance(b,crate));
    owners[0].item=crate.power;
    arenaEffect(s,'pickup',crate,40,now);
    return false;
  });
  const replenishment=Math.max(3,Math.ceil(online.length*.52));
  if (s.crates.length<replenishment&&now>=s.nextSupply) {
    supply(s,replenishment-s.crates.length,now);
    s.nextSupply=now+int(2200,3150);
  }
}

export function tripMines(s,online,now,impact) {
  s.mines=s.mines.filter(mine=>{
    if (now>=mine.until) return false;
    if (now<mine.at || !online.some(p=>p.id!==mine.owner&&distance(p,mine)<43)) return true;
    for (const target of online) if (target.id!==mine.owner&&distance(target,mine)<95) impact(s,target,mine,now);
    arenaEffect(s,'mine',mine,95,now);
    return false;
  });
}
