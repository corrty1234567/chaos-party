import { arenaCorePoints,arenaLayouts,arenaPowers,arenaWorld } from './arena-rules.js';
import { sound } from './audio.js';
import { drawArenaEffects,showBomb } from './arena-effects.js';
import { ArenaFeedback } from './arena-feedback.js';
import { dashCooldown } from './arena-motion.js';
import { ArenaPrediction,ArenaTimeline } from './arena-sync.js';

const {w,h,radius}=arenaWorld;
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
function setText(node,value) {
  if (node&&node.textContent!==String(value)) node.textContent=String(value);
}
const keyMap={w:'up',a:'left',s:'down',d:'right',arrowup:'up',arrowleft:'left',arrowdown:'down',arrowright:'right'};
const scenery=[[110,190,1],[215,685,3],[510,540,1],[710,105,1],[940,150,3],[1080,630,1],[1210,445,3],[800,713,1],[615,343,3],[1170,270,1],[360,124,1],[1000,454,1]];

function shape(ctx,x,y,width,height,r) {
  ctx.beginPath();ctx.roundRect(x,y,width,height,r);
}
function circle(ctx,x,y,r) {
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
}
function spark(ctx,x,y,r,points=4) {
  ctx.beginPath();
  for (let i=0;i<points*2;i++) {
    const angle=Math.PI*i/points-Math.PI/2;
    const size=i%2?r*.41:r;
    const dx=x+Math.cos(angle)*size,dy=y+Math.sin(angle)*size;
    if (i===0) ctx.moveTo(dx,dy); else ctx.lineTo(dx,dy);
  }
  ctx.closePath();
}
function crown(ctx,x,y) {
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle='#ffea87';
  ctx.strokeStyle='#ffad52';
  ctx.lineWidth=2.5;
  ctx.beginPath();
  ctx.moveTo(-16,8);ctx.lineTo(-20,-9);ctx.lineTo(-9,-4);ctx.lineTo(0,-15);ctx.lineTo(9,-4);ctx.lineTo(20,-9);ctx.lineTo(16,8);ctx.closePath();
  ctx.fill();ctx.stroke();
  ctx.fillStyle='#fa4976';circle(ctx,0,1,3.2);ctx.fill();
  ctx.restore();
}

