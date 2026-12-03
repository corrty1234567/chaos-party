import { arenaModes,arenaWorld,arenaLayouts,spawnPoints } from '../../public/arena-rules.js';
import { int,pick,shuffle } from './common.js';

const {w,h,radius}=arenaWorld;
const frameInterval=90;
const walk=256;
const dashSpeed=760;
const dashTime=205;
const dashCooldown=1110;
const low=radius+30;
const clip=(n,min,max)=>Math.min(max,Math.max(min,n));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const randomPoint=()=>({x:int(115,w-115),y:int(100,h-100)});
const packetPoint=p=>[Math.round(p.x),Math.round(p.y)];

function blocked(layout,x,y,r=radius) {
  return layout.walls.some(([left,top,width,height])=>{
    const anchorX=clip(x,left,left+width),anchorY=clip(y,top,top+height);
    return (x-anchorX)**2+(y-anchorY)**2<r*r;
  });
}

function safePoint(s,near,spread=95) {
  for (let i=0;i<25;i++) {
    const p=near?{
      x:clip(Math.round(near.x)+int(-spread,spread),low,w-low),
      y:clip(Math.round(near.y)+int(-spread,spread),low,h-low)
    }:randomPoint();
    if (!blocked(s.layout,p.x,p.y,32)) return p;
  }
  return {x:660,y:410};
}

function sprinkle(s,count,worth=1,near,spread) {
  const batch=[];
  for (let i=0;i<count;i++) {
    batch.push({...safePoint(s,near,spread),id:++s.starCounter,worth});
  }
  s.stars.push(...batch);
  return batch;
}

function announce(s,kind,label,now) {
  s.alert={kind,label,seq:++s.alertCounter,until:now+1750};
}

function removeCrown(s,p,now) {
  if (s.crown?.holder!==p.id) return;
  Object.assign(s.crown,safePoint(s,p,54),{holder:null,shield:now+320});
}

function declareHazards(s,now) {
  const count=s.players.length>9?6:4;
  const centers=shuffle(s.players.filter(p=>p.online)).slice(0,count).map(p=>safePoint(s,p,83));
  while (centers.length<count) centers.push(safePoint(s));
  const hazardRadius={easy:75,normal:86,hard:99}[s.difficulty];
  const warning={easy:1350,normal:1060,hard:850}[s.difficulty];
  s.hazards=centers.map(p=>({...p,r:hazardRadius,at:now+warning,until:now+warning+370,hit:new Set()}));
  announce(s,'meteor','地板爆破 · 離開紅圈！',now);
}

function trigger(s,now) {
  const event=(s.eventIndex++ + s.eventOffset)%3;
  if (event===0) declareHazards(s,now);
  else if (event===1) {
    if (s.kind==='arena-stars') {
      sprinkle(s,Math.max(6,s.players.length),3);
      announce(s,'bonus','金星雨 · 滿場金星！',now);
    } else if (s.kind==='arena-zone') {
      moveZone(s,now);
    } else {
      if (s.crown.holder) removeCrown(s,s.players.find(p=>p.id===s.crown.holder),now);
      announce(s,'bonus','皇冠落地 · 快去搶！',now);
    }
  } else {
    s.turbo=now+2000;
    announce(s,'turbo','全員加速 · 2 秒衝刺戰！',now);
  }
}

function moveZone(s,now) {
  const others=s.layout.points.filter(([x,y])=>x!==s.zone.x||y!==s.zone.y);
  const [x,y]=pick(others);
  s.zone={x,y,r:s.zone.r};
  s.nextZone=now+8900;
  announce(s,'zone','熱區換位 · 追著綠圈跑！',now);
}

function stun(s,target,source,now) {
  const length=distance(target,source)||1;
  target.stunned=now+380;
  target.pushX=(target.x-source.x)/length*480;
  target.pushY=(target.y-source.y)/length*480;
  target.dashUntil=0;
  if (s.kind==='arena-stars'&&target.points>0) {
    const dropped=Math.min(target.points,2);
    target.points-=dropped;
    for (const star of sprinkle(s,dropped,1,target,38)) {
      star.barred=target.id;
      star.barUntil=now+680;
    }
  }
}

function startDash(p,now) {
  if (!p.online || now<p.nextDash || now<p.stunned) return false;
  p.nextDash=now+dashCooldown;
  p.dashUntil=now+dashTime;
  p.hit.clear();
  if (p.dx || p.dy) p.angle=Math.atan2(p.dy,p.dx);
  return true;
}

