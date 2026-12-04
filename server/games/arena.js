import { arenaModes,arenaWorld,arenaLayouts,spawnPoints } from '../../public/arena-rules.js';
import { int,pick,shuffle } from './common.js';
import { blocked,clip,distance,low,packetPoint,safePoint } from './arena-geometry.js';
import { arenaEffect,autoUsePower,collectPower,supply,tripMines,usePower } from './arena-power.js';
import { announce,applyHazards,tickArenaEvents } from './arena-events.js';
import { ballTarget,bombTarget,makeBall,makeBomb,objectiveFrame,passBomb,updateBall,updateBomb } from './arena-objectives.js';

const {w,h,radius}=arenaWorld;
const frameInterval=90;
const walk=256;
const dashSpeed=760;
const dashTime=205;
const dashCooldown=1110;
const dashBuffer=200;

function sprinkle(s,count,worth=1,near,spread) {
  const batch=[];
  for (let i=0;i<count;i++) {
    batch.push({...safePoint(s,near,spread),id:++s.starCounter,worth});
  }
  s.stars.push(...batch);
  return batch;
}

function score(s,p,amount,now) {
  p.points+=amount*(s.doubleUntil>now?2:1);
}

function removeCrown(s,p,now) {
  if (s.crown?.holder!==p.id) return;
  Object.assign(s.crown,safePoint(s,p,54),{holder:null,shield:now+320});
}

function moveZone(s,now) {
  const others=s.layout.points.filter(([x,y])=>x!==s.zone.x||y!==s.zone.y);
  const [x,y]=pick(others);
  s.zone={x,y,r:s.zone.r};
  s.nextZone=now+8900;
  announce(s,'zone','熱區換位 · 追著綠圈跑！',now);
}

function stun(s,target,source,now) {
  if (s.starRound&&now<target.bumpGuardUntil) return false;
  if (target.shieldUntil>now) {
    target.shieldUntil=0;
    arenaEffect(s,'shield',target,50,now);
    return false;
  }
  const length=distance(target,source)||1;
  const push=s.starRound?285:480;
  target.stunned=now+(s.starRound?135:380);
  target.bumpGuardUntil=now+590;
  target.pushX=(target.x-source.x)/length*push;
  target.pushY=(target.y-source.y)/length*push;
  target.dashUntil=0;
  target.streak=0;
  if (s.kind==='arena-stars'&&target.points>0) {
    const dropped=Math.min(target.points,s.starRound?1:2);
    target.points-=dropped;
    for (const star of sprinkle(s,dropped,1,target,38)) {
      star.barred=target.id;
      star.barUntil=now+680;
    }
  }
  return true;
}

function impact(s,target,source,now) {
  if (stun(s,target,source,now)) removeCrown(s,target,now);
}

function startDash(s,p,now) {
  if (!p.online || now<p.nextDash || now<p.stunned) return false;
  p.nextDash=now+(s.rapid>now?360:dashCooldown);
  p.dashUntil=now+dashTime;
  p.hit.clear();
  p.ballHit=false;
  if (p.dx || p.dy) p.angle=Math.atan2(p.dy,p.dx);
  return true;
}

function tryPlayerDash(s,p,now) {
  if (!startDash(s,p,now)) return false;
  p.dashRequestedUntil=0;
  s.active.add(p.id);
  if (p.autoItem&&p.item==='blink') usePower(s,p,now,impact);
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
  } else if (s.bomb) {
    target=bombTarget(s,p);
  } else if (s.ball) {
    target=ballTarget(s,p);
  } else if (s.crown.holder===p.id) {
    target=safePoint(s,p,240);
  } else {
    target=s.players.find(other=>other.id===s.crown.holder)??s.crown;
  }
  target??=safePoint(s,p,160);
  if (!p.item&&s.crates.length&&int(0,5)===0) {
    const crate=s.crates.reduce((a,b)=>distance(a,p)<distance(b,p)?a:b);
    if (distance(crate,p)<220) target=crate;
  }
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
  const closeBall=s.ball&&distance(s.ball,p)<126&&target===s.ball;
  const closeTag=s.bomb?.holder===p.id&&distance(target,p)<146;
  const burst=distance(target,p)>155&&(!s.starRound||s.rapid>now)&&int(1,4)===1;
  if (danger||closeBall||closeTag||burst) startDash(s,p,now);
  if (p.item&&(danger||int(1,6)===1)) usePower(s,p,now,impact);
}