class ArenaControls {
  constructor(send,canPlay,view,autoItem) {
    this.send=send;
    this.canPlay=canPlay;
    this.view=view;
    this.autoItem=autoItem;
    this.keys=new Set();
    this.axis={x:0,y:0};
    this.last='';
    this.sentAt=0;
    this.pointer=null;
    document.addEventListener('keydown',event=>this.key(event,true));
    document.addEventListener('keyup',event=>this.key(event,false));
    window.addEventListener('blur',()=>this.reset());
    document.addEventListener('visibilitychange',()=>{if (document.hidden) this.reset();});
    document.addEventListener('pointerdown',event=>this.pointerDown(event));
    document.addEventListener('pointermove',event=>this.pointerMove(event));
    for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,event=>this.pointerEnd(event));
  }

  key(event,pressed) {
    const name=event.key.toLowerCase(),direction=keyMap[name];
    if (!pressed&&direction&&this.keys.delete(direction)) this.emit({immediate:true});
    if (!this.canPlay()||event.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if (direction) {
      event.preventDefault();
      if (pressed&&!this.keys.has(direction)) {
        if (this.destination) this.axis={x:0,y:0};
        this.destination=null;
        this.keys.add(direction);
        this.emit({immediate:true});
      }
    } else if (pressed&&name==='e'&&!this.autoItem()) {
      event.preventDefault();
      if (!event.repeat) this.emit({item:true});
    } else if (pressed&&(name==='shift'||(name===' '&&!event.target.closest?.('button:focus-visible')))) {
      event.preventDefault();
      if (!event.repeat) this.emit({dash:true});
    }
  }

  vector() {
    const x=Number(this.keys.has('right'))-Number(this.keys.has('left'));
    const y=Number(this.keys.has('down'))-Number(this.keys.has('up'));
    return x||y?{x:x*100,y:y*100}:this.axis;
  }

  emit({dash=false,heartbeat=false,item=false,immediate=false}={}) {
    if (!this.canPlay()) return;
    const {x,y}=this.vector();
    const autoItem=this.autoItem();
    const signature=`${x},${y},${autoItem}`;
    if (!dash&&!item&&signature===this.last&&!(heartbeat&&(x||y))) return;
    const now=performance.now();
    if (!dash&&!item&&!immediate&&this.sendingMove&&(x||y)&&now-this.sentAt<42) return;
    this.last=signature;
    this.sentAt=now;
    this.sendingMove=Boolean(x||y);
    this.send({x,y,dash,item,autoItem});
  }

  frame(time) {
    if (this.pointerTarget||this.destination) this.aimAtPointer();
    this.emit({heartbeat:time-this.sentAt>120});
  }

  reset() {
    this.keys.clear();
    this.axis={x:0,y:0};
    this.pointer=null;
    this.pointerTarget=null;
    this.stickOrigin=null;
    this.destination=null;
    this.tapStart=null;
    this.paintStick();
    this.emit({immediate:true});
    this.last='';
  }

  paintStick() {
    const stick=document.querySelector('.arena-stick');
    if (!stick) return;
    stick.toggleAttribute('data-floating',Boolean(this.stickOrigin));
    if (this.stickOrigin) {
      stick.style.setProperty('--stick-x',this.stickOrigin.x+'px');
      stick.style.setProperty('--stick-y',this.stickOrigin.y+'px');
    }
    stick.querySelector('i').style.transform=`translate(${this.axis.x*.30}px,${this.axis.y*.30}px)`;
  }

  pointerDown(event) {
    if (!this.canPlay()||event.button!==0) return;
    const action=event.target.closest('[data-arena-dash],[data-arena-item]');
    if (action) {
      if (action.disabled) return;
      event.preventDefault();
      this.emit(action.hasAttribute('data-arena-item')?{item:true}:{dash:true});
      return;
    }
    const hud=event.target.closest('[data-arena-playable]');
    if (this.pointer!==null||!hud||event.target.closest('button,.arena-toolbar,.arena-meters,.arena-objective')) return;
    event.preventDefault();
    this.pointer=event.pointerId;
    const point={x:event.clientX,y:event.clientY};
    const isTouch=event.pointerType!=='mouse';
    this.destination=null;
    this.tapStart=this.view()?.tap?{...point,time:performance.now()}:null;
    this.pointerTarget=isTouch?null:point;
    this.stickOrigin=isTouch?point:null;
    hud.setPointerCapture(event.pointerId);
    this.pointerMove(event);
  }

  pointerMove(event) {
    if (event.pointerId!==this.pointer || !this.canPlay()) return;
    if (this.tapStart&&Math.hypot(event.clientX-this.tapStart.x,event.clientY-this.tapStart.y)>8) this.tapStart=null;
    if (this.pointerTarget) {
      this.pointerTarget={x:event.clientX,y:event.clientY};
      this.aimAtPointer();
      this.emit();
      return;
    }
    const x=event.clientX-this.stickOrigin.x,y=event.clientY-this.stickOrigin.y;
    const length=Math.hypot(x,y);
    const scale=length<5?0:100/Math.max(30,length);
    this.axis={x:Math.round(x*scale),y:Math.round(y*scale)};
    this.paintStick();
    this.emit();
  }

  pointerEnd(event) {
    if (event.pointerId!==this.pointer) return;
    const view=this.view();
    const tap=this.tapStart;
    if (event.type==='pointerup'&&tap&&view?.tap&&performance.now()-tap.time<300&&
        Math.hypot(event.clientX-tap.x,event.clientY-tap.y)<=8) {
      const margin=radius+30;
      this.destination={
        x:clamp((event.clientX-view.left)/view.scale,margin,w-margin),
        y:clamp((event.clientY-view.top)/view.scale,margin,h-margin)
      };
    }
    this.pointer=null;
    this.pointerTarget=null;
    this.stickOrigin=null;
    this.tapStart=null;
    this.axis={x:0,y:0};
    this.paintStick();
    if (this.destination) this.aimAtPointer();
    this.emit({immediate:true});
  }

  aimAtPointer() {
    const view=this.view();
    if (!view) return;
    const target=this.destination;
    const x=target?target.x-view.x:(this.pointerTarget.x-view.left)/view.scale-view.x;
    const y=target?target.y-view.y:(this.pointerTarget.y-view.top)/view.scale-view.y;
    const length=Math.hypot(x,y);
    const scale=length<16?0:100/Math.max(48,length);
    if (!scale) this.destination=null;
    this.axis={x:Math.round(x*scale),y:Math.round(y*scale)};
  }
}