function aimBot(s,p,now) {
  if (now<p.botAt) return;
  p.botAt=now+int(245,420);
  let target;
  if (s.kind==='arena-stars') {
    target=s.stars.filter(star=>star.barred!==p.id||now>=star.barUntil).sort((a,b)=>distance(a,p)/a.worth-distance(b,p)/b.worth)[0];
  } else if (s.kind==='arena-zone') {
    target={x:s.zone.x+int(-85,85),y:s.zone.y+int(-75,75)};
  } else if (s.crown.holder===p.id) {
    target=safePoint(s,p,240);
  } else {
    target=s.players.find(other=>other.id===s.crown.holder)??s.crown;
  }
  target??=safePoint(s,p,160);
  const danger=s.hazards.find(hazard=>hazard.at>now&&distance(hazard,p)<hazard.r+34);
  if (danger) target={x:p.x+(p.x-danger.x)*3,y:p.y+(p.y-danger.y)*3};
  let angle=Math.atan2(target.y-p.y,target.x-p.x);
  for (let attempt=0;attempt<4&&blocked(s.layout,p.x+Math.cos(angle)*42,p.y+Math.sin(angle)*42);attempt++) {
    angle+=attempt%2?1.58:-1.05;
  }
  p.dx=Math.cos(angle);
  p.dy=Math.sin(angle);
  p.intentUntil=now+600;
  s.active.add(p.id);
  if (danger || (distance(target,p)>155&&int(1,4)===1)) startDash(p,now);
}

function movePlayer(s,p,seconds,now) {
  const moving=now<p.intentUntil && now>=p.stunned;
  const dashing=p.dashUntil>now && now>=p.stunned;
  if (moving&&(p.dx||p.dy)&&!dashing) p.angle=Math.atan2(p.dy,p.dx);
  const turbo=s.turbo>now?1.36:1;
  const vx=dashing?Math.cos(p.angle)*dashSpeed:moving?p.dx*walk*turbo:p.pushX;
  const vy=dashing?Math.sin(p.angle)*dashSpeed:moving?p.dy*walk*turbo:p.pushY;
  const x=clip(p.x+vx*seconds,low,w-low), y=clip(p.y+vy*seconds,low,h-low);
  if (!blocked(s.layout,x,p.y)) p.x=x;
  if (!blocked(s.layout,p.x,y)) p.y=y;
  if (now>=p.stunned) p.pushX=p.pushY=0;
  else { p.pushX*=.76; p.pushY*=.76; }
}

function collisions(s,online,now) {
  for (const attacker of online) {
    if (attacker.dashUntil<=now) continue;
    for (const target of online) {
      if (target===attacker || attacker.hit.has(target.id) || distance(attacker,target)>radius*2.1) continue;
      attacker.hit.add(target.id);
      stun(s,target,attacker,now);
      attacker.bumps++;
      if (s.crown?.holder===target.id && now>=s.crown.shield) {
        s.crown.holder=attacker.id;
        s.crown.shield=now+520;
      }
    }
  }
  for (const hazard of s.hazards) {
    if (now<hazard.at||now>=hazard.until) continue;
    for (const player of online) if (!hazard.hit.has(player.id)&&distance(player,hazard)<hazard.r) {
      hazard.hit.add(player.id);
      stun(s,player,hazard,now);
      removeCrown(s,player,now);
    }
  }
}

function awardsForTick(s,online,seconds,now) {
  const playing=online.filter(p=>s.active.has(p.id));
  if (s.kind==='arena-stars') {
    s.stars=s.stars.filter(star=>{
      const candidates=playing.filter(p=>(star.barred!==p.id||now>=star.barUntil)&&distance(star,p)<radius+13);
      if (!candidates.length) return true;
      const winner=candidates.reduce((closest,p)=>distance(star,p)<distance(star,closest)?p:closest);
      winner.points+=star.worth;
      return false;
    });
    if (s.stars.length<Math.max(14,online.length*2) && now>=s.nextStar) {
      sprinkle(s,Math.max(2,Math.floor(online.length/2)),int(1,8)===1?3:1);
      s.nextStar=now+450;
    }
  } else if (s.kind==='arena-crown') {
    if (!s.crown.holder && now>=s.crown.shield) {
      const contenders=playing.filter(p=>distance(p,s.crown)<radius+14).sort((a,b)=>distance(a,s.crown)-distance(b,s.crown));
      if (contenders.length) Object.assign(s.crown,{holder:contenders[0].id,shield:now+550});
    }
    const wearer=playing.find(p=>p.id===s.crown.holder);
    if (wearer) wearer.points+=seconds*3;
  } else {
    const inZone=playing.filter(p=>distance(p,s.zone)<s.zone.r);
    for (const p of inZone) {
      p.points+=seconds*(inZone.length===1?4:2);
    }
  }
}

function snapshot(s) {
  return {time:s.lastTick, players:s.players.map(p=>[
    ...packetPoint(p), Math.round(p.angle*100),Math.floor(p.points*10)/10,
    (p.dashUntil>s.lastTick?1:0)|(p.stunned>s.lastTick?2:0)|(p.online?4:0),
    Math.max(0,p.nextDash-s.lastTick),p.bumps
  ]),
    stars:s.stars.map(p=>[p.id,...packetPoint(p),p.worth]),
    crown:s.crown?[...packetPoint(s.crown),s.players.findIndex(p=>p.id===s.crown.holder)]:null,
    zone:s.zone?[...packetPoint(s.zone),s.zone.r]:null,
    hazards:s.hazards.map(p=>[...packetPoint(p),p.r,p.at,p.until]),
    alert:s.alert,turbo:s.turbo
  };
}

