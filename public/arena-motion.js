import { arenaWorld } from './arena-rules.js';

const {w,h,radius}=arenaWorld;
export const arenaInset=radius+30;
export const dashCooldown=1110;
export const dashBuffer=200;
export const clampArena=(n,min,max)=>Math.min(max,Math.max(min,n));

export function blockedArena(layout,x,y,r=radius) {
  return layout.walls.some(([left,top,width,height])=>{
    const cx=clampArena(x,left,left+width);
    const cy=clampArena(y,top,top+height);
    return (x-cx)**2+(y-cy)**2<r*r;
  });
}

export function setArenaDirection(player,x,y,now) {
  const norm=Math.max(100,Math.hypot(x,y));
  player.dx=x/norm;
  player.dy=y/norm;
  player.intentUntil=now+480;
  if ((x||y)&&now>=player.dashUntil) player.angle=Math.atan2(y,x);
}

export function beginArenaDash(player,now,rapid) {
  if (now<player.nextDash||now<player.stunned) return false;
  player.nextDash=now+(rapid?360:dashCooldown);
  player.dashUntil=now+205;
  player.dashRequestedUntil=0;
  if ((player.dx||player.dy)&&now<player.intentUntil) player.angle=Math.atan2(player.dy,player.dx);
  return true;
}

export function moveArenaPlayer(layout,p,seconds,now,turbo,wind) {
  const moving=now<p.intentUntil&&now>=p.stunned;
  const dashing=p.dashUntil>now&&now>=p.stunned;
  if (moving&&(p.dx||p.dy)&&!dashing) p.angle=Math.atan2(p.dy,p.dx);
  const walk=turbo>now?348.16:256;
  const gust=wind?.until>now?wind:null;
  const vx=(dashing?Math.cos(p.angle)*760:moving?p.dx*walk:p.pushX)+(gust?.x??0);
  const vy=(dashing?Math.sin(p.angle)*760:moving?p.dy*walk:p.pushY)+(gust?.y??0);
  const x=clampArena(p.x+vx*seconds,arenaInset,w-arenaInset);
  const y=clampArena(p.y+vy*seconds,arenaInset,h-arenaInset);
  if (!blockedArena(layout,x,p.y)) p.x=x;
  if (!blockedArena(layout,p.x,y)) p.y=y;
  const decay=now>=p.stunned?0:.76**(seconds/.045);
  p.pushX*=decay;
  p.pushY*=decay;
}