export class ArenaStage {
  constructor(canvas,{send,canPlay,autoItem,serverNow}) {
    this.canvas=canvas;
    this.ctx=canvas.getContext('2d');
    this.prediction=new ArenaPrediction();
    this.timeline=new ArenaTimeline();
    this.serverNow=serverNow;
    this.controls=new ArenaControls(value=>send(this.prediction.input(value,performance.now())),
      ()=>this.live&&this.self>=0&&canPlay(),()=>this.pointerView,autoItem);
    this.lastTime=0;
    this.parties=[];
    this.feedback=new ArenaFeedback();
    this.starSprites=new Map();
    this.self=-1;
    this.layout=arenaLayouts[0];
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(time=>this.draw(time));
  }

  sync(room,memberId) {
    this.layout=arenaLayouts[room?.arenaLayout??0]??arenaLayouts[0];
    const isArena=room?.settings.mode==='arena';
    const key=isArena?`${room.code}:${room.matchId??'lobby'}:${room.round}`:'menu';
    if (key!==this.key) {
      this.key=key;
      this.frame=null;
      this.resetConnection();
      this.firstStar=false;
      this.feedback.reset();
      this.lastEffectId=0;
      this.self=-1;
      this.controls.reset();
    }
    const config=room?.screen?.arena;
    const live=Boolean(config);
    this.starSeries=Boolean(room?.starRound);
    if (this.live&&!live) this.controls.reset();
    this.live=live;
    if (config) {
      this.self=config.self;
      this.mode=room.game;
      this.parties=config.ids.map(id=>room.people.find(p=>p.id===id)??{name:'已離開',color:'#9ab4ce'});
      this.incoming(room.arenaFrame);
    } else if (isArena&&!this.frame) {
      this.parties=room.people.filter(p=>!p.spectator);
      this.self=this.parties.findIndex(p=>p.id===memberId);
    } else if (!isArena) {
      this.parties=[];
    }
  }

  resetConnection() {
    this.prediction.reset();
    this.timeline.reset();
    this.localDash=false;
  }

  incoming(frame) {
    if (!frame || (this.frame&&frame.time<=this.frame.time)) return;
    if (this.frame&&this.live) {
      const own=frame.players[this.self],old=this.frame.players[this.self];
      if (own&&old) {
        if (!own[10]&&(own[4]&1)&&!(old[4]&1)) sound('arenaDash');
        if ((own[4]&2)&&!(old[4]&2)) sound('arenaHit');
        if (own[6]>old[6]) sound('arenaBump');
        if (own[7]&&own[7]!==old[7]) sound('arenaPickup');
        if (own[8]>old[8]) sound('arenaPower');
        if (this.mode==='arena-stars'&&Math.trunc(own[3])>Math.trunc(old[3])) sound(own[9]>0&&own[9]%3===0?'combo':'arenaStar');
      }
      if (frame.crown?.[2]!==this.frame.crown?.[2]) sound('arenaCrown');
      if (frame.bomb?.[2]!==this.frame.bomb?.[2]) sound('arenaBoom');
      else if (frame.bomb?.[0]!==this.frame.bomb?.[0]) sound('arenaPass');
      const vaultLanded=this.frame.vaults?.some(vault=>this.frame.time<vault[3]&&frame.time>=vault[3]);
      if (vaultLanded||frame.ball?.[5]!==this.frame.ball?.[5]) sound('arenaGoal');
      if (frame.alert?.seq!==this.frame.alert?.seq) sound('arenaEvent');
      if (frame.core?.[3]&&!this.frame.core?.[3]) sound('arenaCore');
      this.effects(frame);
    }
    this.frame=frame;
    this.arrival=performance.now();
    this.timeline.push(frame,this.arrival);
    if (this.live) this.prediction.accept(frame,frame.players[this.self],this.layout,this.arrival,this.serverNow()-frame.time);
    this.updateHud();
  }