function game(meta) {
  return {...meta,min:2,max:16,type:'arena',
    init(ctx) {
      const layoutIndex=ctx.arenaLayout??0;
      const layout=arenaLayouts[layoutIndex];
      const seats=shuffle(spawnPoints);
      const players=ctx.players.map((p,i)=>{
        const [x,y]=seats[i];
        const position=blocked(layout,x,y)?safePoint({layout},{x,y},56):{x,y};
        return {id:p.id,bot:p.bot,online:p.online,...position,angle:Math.atan2(410-position.y,660-position.x),
          dx:0,dy:0,intentUntil:0,pushX:0,pushY:0,dashUntil:0,nextDash:0,stunned:0,botAt:ctx.start,points:0,bumps:0,hit:new Set()};
      });
      const s={players,kind:meta.id,difficulty:ctx.difficulty,start:ctx.start,end:ctx.end,lastTick:ctx.start,nextFrame:0,nextStar:0,nextEvent:ctx.start+3600,
        eventIndex:0,eventOffset:int(0,2),alertCounter:0,starCounter:0,stars:[],hazards:[],turbo:0,
        layoutIndex,layout,active:new Set(),done:false,alert:null};
      if (meta.id==='arena-stars') {
        sprinkle(s,17+players.length*2);
        sprinkle(s,3,3);
      }
      if (meta.id==='arena-crown') s.crown={x:660,y:410,holder:null,shield:0};
      if (meta.id==='arena-zone') {
        s.zone={x:660,y:410,r:128};
        s.nextZone=ctx.start+6800;
      }
      return s;
    },
    view(s,id) {
      return {stage:0,deadline:s.end,arena:{layout:s.layoutIndex,ids:s.players.map(p=>p.id),self:s.players.findIndex(p=>p.id===id)}};
    },
    input(s,id,value,ctx,adjusted,stage) {
      const p=s.players.find(p=>p.id===id);
      if (stage!==0||!p?.online||!value||!Number.isInteger(value.x)||!Number.isInteger(value.y)||
          Math.abs(value.x)>100||Math.abs(value.y)>100||typeof value.dash!=='boolean') return false;
      const norm=Math.max(100,Math.hypot(value.x,value.y));
      p.dx=value.x/norm;
      p.dy=value.y/norm;
      p.intentUntil=s.now+480;
      if (p.dx||p.dy) s.active.add(id);
      if (value.dash&&startDash(p,s.now)) s.active.add(id);
      return true;
    },
    tick(s,ctx,receivedAt) {
      const now=Math.min(receivedAt,s.end);
      const seconds=Math.max(0,Math.min(.07,(now-s.lastTick)/1000));
      s.lastTick=now;
      if (now>=s.nextEvent&&now<s.end) {
        trigger(s,now);
        s.nextEvent=now+5600;
      }
      if (s.nextZone&&now>=s.nextZone&&now<s.end) moveZone(s,now);
      const online=s.players.filter(p=>p.online);
      for (const p of online) {
        if (p.bot) aimBot(s,p,now);
        movePlayer(s,p,seconds,now);
      }
      collisions(s,online,now);
      awardsForTick(s,online,seconds,now);
      s.hazards=s.hazards.filter(p=>p.until>now);
      s.done=now>=s.end;
      if (now<s.nextFrame&&!s.done) return false;
      s.nextFrame=now+frameInterval;
      return true;
    },
    frame:snapshot,
    result(s) {
      const scores=Object.fromEntries(s.players.map(p=>[p.id,Math.floor(p.points*10)/10]));
      const stats=Object.fromEntries(s.players.map(p=>[p.id,{}]));
      const top=s.players.reduce((best,p)=>p.bumps>best.bumps?p:best);
      const notes=[`場地：${s.layout.name}。最多成功衝撞 ${top.bumps} 次。`];
      return {scores,stats,active:s.active,notes};
    },
    disconnect(s,id) {
      const p=s.players.find(member=>member.id===id);
      if (!p) return;
      p.online=false;
      p.dx=p.dy=0;
      p.dashUntil=0;
      removeCrown(s,p,s.lastTick);
    },
    reconnect(s,id) {
      const p=s.players.find(member=>member.id===id);
      if (p) { p.online=true;p.intentUntil=0; }
    },
    cleanup(s) {
      s.hazards.length=0;
      s.stars.length=0;
    }
  };
}

export const arenaGames=Object.fromEntries(Object.values(arenaModes).map(meta=>[meta.id,game(meta)]));