function movePlayer(s,p,seconds,now) {
  const moving=now<p.intentUntil && now>=p.stunned;
  const dashing=p.dashUntil>now && now>=p.stunned;
  if (moving&&(p.dx||p.dy)&&!dashing) p.angle=Math.atan2(p.dy,p.dx);
  const turbo=s.turbo>now?1.36:1;
  const wind=s.wind?.until>now?s.wind:{x:0,y:0};
  const vx=(dashing?Math.cos(p.angle)*dashSpeed:moving?p.dx*walk*turbo:p.pushX)+wind.x;
  const vy=(dashing?Math.sin(p.angle)*dashSpeed:moving?p.dy*walk*turbo:p.pushY)+wind.y;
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
      if (!stun(s,target,attacker,now)) continue;
      attacker.bumps++;
      if (s.crown?.holder===target.id && now>=s.crown.shield) {
        s.crown.holder=attacker.id;
        s.crown.shield=now+520;
      }
      passBomb(s,attacker,target,now,score);
    }
  }
  applyHazards(s,online,now,impact);
  tripMines(s,online,now,impact);
}

function awardsForTick(s,online,seconds,now) {
  const playing=online.filter(p=>s.active.has(p.id));
  if (s.kind==='arena-stars') {
    s.stars=s.stars.filter(star=>{
      const candidates=playing.filter(p=>(star.barred!==p.id||now>=star.barUntil)&&distance(star,p)<(p.magnetUntil>now?104:s.starRound?56:radius+23));
      if (!candidates.length) return true;
      const winner=candidates.reduce((closest,p)=>distance(star,p)<distance(star,closest)?p:closest);
      winner.streak=s.starRound?0:now<=winner.streakUntil?winner.streak+1:1;
      winner.streakUntil=now+1750;
      score(s,winner,star.worth+(winner.streak>0&&winner.streak%3===0?2:0),now);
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
    if (wearer) score(s,wearer,seconds*3,now);
  } else if (s.zone) {
    const inZone=playing.filter(p=>distance(p,s.zone)<s.zone.r);
    for (const p of inZone) {
      score(s,p,seconds*(inZone.length===1?4:2),now);
    }
  }
}

function snapshot(s) {
  const index=id=>s.players.findIndex(p=>p.id===id);
  const active=s.lastTick;
  return {time:s.lastTick, players:s.players.map(p=>[
    ...packetPoint(p), Math.round(p.angle*100),Math.floor(p.points*10)/10,
    (p.dashUntil>active?1:0)|(p.stunned>active?2:0)|(p.online?4:0)|(p.shieldUntil>active?8:0)|(p.magnetUntil>active?16:0),
    Math.max(0,p.nextDash-active),p.bumps,p.item,p.itemUses,p.streakUntil>active?p.streak:0
  ]),
    stars:s.stars.map(p=>[p.id,...packetPoint(p),p.worth]),
    crown:s.crown?[...packetPoint(s.crown),index(s.crown.holder)]:null,
    zone:s.zone?[...packetPoint(s.zone),s.zone.r]:null,
    hazards:s.hazards.map(p=>[...packetPoint(p),p.r,p.at,p.until]),
    crates:s.crates.map(p=>[p.id,...packetPoint(p),p.power]),
    mines:s.mines.map(p=>[...packetPoint(p),p.at]),
    effects:s.effects.map(p=>[p.kind,...packetPoint(p),p.r,p.until,p.id]),
    vaults:s.vaults.map(p=>[...packetPoint(p),p.r,p.at]),
    storm:s.storm&&s.storm.until>active?[...packetPoint(s.storm),s.storm.r,s.storm.at,s.storm.until]:null,
    sweep:s.sweep&&s.sweep.until>active?[s.sweep.vertical,s.sweep.direction,s.sweep.at,s.sweep.until]:null,
    wind:s.wind&&s.wind.until>active?[s.wind.x,s.wind.y,s.wind.until]:null,
    alert:s.alert,turbo:s.turbo,rapid:s.rapid,double:s.doubleUntil,finalRush:s.finalRush,
    ...objectiveFrame(s,index)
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
        return {id:p.id,name:p.name,bot:p.bot,online:p.online,...position,angle:Math.atan2(410-position.y,660-position.x),
          dx:0,dy:0,intentUntil:0,pushX:0,pushY:0,dashUntil:0,nextDash:0,dashRequestedUntil:0,stunned:0,bumpGuardUntil:0,botAt:ctx.start,points:0,bumps:0,hit:new Set(),
          item:'',itemUses:0,autoItem:false,shieldUntil:0,magnetUntil:0,streak:0,streakUntil:0,ballHit:false};
      });
      const s={players,kind:meta.id,difficulty:ctx.difficulty,start:ctx.start,end:ctx.end,lastTick:ctx.start,nextFrame:0,nextStar:0,nextEvent:ctx.start+2800,
        alertCounter:0,starCounter:0,stars:[],hazards:[],turbo:0,rapid:0,doubleUntil:0,eventDeck:[],eventHistory:[],lastEvent:null,
        crates:[],mines:[],effects:[],crateId:0,effectId:0,nextSupply:ctx.start+2600,powerDeck:[],
        itemsEnabled:ctx.items!==false,itemStart:ctx.opening&&ctx.starRound?ctx.start+(ctx.end-ctx.start)*.33:ctx.start,
        chaosEnabled:ctx.chaos!==false,final:Boolean(ctx.final),finalRush:false,starRound:ctx.starRound,vaults:[],
        layoutIndex,layout,active:new Set(),done:false,alert:null};
      if (meta.id==='arena-stars') {
        if (s.starRound) {
          for (const p of players) {
            const length=distance(p,{x:w/2,y:h/2});
            const x=(w/2-p.x)/length,y=(h/2-p.y)/length;
            for (const [step,worth] of [[91,1],[166,1],[246,3]]) {
              const point={x:p.x+x*step,y:p.y+y*step};
              if (!s.stars.some(star=>distance(star,point)<30)) sprinkle(s,1,worth,point,0);
            }
          }
          sprinkle(s,players.length+8,1);
        } else {
          sprinkle(s,17+players.length*2);
          sprinkle(s,3,3);
        }
      }
      if (meta.id==='arena-crown') s.crown={x:660,y:410,holder:null,shield:0};
      if (meta.id==='arena-bomb') s.bomb=makeBomb(players,ctx.start);
      if (meta.id==='arena-ball') s.ball=makeBall(ctx.start);
      if (meta.id==='arena-zone') {
        s.zone={x:660,y:410,r:128};
        s.nextZone=ctx.start+6800;
      }
      supply(s,Math.max(4,Math.ceil(players.length*.53)),ctx.start);
      return s;
    },
    view(s,id) {
      return {stage:0,deadline:s.end,arena:{layout:s.layoutIndex,ids:s.players.map(p=>p.id),self:s.players.findIndex(p=>p.id===id)}};
    },
    input(s,id,value,ctx,adjusted,stage) {
      const p=s.players.find(p=>p.id===id);
      if (stage!==0||!p?.online||!value||!Number.isInteger(value.x)||!Number.isInteger(value.y)||
          Math.abs(value.x)>100||Math.abs(value.y)>100||typeof value.dash!=='boolean'||
          (value.item!==undefined&&typeof value.item!=='boolean')||
          (value.autoItem!==undefined&&typeof value.autoItem!=='boolean')) return false;
      const now=s.now;
      const norm=Math.max(100,Math.hypot(value.x,value.y));
      p.dx=value.x/norm;
      p.dy=value.y/norm;
      p.intentUntil=now+480;
      if (value.autoItem!==undefined) p.autoItem=value.autoItem;
      if (p.dx||p.dy) {
        if (now>=p.dashUntil) p.angle=Math.atan2(p.dy,p.dx);
        s.active.add(id);
      }
      if (value.dash&&!tryPlayerDash(s,p,now)) p.dashRequestedUntil=now+dashBuffer;
      if (value.item&&usePower(s,p,now,impact)) s.active.add(id);
      return true;
    },
    tick(s,ctx,receivedAt) {
      const now=Math.min(receivedAt,s.end);
      const seconds=Math.max(0,Math.min(.07,(now-s.lastTick)/1000));
      s.lastTick=now;
      tickArenaEvents(s,now,{sprinkle,moveZone,removeCrown});
      if (s.nextZone&&now>=s.nextZone&&now<s.end) moveZone(s,now);
      const online=s.players.filter(p=>p.online);
      for (const p of online) {
        if (p.bot) aimBot(s,p,now);
        else if (p.dashRequestedUntil&&p.dashRequestedUntil>=now&&now<s.end) tryPlayerDash(s,p,now);
        movePlayer(s,p,seconds,now);
      }
      collisions(s,online,now);
      awardsForTick(s,online,seconds,now);
      collectPower(s,online,now);
      if (now<s.end) for (const p of online) autoUsePower(s,p,now,impact);
      updateBomb(s,online,now,impact,score);
      updateBall(s,online,seconds,now,score,announce);
      s.hazards=s.hazards.filter(p=>p.until>now);
      s.effects=s.effects.filter(p=>p.until>now);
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
      const uses=s.players.reduce((sum,p)=>sum+p.itemUses,0);
      const notes=s.starRound?[]:[`場地：${s.layout.name}。最多成功衝撞 ${top.bumps} 次。`,`本輪觸發 ${s.eventHistory.length} 次突發事件，使用 ${uses} 次場上道具。`];
      return {scores,stats,active:s.active,notes,scoring:s.starRound?'raw':'rank'};
    },
    disconnect(s,id) {
      const p=s.players.find(member=>member.id===id);
      if (!p) return;
      p.online=false;
      p.dx=p.dy=0;
      p.dashUntil=p.dashRequestedUntil=0;
      removeCrown(s,p,s.lastTick);
    },
    reconnect(s,id) {
      const p=s.players.find(member=>member.id===id);
      if (p) { p.online=true;p.intentUntil=0; }
    },
    cleanup(s) {
      s.hazards.length=0;
      s.stars.length=0;
      s.crates.length=0;
      s.mines.length=0;
      s.effects.length=0;
    }
  };
}

export const arenaGames=Object.fromEntries(Object.values(arenaModes).map(meta=>[meta.id,game(meta)]));