  effects(frame) {
    const coming=new Set(frame.stars.map(star=>star[0]));
    for (const [id,x,y,worth] of this.frame.stars) {
      if (coming.has(id)||this.reduced||worth===arenaCorePoints) continue;
      this.feedback.burst(x,y,worth===3?'#ffdb62':'#88edff',{count:worth===3?11:6});
    }
    for (const [i,p] of frame.players.entries()) {
      const gain=Math.floor(p[3])-Math.floor(this.frame.players[i]?.[3]??0);
      if (gain>0&&this.mode==='arena-stars') this.feedback.label(p[0],p[1]-45,'+'+gain,'#fff0b2',gain>=arenaCorePoints);
      if (gain>0&&p[9]>0&&p[9]%3===0) this.feedback.label(p[0],p[1]-71,`${p[9]} 連擊！`,'#abf7ff',true);
    }
    if (this.reduced) return;
    for (const [x,y,r,at] of this.frame.vaults??[]) {
      if (this.frame.time<at&&frame.time>=at) this.feedback.burst(x,y,'#ffd668',{count:32,radius:r*1.65,life:650,screen:true});
    }
    if (frame.core?.[3]&&!this.frame.core?.[3]) {
      this.feedback.burst(frame.core[0],frame.core[1],'#fff19b',{count:37,radius:178,life:690,screen:true});
    }
    for (const [kind,x,y,r,,id] of frame.effects??[]) {
      if (id<=this.lastEffectId) continue;
      this.lastEffectId=id;
      if (kind==='impact') this.feedback.burst(x,y,'#ff79ae',{count:18,radius:106,life:480});
      if (kind==='core') this.feedback.burst(x,y,'#ffce5e',{count:42,radius:202,life:700,screen:true});
      if (['goal','detonate','mine','shock'].includes(kind)) this.feedback.burst(x,y,'#ffb277',{count:20,radius:r*1.2,life:560});
    }
  }

  updateHud() {
    if (!this.hud?.box.isConnected) {
      const box=document.querySelector('[data-arena-hud]');
      if (!box) { this.hud=null;return; }
      const find=attribute=>box.querySelector(`[data-${attribute}]`);
      this.hud={box,points:find('arena-points'),lead:find('arena-lead'),event:find('arena-event'),first:find('star-first'),
        blue:find('blue-star'),gold:find('gold-star'),item:find('arena-item-slot'),charge:find('arena-charge')};
    }
    const {points,first,blue,gold,lead,event,item}=this.hud;
    if (!this.frame) return;
    const own=this.frame.players[this.self];
    setText(points,own?Math.floor(own[3]):'—');
    if (first) {
      if (own?.[3]>0) this.firstStar=true;
      first.hidden=this.firstStar;
    }
    const doubled=this.frame.double>this.frame.time;
    setText(blue,doubled?'+2':'+1');
    setText(gold,doubled?'+6':'+3');
    if (lead) {
      const top=this.frame.players.reduce((a,b,i)=>b[3]>this.frame.players[a][3]?i:a,0);
      setText(lead,this.frame.players[top][3]>0?`${this.parties[top]?.name??'—'} · ${Math.floor(this.frame.players[top][3])} 分`:'等你先得分');
    }
    if (event) {
      const live=this.frame.alert&&this.frame.alert.until>=this.frame.time;
      event.hidden=!live;
      if (live&&event.dataset.seq!==String(this.frame.alert.seq)) {
        setText(event,this.frame.alert.label);
        event.dataset.kind=this.frame.alert.kind;
        event.dataset.seq=this.frame.alert.seq;
      }
    }
    this.updateItem(item,own?.[7]);
  }

  updateItem(slot,id) {
    if (!slot||slot.dataset.power===(id??'')) return;
    const power=arenaPowers[id];
    const automatic=slot.hasAttribute('data-arena-item-auto');
    slot.dataset.power=id??'';
    if (!automatic) slot.disabled=!power;
    slot.style.setProperty('--power-color',power?.color??'#9bb2da');
    slot.querySelector('[data-item-name]').textContent=power?.name??(automatic?'道具自動':'撿道具');
    slot.querySelector('[data-item-icon]').textContent=power?.icon??'◇';
    slot.querySelector('[data-item-hint]').textContent=automatic
      ? (id==='blink'?'衝刺時觸發':power?'靠近對手觸發':'踩過就撿')
      : (power?(matchMedia('(pointer:coarse)').matches?'點擊使用':'E 使用'):'空');
    slot.title=power?.hint??'踩上彩色道具即可撿起';
    if (!automatic) slot.setAttribute('aria-label',power?`使用${power.name}，${power.hint}`:'道具槽目前是空的');
  }

  updateCooldown(ms) {
    const meter=this.hud?.charge;
    if (!meter) return;
    const fill=(1-clamp(ms/dashCooldown,0,1)).toFixed(2);
    if (meter.style.getPropertyValue('--charge')!==fill) meter.style.setProperty('--charge',fill);
    const ready=String(ms<=0);
    if (meter.dataset.ready!==ready) meter.dataset.ready=ready;
    const label=meter.querySelector('small');
    const text=ms>0?(ms/1000).toFixed(1)+' 秒':'可用';
    setText(label,text);
  }

