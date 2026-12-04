import { beginArenaDash,clampArena,dashBuffer,moveArenaPlayer,setArenaDirection } from './arena-motion.js';

const mix=(a,b,t)=>a+(b-a)*t;

export class ArenaPrediction {
  constructor() { this.reset(); }

  reset() {
    this.inputs=[];
    this.sequence=0;
    this.base=null;
    this.correction=null;
  }

  input(value,at) {
    const packet={...value,seq:++this.sequence};
    this.inputs.push({packet,at});
    if (this.inputs.length>48) this.inputs.shift();
    return packet;
  }

  accept(frame,own,layout,arrival,age) {
    if (!own?.[10]) { this.base=null; return; }
    const previous=this.sample(arrival);
    const at=arrival-clampArena(age,0,260);
    const [ack,dx,dy,intent,dash,stun,pushX,pushY,buffer]=own[10];
    this.sequence=Math.max(ack,this.sequence);
    this.inputs=this.inputs.filter(input=>input.packet.seq>ack&&arrival-input.at<450);
    this.base={
      layout,at,arrival,
      turbo:at+frame.turbo-frame.time,
      rapid:at+frame.rapid-frame.time,
      wind:frame.wind&&{x:frame.wind[0],y:frame.wind[1],until:at+frame.wind[2]-frame.time},
      player:{x:own[0],y:own[1],angle:own[2]/100,dx:dx/100,dy:dy/100,
        intentUntil:at+intent,dashUntil:at+dash,stunned:at+stun,nextDash:at+own[5],pushX,pushY,
        dashRequestedUntil:buffer?at+buffer:0}
    };
    this.correction=null;
    if (!previous) return;
    const current=this.project(arrival);
    const x=previous.x-current.x,y=previous.y-current.y;
    if (Math.hypot(x,y)<=95) this.correction={x,y,at:arrival};
  }

  project(now) {
    if (!this.base) return null;
    const {layout,at,arrival,turbo,rapid,wind,player}=this.base;
    const p={...player};
    const end=Math.min(now,arrival+350);
    let time=at;
    const stepTo=target=>{
      while (time<target) {
        const next=Math.min(target,time+16);
        if (p.dashRequestedUntil&&p.dashRequestedUntil>=next) beginArenaDash(p,next,rapid>next);
        moveArenaPlayer(layout,p,(next-time)/1000,next,turbo,wind);
        time=next;
      }
    };
    for (const {packet,at:inputAt} of this.inputs) {
      if (inputAt>end) break;
      stepTo(inputAt);
      setArenaDirection(p,packet.x,packet.y,time);
      if (packet.dash&&!beginArenaDash(p,time,rapid>time)) p.dashRequestedUntil=time+dashBuffer;
    }
    stepTo(end);
    return p;
  }

  sample(now) {
    const p=this.project(now);
    if (p&&this.correction) {
      const remaining=Math.exp(-Math.max(0,now-this.correction.at)/65);
      p.x+=this.correction.x*remaining;
      p.y+=this.correction.y*remaining;
    }
    return p;
  }
}

export class ArenaTimeline {
  constructor() { this.reset(); }

  reset() {
    this.frames=[];
    this.delay=75;
    this.arrival=0;
    this.renderedAt=-Infinity;
  }

  push(frame,arrival) {
    const last=this.frames.at(-1);
    if (last) {
      const jitter=Math.max(0,arrival-this.arrival-(frame.time-last.time));
      this.delay=clampArena(Math.max(this.delay-2,75+jitter),75,145);
    }
    this.arrival=arrival;
    this.frames.push(frame);
    if (this.frames.length>14) this.frames.shift();
  }

  sample(now) {
    const newest=this.frames.at(-1);
    if (!newest) return null;
    const desired=newest.time+Math.max(0,now-this.arrival)-this.delay;
    const time=clampArena(Math.max(this.renderedAt,desired),this.frames[0].time,newest.time);
    this.renderedAt=time;
    const index=Math.max(1,this.frames.findIndex(frame=>frame.time>=time));
    const a=this.frames[index-1],b=this.frames[index]??a;
    const t=a===b?0:clampArena((time-a.time)/(b.time-a.time),0,1);
    const players=a.players.map((p,i)=>{
      const q=b.players[i]??p;
      const delta=Math.atan2(Math.sin((q[2]-p[2])/100),Math.cos((q[2]-p[2])/100))*100;
      const blink=Math.hypot(q[0]-p[0],q[1]-p[1])>155;
      const state=t<1?p:q;
      return blink&&t<1?p:[mix(p[0],q[0],t),mix(p[1],q[1],t),p[2]+delta*t,state[3],state[4]];
    });
    const ball=a.ball&&b.ball&&a.ball[5]===b.ball[5]
      ?{x:mix(a.ball[0],b.ball[0],t),y:mix(a.ball[1],b.ball[1],t)}
      :b.ball&&{x:b.ball[0],y:b.ball[1]};
    return {players,ball};
  }
}
