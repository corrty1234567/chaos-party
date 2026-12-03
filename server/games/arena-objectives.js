import { arenaWorld } from '../../public/arena-rules.js';
import { int,pick } from './common.js';
import { blocked,clip,distance,packetPoint,safePoint } from './arena-geometry.js';
import { arenaEffect } from './arena-power.js';

const {w,h,radius}=arenaWorld;
const ballRadius=15;
const goals=[[155,137],[1165,137],[155,683],[1165,683]].map(([x,y])=>({x,y,r:55}));

export function makeBomb(players,now) {
  return {holder:pick(players).id,until:now+4600,changed:now,blasts:0};
}

export function passBomb(s,holder,receiver,now,score) {
  if (s.bomb?.holder!==holder.id||now<s.bomb.changed+610||now>=s.bomb.until) return false;
  s.bomb.holder=receiver.id;
  s.bomb.changed=now;
  score(s,holder,2,now);
  arenaEffect(s,'pass',receiver,51,now);
  return true;
}

export function updateBomb(s,online,now,impact,score) {
  const bomb=s.bomb;
  if (!bomb||!online.length) return;
  const holder=online.find(p=>p.id===bomb.holder);
  if (holder&&now<bomb.until) return;
  const available=online.filter(p=>p!==holder);
  if (holder) {
    arenaEffect(s,'detonate',holder,135,now);
    impact(s,holder,holder,now);
    for (const p of available) if (s.active.has(p.id)) score(s,p,5,now);
    bomb.blasts++;
  }
  bomb.holder=pick(available.length?available:online).id;
  bomb.until=now+int(4500,6050);
  bomb.changed=now;
}

export function bombTarget(s,p) {
  const holder=s.players.find(other=>other.id===s.bomb.holder&&other.online);
  if (!holder) return safePoint(s,p,150);
  if (holder===p) {
    const choices=s.players.filter(other=>other.online&&other!==p).sort((a,b)=>distance(a,p)-distance(b,p));
    return choices[0]??safePoint(s,p,160);
  }
  const length=distance(p,holder)||1;
  return safePoint(s,{x:p.x+(p.x-holder.x)*300/length,y:p.y+(p.y-holder.y)*300/length},55);
}

export function makeBall(now) {
  return {x:w/2,y:h/2,vx:0,vy:0,touched:null,goal:pick(goals),nextGoal:now+10000,goals:0};
}

export function newGoal(ball,now) {
  ball.goal=pick(goals.filter(goal=>goal!==ball.goal));
  ball.nextGoal=now+9500;
}

export function ballTarget(s,p) {
  const ball=s.ball,goal=ball.goal;
  const separation=distance(ball,goal)||1;
  const back={x:ball.x-(goal.x-ball.x)*72/separation,y:ball.y-(goal.y-ball.y)*72/separation};
  return distance(p,back)<43?ball:back;
}

export function updateBall(s,online,seconds,now,score,announce) {
  const ball=s.ball;
  if (!ball) return;
  for (const p of online) {
    if (p.ballHit||p.dashUntil<=now||distance(p,ball)>radius+ballRadius+7) continue;
    const angle=Math.atan2(ball.y-p.y,ball.x-p.x);
    ball.touched=p.id;
    ball.vx=(Math.cos(p.angle)*.45+Math.cos(angle)*.55)*915;
    ball.vy=(Math.sin(p.angle)*.45+Math.sin(angle)*.55)*915;
    p.ballHit=true;
    arenaEffect(s,'kick',ball,55,now);
  }
  const x=ball.x+ball.vx*seconds,y=ball.y+ball.vy*seconds;
  if (x<ballRadius+24||x>w-ballRadius-24||blocked(s.layout,x,ball.y,ballRadius)) ball.vx*=-.84;
  else ball.x=x;
  if (y<ballRadius+24||y>h-ballRadius-24||blocked(s.layout,ball.x,y,ballRadius)) ball.vy*=-.84;
  else ball.y=y;
  const drag=.45**seconds;
  ball.vx*=drag;
  ball.vy*=drag;
  if (distance(ball,ball.goal)<ball.goal.r&&ball.touched) {
    const p=online.find(player=>player.id===ball.touched);
    if (p) {
      score(s,p,12,now);
      announce(s,'goal',`${p.name} 進球！ · 球門換邊`,now);
    }
    arenaEffect(s,'goal',ball.goal,95,now);
    Object.assign(ball,{x:w/2,y:h/2,vx:0,vy:0,touched:null,goals:ball.goals+1});
    newGoal(ball,now);
  } else if (now>=ball.nextGoal) {
    newGoal(ball,now);
    announce(s,'zone','球門換位 · 瞄準新的金圈！',now);
  }
}

export const objectiveFrame=(s,index)=>({
  bomb:s.bomb?[index(s.bomb.holder),s.bomb.until,s.bomb.blasts]:null,
  ball:s.ball?[...packetPoint(s.ball),...packetPoint(s.ball.goal),s.ball.goal.r,s.ball.goals]:null
});