  draw(time) {
    const dt=Math.min(42,time-this.lastTime || 16);
    this.lastTime=time;
    if (!document.hidden) {
      this.controls.frame(time);
      this.reduced=document.documentElement.classList.contains('reduced');
      this.paint(time,dt);
    }
    requestAnimationFrame(t=>this.draw(t));
  }

  paint(time,dt) {
    const ctx=this.ctx,dpr=Math.min(1.65,devicePixelRatio||1);
    const vw=innerWidth,vh=innerHeight;
    if (this.canvas.width!==Math.round(vw*dpr)||this.canvas.height!==Math.round(vh*dpr)) {
      this.canvas.width=Math.round(vw*dpr);
      this.canvas.height=Math.round(vh*dpr);
    }
    const scene=this.live?this.timeline.sample(time):null;
    const field=scene?.players??this.frame?.players??this.parties.map((p,i)=>{
      const position=i===0?[w/2,h/2]:[w/2+(i%4-1.5)*108,h/2+(Math.ceil(i/4)-2.5)*90];
      return [...position,0,0,p.online?4:0,0,0];
    });
    const predicted=this.live?this.prediction.sample(time):null;
    if (predicted&&field[this.self]) {
      const own=[...this.frame.players[this.self]];
      const dashing=predicted.dashUntil>time&&predicted.stunned<=time;
      if (dashing&&!this.localDash) {
        sound('arenaDash');
        if (!this.reduced) this.feedback.burst(predicted.x,predicted.y,'#aefaff',{count:10,radius:59,life:290});
      }
      this.localDash=dashing;
      own[0]=predicted.x;
      own[1]=predicted.y;
      own[2]=predicted.angle*100;
      own[4]=(own[4]&~3)|(dashing?1:0)|(predicted.stunned>time?2:0);
      field[this.self]=own;
    }
    const camera=vw/vh<1.1;
    const scale=camera?Math.max(.64,Math.min(vh/h,.93)):Math.min(vw/(w+58),vh/(h+48));
    const ownX=field[this.self]?.[0]??w/2;
    const ownY=field[this.self]?.[1]??h/2;
    const offsetX=camera?clamp(vw/2-ownX*scale,Math.min(0,vw-w*scale+24),24):(vw-w*scale)/2;
    const offsetY=camera?clamp(vh*.53-ownY*scale,Math.min(0,vh-h*scale+24),24):(vh-h*scale)/2;
    this.pointerView={x:ownX,y:ownY,left:offsetX,top:offsetY,scale,tap:this.starSeries};
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle='#11142f';ctx.fillRect(0,0,vw,vh);
    ctx.save();ctx.translate(offsetX,offsetY);ctx.scale(scale,scale);
    ctx.drawImage(this.floorTexture(),-14,-14);
    const gameTime=this.frame?(this.live?this.frame.time+Math.min(140,time-this.arrival):this.frame.time):0;
    if (this.frame) drawArenaEffects(ctx,this.frame,gameTime,time,this.reduced,scene?.ball??null);
    if (this.frame?.zone) this.drawZone(ctx,this.frame.zone);
    for (const hazard of this.frame?.hazards??[]) this.drawHazard(ctx,hazard,gameTime);
    for (const [id,x,y,worth] of this.frame?.stars??scenery.map((p,i)=>[i,...p])) this.drawStar(ctx,x,y,worth,time+id*61);
    if (this.live&&this.starSeries) this.drawStarGuide(ctx,field[this.self]);
    this.drawPlayers(ctx,field,gameTime);
    if (this.frame?.crown?.[2]===-1) crown(ctx,this.frame.crown[0],this.frame.crown[1]-6);
    this.feedback.paint(ctx,dt,this.reduced);
    ctx.restore();
    this.feedback.paintEdges(ctx,vw,vh,dt,this.reduced);
    if (camera&&this.live&&this.frame) {
      this.miniMap(ctx,vw,vh);
      this.targetArrow(ctx,vw,vh,offsetX,offsetY,scale);
    }
    if (this.live&&this.self>=0) {
      const left=predicted?predicted.nextDash-time:(this.frame?.players[this.self]?.[5]??0)-(time-(this.arrival??time));
      this.updateCooldown(Math.max(0,left));
    }
  }

