import { arenaWorld } from '../../public/arena-rules.js';
import { int,pick,shuffle } from './common.js';
import { distance,safePoint } from './arena-geometry.js';
import { supply } from './arena-power.js';
import { newGoal } from './arena-objectives.js';

const {w,h}=arenaWorld;
const eventDeck=['meteor','special','turbo','crates','storm','wind','rapid','double','sweep'];

export function announce(s,kind,label,now) {
  s.alert={kind,label,seq:++s.alertCounter,until:now+2200};
}

function meteors(s,now) {
  const count=s.players.length>9?6:4;
  const centers=shuffle(s.players.filter(p=>p.online)).slice(0,count).map(p=>safePoint(s,p,83));
  while (centers.length<count) centers.push(safePoint(s));
  const r={easy:75,normal:86,hard:99}[s.difficulty];
  const warning={easy:1350,normal:1060,hard:850}[s.difficulty];
  s.hazards.push(...centers.map(p=>({...p,r,at:now+warning,until:now+warning+370,hit:new Set()})));
  announce(s,'meteor','地板爆破 · 離開紅圈！',now);
}

function special(s,now,{sprinkle,moveZone,removeCrown}) {
  if (s.kind==='arena-stars') {
    sprinkle(s,Math.max(6,s.players.length),3);
    announce(s,'bonus','金星雨 · 滿場金星！',now);
  } else if (s.kind==='arena-zone') moveZone(s,now);
  else if (s.crown) {
    const wearer=s.players.find(p=>p.id===s.crown.holder);
    if (wearer) removeCrown(s,wearer,now);
    else Object.assign(s.crown,safePoint(s));
    announce(s,'bonus','皇冠落地 · 快去搶！',now);
  } else if (s.ball) {
    newGoal(s.ball,now);
    announce(s,'zone','球門緊急換位！',now);
  } else if (s.bomb) {
    s.bomb.until=Math.min(s.bomb.until,now+2300);
    announce(s,'meteor','引信加快 · 炸彈快爆了！',now);
  }
}

const events={
  meteor:meteors,
  special,
  turbo(s,now) {
    s.turbo=now+3300;
    announce(s,'turbo','超速時段 · 全員加速！',now);
  },
  crates(s,now) {
    supply(s,Math.min(9,3+s.players.length),now,true);
    s.nextSupply=now+2900;
    announce(s,'bonus','補給空投 · 搶道具！',now);
  },
  storm(s,now) {
    s.storm={x:w/2+int(-70,70),y:h/2+int(-60,60),r:278,at:now+1300,until:now+5000,hit:new Set()};
    announce(s,'storm','電力邊界 · 進到安全圈！',now);
  },
  wind(s,now) {
    const [x,y]=pick([[1,0],[-1,0],[0,1],[0,-1]]);
    s.wind={x:x*205,y:y*170,until:now+4400};
    announce(s,'turbo','強風來襲 · 場上全員被順風吹動！',now);
  },
  rapid(s,now) {
    for (const p of s.players) p.nextDash=Math.min(p.nextDash,now);
    s.rapid=now+4500;
    announce(s,'bonus','無限引擎 · 衝刺冷卻縮短！',now);
  },
  double(s,now) {
    s.doubleUntil=now+4500;
    announce(s,'bonus','瘋狂加分 · 限時得分 ×2！',now);
  },
  sweep(s,now) {
    const vertical=Boolean(int(0,1));
    const direction=int(0,1)?1:-1;
    s.sweep={vertical,direction,at:now+1150,until:now+3900,hit:new Set()};
    announce(s,'meteor','雷射掃場 · 躲開移動的紅線！',now);
  }
};

export function tickArenaEvents(s,now,actions) {
  if (!s.chaosEnabled||now>=s.end) return;
  if (s.final&&!s.finalRush&&now>=s.end-10000) {
    s.finalRush=true;
    s.turbo=s.rapid=s.end;
    for (const p of s.players) p.nextDash=Math.min(p.nextDash,now);
    announce(s,'final','決勝狂潮 · 加速與連續衝刺！',now);
    s.nextEvent=now+2300;
    return;
  }
  if (now<s.nextEvent) return;
  if (!s.eventDeck.length) {
    const available=eventDeck.filter(key=>s.itemsEnabled||key!=='crates');
    s.eventDeck=shuffle(available);
    if (s.eventDeck.at(-1)===s.lastEvent) s.eventDeck.unshift(s.eventDeck.pop());
  }
  const key=s.eventDeck.pop();
  s.lastEvent=key;
  s.eventHistory.push(key);
  events[key](s,now,actions);
  s.nextEvent=now+(s.final?int(3000,3900):int(4140,5400));
}

export function sweepPosition(sweep,now) {
  const length=sweep.vertical?w:h;
  const pct=Math.min(1,Math.max(0,(now-sweep.at)/(sweep.until-sweep.at)));
  return sweep.direction>0?length*pct:length*(1-pct);
}

export function applyHazards(s,online,now,impact) {
  for (const hazard of s.hazards) {
    if (now<hazard.at||now>=hazard.until) continue;
    for (const p of online) if (!hazard.hit.has(p.id)&&distance(p,hazard)<hazard.r) {
      hazard.hit.add(p.id);
      impact(s,p,hazard,now);
    }
  }
  const storm=s.storm;
  if (storm&&now>=storm.at&&now<storm.until) for (const p of online) {
    if (storm.hit.has(p.id)||distance(p,storm)<=storm.r) continue;
    storm.hit.add(p.id);
    impact(s,p,{x:p.x*2-storm.x,y:p.y*2-storm.y},now);
  }
  const sweep=s.sweep;
  if (sweep&&now>=sweep.at&&now<sweep.until) {
    const position=sweepPosition(sweep,now);
    for (const p of online) {
      const axis=sweep.vertical?p.x:p.y;
      if (sweep.hit.has(p.id)||Math.abs(axis-position)>35) continue;
      sweep.hit.add(p.id);
      impact(s,p,sweep.vertical?{x:position,y:p.y}:{x:p.x,y:position},now);
    }
  }
}
