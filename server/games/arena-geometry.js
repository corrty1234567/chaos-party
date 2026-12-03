import { arenaWorld } from '../../public/arena-rules.js';
import { int } from './common.js';

const {w,h,radius}=arenaWorld;
export const low=radius+30;
export const clip=(n,min,max)=>Math.min(max,Math.max(min,n));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export const packetPoint=p=>[Math.round(p.x),Math.round(p.y)];

export function blocked(layout,x,y,r=radius) {
  return layout.walls.some(([left,top,width,height])=>{
    const anchorX=clip(x,left,left+width),anchorY=clip(y,top,top+height);
    return (x-anchorX)**2+(y-anchorY)**2<r*r;
  });
}

export function safePoint(s,near,spread=95) {
  for (let i=0;i<25;i++) {
    const p=near?{
      x:clip(Math.round(near.x)+int(-spread,spread),low,w-low),
      y:clip(Math.round(near.y)+int(-spread,spread),low,h-low)
    }:{x:int(115,w-115),y:int(100,h-100)};
    if (!blocked(s.layout,p.x,p.y,32)) return p;
  }
  return {x:660,y:410};
}