  drawField(ctx) {
    const map=this.layout;
    shape(ctx,-14,-14,w+28,h+28,42);ctx.fillStyle='#090e2b';ctx.fill();
    shape(ctx,-7,-7,w+14,h+14,39);ctx.strokeStyle=map.edge;ctx.lineWidth=2;ctx.stroke();
    const turf=ctx.createLinearGradient(0,0,w,h);
    turf.addColorStop(0,map.floor);
    turf.addColorStop(.56,'#282a63');
    turf.addColorStop(1,'#141937');
    shape(ctx,0,0,w,h,38);ctx.fillStyle=turf;ctx.fill();
    ctx.save();ctx.clip();
    ctx.fillStyle='#a0c8ff08';
    for (let x=0;x<w;x+=176) ctx.fillRect(x,0,88,h);
    ctx.strokeStyle=map.grid+'68';
    ctx.lineWidth=1;
    ctx.beginPath();
    for (let x=0;x<w;x+=44) {
      ctx.moveTo(x,0);ctx.lineTo(x,h);
    }
    for (let y=0;y<h;y+=44) {
      ctx.moveTo(0,y);ctx.lineTo(w,y);
    }
    ctx.stroke();
    ctx.strokeStyle=map.edge+'4a';ctx.lineWidth=2;
    for (const r of [94,174,302]) {circle(ctx,w/2,h/2,r);ctx.stroke();}
    ctx.setLineDash([3,14]);
    ctx.beginPath();ctx.moveTo(w/2,38);ctx.lineTo(w/2,h-38);ctx.moveTo(40,h/2);ctx.lineTo(w-40,h/2);ctx.stroke();
    ctx.setLineDash([]);
    spark(ctx,w/2,h/2,73,4);ctx.fillStyle=map.edge+'28';ctx.fill();ctx.stroke();
    for (const [x,y] of map.points.slice(1)) {
      circle(ctx,x,y,49);ctx.strokeStyle=map.edge+'34';ctx.stroke();
      spark(ctx,x,y,16,4);ctx.fillStyle=map.edge+'37';ctx.fill();
    }
    ctx.restore();
    shape(ctx,21,21,w-42,h-42,25);ctx.strokeStyle=map.edge+'84';ctx.lineWidth=1.5;ctx.stroke();
    for (const y of [11,h-11]) {
      for (let x=95;x<w-40;x+=46) {
        ctx.fillStyle=x%3===0?'#ffd975':map.edge;
        ctx.fillRect(x,y,26,3);
      }
    }
    for (const [x,y,ww,hh] of map.walls) this.drawWall(ctx,x,y,ww,hh,map.edge);
    for (const [x,y] of [[49,49],[w-49,49],[w-49,h-49],[49,h-49]]) {
      ctx.strokeStyle=map.edge;ctx.lineWidth=5;circle(ctx,x,y,10);ctx.stroke();
    }
  }

  floorTexture() {
    if (this.renderedLayout===this.layout) return this.cachedFloor;
    const canvas=this.cachedFloor??document.createElement('canvas');
    canvas.width=w+28;canvas.height=h+28;
    const context=canvas.getContext('2d');
    context.translate(14,14);
    this.drawField(context);
    this.cachedFloor=canvas;
    this.renderedLayout=this.layout;
    return canvas;
  }

  drawWall(ctx,x,y,ww,hh,edge) {
    shape(ctx,x+4,y+7,ww,hh,10);ctx.fillStyle='#070e25a8';ctx.fill();
    shape(ctx,x,y,ww,hh,10);ctx.fillStyle='#324e83';ctx.fill();
    shape(ctx,x+5,y+5,ww-10,hh-10,8);ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();
    ctx.save();ctx.clip();
    ctx.strokeStyle='#aecbff23';ctx.lineWidth=6;
    for (let dx=-hh;dx<ww+hh;dx+=18) {
      ctx.beginPath();ctx.moveTo(x+dx,y+hh);ctx.lineTo(x+dx+hh,y);ctx.stroke();
    }
    ctx.restore();
    for (const xx of [x+11,x+ww-11]) for (const yy of [y+11,y+hh-11]) {
      circle(ctx,xx,yy,2.9);ctx.fillStyle='#c5d7fa';ctx.fill();
    }
  }

  drawStar(ctx,x,y,worth,time) {
    const key=worth===arenaCorePoints?'core':worth===3?'gold':'blue';
    let sprite=this.starSprites.get(key);
    if (!sprite) {
      sprite=document.createElement('canvas');
      const radius=key==='core'?59:key==='gold'?34:26;
      sprite.width=sprite.height=radius*2;
      const pen=sprite.getContext('2d');
      const gold=key!=='blue';
      const glow=pen.createRadialGradient(radius,radius,4,radius,radius,radius);
      glow.addColorStop(0,gold?'#ffbd5fae':'#59cfff8f');
      glow.addColorStop(1,'#ffffff00');
      circle(pen,radius,radius,radius);pen.fillStyle=glow;pen.fill();
      const size=key==='core'?34:gold?19:14;
      spark(pen,radius,radius,size,key==='core'?6:4);
      pen.fillStyle=gold?'#ffe48a':'#abecff';pen.fill();
      pen.strokeStyle=gold?'#fff8d5':'#ecfbff';pen.lineWidth=key==='core'?3:1.25;pen.stroke();
      spark(pen,radius,radius,size*.43,4);pen.fillStyle='#fffde9';pen.fill();
      this.starSprites.set(key,sprite);
    }
    const pulse=this.reduced?1:1+.075*Math.sin(time/(key==='core'?115:235));
    const size=sprite.width*pulse;
    ctx.drawImage(sprite,x-size/2,y-size/2,size,size);
  }

  drawStarGuide(ctx,own) {
    if (!own||!this.frame) return;
    const destination=this.controls.destination;
    const target=destination?[destination.x,destination.y]:!this.firstStar?this.nearestStar(own):null;
    if (!target) return;
    const [x,y]=target;
    ctx.save();
    circle(ctx,x,y,destination?12:30);
    ctx.strokeStyle=destination?'#e8fffc':'#ddf5ff';ctx.lineWidth=destination?3:2;
    if (!destination) ctx.setLineDash([5,5]);
    ctx.stroke();
    ctx.restore();
  }

  nearestStar(own) {
    let target=null,best=Infinity;
    for (const [,x,y] of this.frame.stars) {
      const distance=Math.hypot(x-own[0],y-own[1]);
      if (distance<best) {
        target=[x,y];
        best=distance;
      }
    }
    return target;
  }

  drawZone(ctx,[x,y,r]) {
    circle(ctx,x,y,r);ctx.fillStyle='#59ef9a38';ctx.fill();
    ctx.strokeStyle='#83ffc7';ctx.lineWidth=4;ctx.stroke();
    ctx.setLineDash([6,9]);circle(ctx,x,y,r-10);ctx.lineWidth=2;ctx.stroke();ctx.setLineDash([]);
    circle(ctx,x,y,17);ctx.stroke();
  }

  drawHazard(ctx,[x,y,r,at,until],now) {
    const impact=now>=at&&now<=until;
    circle(ctx,x,y,r);
    ctx.fillStyle=impact?'#fff1bba8':'#ff52774d';ctx.fill();
    ctx.strokeStyle=impact?'#fff4c5':'#ff8baa';ctx.lineWidth=impact?6:3;ctx.stroke();
    spark(ctx,x,y,impact?r*.74:16,4);ctx.fillStyle=impact?'#ffffdd':'#ff9eaf';ctx.fill();
  }

  drawPlayers(ctx,players,gameTime) {
    for (const [i,p] of players.entries()) {
      const [x,y]=p;
      const meta=this.parties[i]??{name:'玩家',color:'#a9d6ff'};
      const angle=p[2]/100,dash=p[4]&1,stun=p[4]&2,self=i===this.self;
      ctx.save();
      if (!(p[4]&4)) ctx.globalAlpha=.34;
      if (dash) {
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        ctx.fillStyle=self?'#b1fcffb8':meta.color+'a8';
        ctx.beginPath();ctx.moveTo(8,-19);ctx.lineTo(-88,-13);ctx.lineTo(-139,0);ctx.lineTo(-88,13);ctx.lineTo(8,19);ctx.closePath();ctx.fill();
        ctx.fillStyle='#ecfdff';
        ctx.beginPath();ctx.moveTo(10,-8);ctx.lineTo(-72,-6);ctx.lineTo(-122,0);ctx.lineTo(-64,6);ctx.lineTo(10,8);ctx.closePath();ctx.fill();
        ctx.restore();
      }
      if (p[4]&16) {
        circle(ctx,x,y,radius+11);ctx.strokeStyle='#ffdd80';ctx.lineWidth=2.8;ctx.stroke();
      }
      if (p[4]&8) {
        circle(ctx,x,y,radius+8);ctx.strokeStyle='#aefae4';ctx.lineWidth=3.7;ctx.stroke();
      }
      circle(ctx,x+3,y+6,radius+2);ctx.fillStyle='#080f2bb8';ctx.fill();
      circle(ctx,x,y,radius+(self?5:2));ctx.strokeStyle=self?'#edff76':'#192447';ctx.lineWidth=self?4:2;ctx.stroke();
      circle(ctx,x,y,radius);ctx.fillStyle=meta.color;ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#ffffffbb';ctx.stroke();
      ctx.save();
      ctx.translate(x,y);ctx.rotate(angle);
      shape(ctx,-8,-10,23,20,8);ctx.fillStyle=stun?'#7b245d':'#172346';ctx.fill();
      for (const eye of [-4.5,4.5]) {circle(ctx,6,eye,2.3);ctx.fillStyle=stun?'#ffb8d5':'#eefff9';ctx.fill();}
      ctx.restore();
      if (this.frame?.crown?.[2]===i) crown(ctx,x,y-radius-22);
      if (this.frame?.bomb?.[0]===i) showBomb(ctx,x,y-radius-24,this.frame.bomb[1],gameTime);
      ctx.textAlign='center';ctx.font=`${self?'900':'750'} 15px system-ui, sans-serif`;ctx.lineWidth=4;ctx.strokeStyle='#0d1737';ctx.fillStyle=self?'#f8ffb9':'#f0f5ff';
      const name=self&&this.starSeries?'你':[...meta.name].slice(0,12).join('');
      ctx.strokeText(name,x,y+radius+20,130);ctx.fillText(name,x,y+radius+20,130);
      if (self) {
        ctx.beginPath();ctx.moveTo(x-6,y-radius-11);ctx.lineTo(x+6,y-radius-11);ctx.lineTo(x,y-radius-5);
        ctx.closePath();ctx.fill();
      }
      ctx.restore();
    }
  }

  miniMap(ctx,vw,vh) {
    const ww=87,hh=54,x=vw-101,y=Math.max(65,vh-230);
    shape(ctx,x,y,ww,hh,7);ctx.fillStyle='#101d3be8';ctx.fill();ctx.strokeStyle='#83b8ff';ctx.lineWidth=1;ctx.stroke();
    if (this.frame.zone) {
      const [zoneX,zoneY,r]=this.frame.zone;
      circle(ctx,x+ww*zoneX/w,y+hh*zoneY/h,r*ww/w);
      ctx.fillStyle='#8dffbc65';ctx.fill();
    }
    const feature=this.objectiveTarget();
    if (feature&&!this.frame.zone) {
      const target=feature.point;
      circle(ctx,x+ww*target[0]/w,y+hh*target[1]/h,4);
      ctx.fillStyle=feature.color;ctx.fill();
    }
    for (const [i,p] of this.frame.players.entries()) {
      circle(ctx,x+ww*p[0]/w,y+hh*p[1]/h,i===this.self?3:2);
      ctx.fillStyle=i===this.self?'#ffed96':this.parties[i]?.color??'#c0d2ee';ctx.fill();
    }
  }

  targetArrow(ctx,vw,vh,offsetX,offsetY,scale) {
    const feature=this.objectiveTarget();
    if (!feature) return;
    const target=feature.point;
    const x=offsetX+target[0]*scale,y=offsetY+target[1]*scale;
    if (x>14&&x<vw-14&&y>12&&y<vh-15) return;
    const angle=Math.atan2(y-vh*.53,x-vw/2);
    const anchorX=clamp(x,19,vw-19),anchorY=clamp(y,155,Math.max(155,vh-155));
    ctx.save();ctx.translate(anchorX,anchorY);ctx.rotate(angle);
    ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(-8,-7);ctx.lineTo(-4,0);ctx.lineTo(-8,7);ctx.closePath();
    ctx.fillStyle=feature.color;ctx.strokeStyle='#122549';ctx.lineWidth=2;
    ctx.fill();ctx.stroke();ctx.restore();
  }

  objectiveTarget() {
    const frame=this.frame;
    if (frame.core) return {point:frame.core,color:'#ffcf58'};
    if (this.starSeries) {
      const own=frame.players[this.self];
      const vault=frame.vaults?.reduce((closest,entry)=>{
        if (!closest||!own) return closest??entry;
        return Math.hypot(entry[0]-own[0],entry[1]-own[1])<Math.hypot(closest[0]-own[0],closest[1]-own[1])?entry:closest;
      },null);
      if (vault) return {point:vault,color:'#ffeb91'};
    }
    if (frame.zone) return {point:frame.zone,color:'#9bffce'};
    if (frame.crown) {
      const point=frame.crown[2]<0?frame.crown:frame.players[frame.crown[2]];
      return {point,color:'#ffeb91'};
    }
    if (frame.ball) return {point:frame.ball.slice(2,4),color:'#ffeb91'};
    if (frame.bomb?.[0]>=0) return {point:frame.players[frame.bomb[0]],color:'#ffb1ce'};
    return null;
  }
}
