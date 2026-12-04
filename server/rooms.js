import { randomUUID,randomBytes } from 'node:crypto';
import { avatars,colors,categories,defaults,reactions,stickers,items } from '../public/catalog.js';
import { games as classicGames } from './games/index.js';
import { arenaGames } from './games/arena.js';
import { starArenaLayout,starRoundFor } from '../public/arena-rules.js';
import { int,pick,shuffle } from './games/common.js';
import { board,rankRound,awards } from './results.js';

const phases={selection:23000,roll:2400,tutorial:42000,countdown:3000,result:20000};
const arenaPhases={selection:16000,roll:850,tutorial:17000,countdown:3000,result:8000};
const isStarSeries=room=>room.settings.mode==='arena'&&room.settings.arenaSet==='stars';
const roundLayout=room=>isStarSeries(room)?starArenaLayout:((room.arenaLayout??0)+Math.max(0,room.round-1))%starArenaLayout;
const games={...classicGames,...arenaGames};
const pace={fast:.78,standard:1,relaxed:1.16};
const difficulties=['easy','normal','hard'];
const own=(object,key)=>typeof key==='string' && Object.hasOwn(object,key);
const subset=(players)=>players.filter(p=>!p.spectator);
const fail=message=>{throw new Error(message);};

function cleanName(value) {
  const name=typeof value==='string'?value.normalize('NFC').replace(/[\p{C}]/gu,'').trim():'';
  if (!name || [...name].length>18) fail('請輸入 1～18 字的暱稱。');
  return name;
}
function identity(input) {
  return {
    name:cleanName(input.name),
    avatar:avatars.includes(input.avatar)?input.avatar:avatars[0],
    color:colors.includes(input.color)?input.color:colors[0]
  };
}
function player(input,now,extra={}) {
  return {...identity(input),id:randomUUID(),token:randomBytes(24).toString('base64url'),joined:now,lastChat:0,score:0,ready:false,bot:false,spectator:false,online:true,left:false,inventory:[],effects:[],stats:{},used:-1,rtt:null,...extra};
}
function settings(input) {
  if (!input || typeof input!=='object') fail('設定格式錯誤。');
  const clean={};
  const values={mode:['arena','classic'],arenaSet:['stars','mixed'],category:['all',...Object.keys(categories)],selection:['random','manual','vote'],difficulty:difficulties,multiplier:['fixed','rising'],pace:Object.keys(pace)};
  for (const [key,value] of Object.entries(input)) {
    if (!own(defaults,key)) continue;
    if (key==='max' && Number.isInteger(value) && value>=2 && value<=16) clean[key]=value;
    if (key==='rounds' && Number.isInteger(value) && value>=3 && value<=50) clean[key]=value;
    if (values[key]?.includes(value)) clean[key]=value;
    if (typeof defaults[key]==='boolean' && typeof value==='boolean') clean[key]=value;
  }
  return clean;
}

export class Rooms {
  constructor({send,drop,now=Date.now,hostGrace=15000,scale=1,idle=20*60*1000,lobbyGrace=90000}={}) {
    Object.assign(this,{send,drop,now,hostGrace,scale,idle,lobbyGrace});
    this.rooms=new Map();
    this.connections=new Map();
  }

  receive(connection,message) {
    const now=this.now();
    const {type,request}=message;
    if (type==='sync') return this.send(connection,{type:'sync',request,serverNow:now});
    try {
      if (['create','join','resume','practice'].includes(type)) this.enter(connection,message,now);
      else {
        const session=this.connections.get(connection);
        if (!session) fail('請先加入房間。');
        const changed=this.command(session.room,session.player,message,now);
        if (type!=='leave'&&changed!==false) this.publish(session.room);
      }
      if (request!==undefined) this.send(connection,{type:'ack',request});
    } catch (error) {
      this.send(connection,{type:'error',request,message:error.message,code:type==='resume'?'SESSION_EXPIRED':undefined});
    }
  }

  enter(connection,message,now) {
    if (this.connections.has(connection)) fail('請先離開目前的房間。');
    const {type,code,token}=message;
    let room;
    let member;
    if (type==='create'||type==='practice') {
      if (this.rooms.size>=500) fail('伺服器房間已滿，請稍後再試。');
      if (type==='practice' && message.game && !own(games,message.game)) fail('找不到這個迷你遊戲。');
      let roomCode;
      do { roomCode=String(int(100000,999999)); } while (this.rooms.has(roomCode));
      member=player(message,now);
      room={code:roomCode,created:now,seen:now,host:member.id,phase:'lobby',practice:type==='practice',settings:{...defaults},players:[member],locked:false,round:0,chat:[],usedGames:new Set(),next:{},dirty:true,deadline:null};
      if (type==='create'&&message.mode==='classic') room.settings.mode='classic';
      this.rooms.set(roomCode,room);
      if (room.practice) {
        room.settings={...room.settings,max:4,rounds:message.game?1:3,multiplier:'fixed'};
        if (message.game && classicGames[message.game]) room.settings.mode='classic';
        if (message.game&&message.game!=='arena-stars') room.settings.arenaSet='mixed';
        if (room.settings.mode==='classic') Object.assign(room.settings,{chaos:false,items:false});
        room.practiceGame=message.game;
        this.addBot(room,now);
        this.addBot(room,now);
        this.addBot(room,now);
        member.ready=true;
      }
    } else {
      if (typeof code!=='string'||!/^\d{6}$/.test(code)) fail('請輸入六位數房間代碼。');
      room=this.rooms.get(code);
      if (!room) fail('找不到這個房間。請確認代碼是否正確。');
      if (type==='resume') {
        member=room.players.find(p=>p.token===token && !p.left && !p.bot);
        if (!member) fail('原本的房間工作階段已結束。');
        if (member.socket) {
          this.connections.delete(member.socket);
          this.send(member.socket,{type:'exit',message:'此玩家已在另一個分頁連線。'});
          this.drop?.(member.socket);
        }
      } else {
        if (room.practice) fail('這是單人練習房。');
        if (room.locked) fail('房間已鎖定。');
        if (room.players.length>=64) fail('房間觀戰名額已滿。');
        const spectator=Boolean(message.spectator);
        if (!spectator && room.phase!=='lobby') fail('比賽進行中，可切換成觀戰後加入。');
        if (!spectator && subset(room.players).length>=room.settings.max) fail('遊玩名額已滿，可切換成觀戰後加入。');
        member=player(message,now,{spectator});
        room.players.push(member);
      }
    }
    member.online=true;
    member.socket=connection;
    member.offlineAt=null;
    if (type==='resume'&&room.phase==='play') games[room.game].reconnect?.(room.gameState,member.id);
    room.seen=now;
    this.connections.set(connection,{room,player:member});
    this.send(connection,{type:'session',code:room.code,token:member.token,id:member.id});
    if (type==='practice') this.begin(room,now);
    this.publish(room);
  }

  addBot(room,now) {
    if (!room.settings.ai) fail('請先開啟 AI 玩家。');
    if (subset(room.players).length>=room.settings.max) fail('遊玩名額已滿。');
    const used=new Set(room.players.map(p=>p.name));
    let index=1;
    while (used.has('電腦 '+index)) index++;
    room.players.push(player({name:'電腦 '+index,avatar:'🤖',color:colors[index%colors.length]},now,{bot:true,ready:true}));
  }

  command(room,p,m,now) {
    const host=room.host===p.id;
    const lobby=room.phase==='lobby';
    const target=()=>room.players.find(x=>x.id===m.target&&!x.left);
    const requireHost=()=>{if (!host) fail('此操作限房主使用。');};
    switch (m.type) {
      case 'leave': this.remove(room,p,now); return;
      case 'chat': {
        if (now-p.lastChat<800) fail('訊息太快了，請稍等一下。');
        const stickersOnly=m.reaction==='sticker';
        let content;
        if (stickersOnly) content=stickers.find(([,emoji])=>emoji===m.text)?.[1];
        else if (m.reaction) content=reactions.find(emoji=>emoji===m.text);
        else if (typeof m.text==='string') content=m.text.replace(/[\p{C}]/gu,'').trim().slice(0,180);
        if (!content) fail('請輸入訊息。');
        p.lastChat=now;
        room.chat.push({key:randomUUID(),name:p.name,avatar:p.avatar,color:p.color,text:content,at:now,reaction:Boolean(m.reaction),sticker:stickersOnly});
        if (room.chat.length>45) room.chat.shift();
        break;
      }
      case 'ready':
        if (!lobby || p.spectator) fail('只有大廳中的玩家能準備。');
        p.ready=!p.ready;
        break;
      case 'profile':
        if (!lobby) fail('請在大廳更改角色。');
        Object.assign(p,identity(m));
        break;
      case 'mode':
        if (!lobby || host) fail('目前不能切換觀戰。');
        if (p.spectator && subset(room.players).length>=room.settings.max) fail('遊玩名額已滿。');
        p.spectator=!p.spectator;
        p.ready=false;
        break;
      case 'settings': {
        requireHost();
        if (!lobby) fail('請在大廳調整房間規則。');
        const changes=settings(m.values);
        const pending={...room.settings,...changes};
        const players=subset(room.players).filter(x=>pending.ai||!x.bot);
        if (pending.max<players.length) fail('新上限低於房間現有玩家數。');
        if (!pending.ai) room.players=room.players.filter(x=>!x.bot);
        room.settings=pending;
        break;
      }
      case 'lock': requireHost(); room.locked=!room.locked; break;
      case 'bot': requireHost(); if (!lobby) fail('比賽進行中。'); this.addBot(room,now); break;
      case 'kick': {
        requireHost();
        const other=target();
        if (!other || other===p) fail('玩家不存在。');
        this.remove(room,other,now,'你已被房主移出房間。');
        break;
      }
      case 'transfer': {
        requireHost();
        const other=target();
        if (!other?.online || other.bot || other.spectator) fail('請選擇線上的真人玩家。');
        room.host=other.id;
        break;
      }
      case 'start': {
        requireHost();
        if (!lobby) fail('比賽已開始。');
        const players=subset(room.players);
        if (players.length<2) fail('至少需要兩名玩家，可以加入 AI 補位。');
        if (players.some(x=>!x.ready || !x.online)) fail('請等所有玩家連線且準備完成。');
        this.begin(room,now);
        break;
      }
      case 'pick':
        if (room.phase!=='selection'||!room.options.includes(m.game) || !room.match.includes(p)) fail('這個選擇已失效。');
        if (room.chooser) {
          if (p.id!==room.chooser) fail('只有本輪指定玩家可選擇。');
          this.roll(room,m.game,now);
        } else {
          room.votes.set(p.id,m.game);
        }
        break;
      case 'advance': {
        if (m.round!==room.round || m.phase!==room.phase || !['tutorial','result'].includes(room.phase) || !room.match.includes(p)) {
          fail('這個畫面已經結束。');
        }
        room.confirmed.add(p.id);
        if (this.allConfirmed(room,now)) this.nextStep(room,now);
        break;
      }
      case 'input': {
        if (room.phase!=='play'||!room.match.includes(p)||m.round!==room.round||now>=room.gameState.end) fail('這輪操作已失效。');
        const game=games[room.game];
        room.gameState.now=now;
        const adjusted=Math.max(room.gameState.start,now-Math.min(120,(p.rtt??0)/2));
        if (game.arena) {
          if (game.input(room.gameState,p.id,m.value,room.context,adjusted,m.stage)) room.seen=now;
          return false;
        }
        if (!game.input(room.gameState,p.id,m.value,room.context,adjusted,m.stage)) {
          if (['maze','territory','clicks','stars'].includes(room.game)) return false;
          fail('這個操作不可用或已提交。');
        }
        break;
      }
      case 'item': this.useItem(room,p,m,now); break;
      case 'lobby':
        requireHost();
        if (room.phase!=='final') fail('比賽尚未結束。');
        room.players=room.players.filter(x=>!x.left);
        for (const x of room.players) {
          if (x.bot) { x.ready=true; continue; }
          x.ready=false;
        }
        room.phase='lobby';
        room.deadline=null;
        room.round=0;
        break;
      case 'replay':
        requireHost();
        if (!['lobby','final'].includes(room.phase)) fail('比賽尚未結束。');
        if (lobby) fail('請先在大廳準備。');
        if (subset(room.players).filter(x=>x.online&&!x.left).length<2) fail('至少需要兩名線上玩家。');
        room.players=room.players.filter(x=>!x.left);
        this.begin(room,now);
        break;
      default: fail('未知的操作。');
    }
    room.seen=now;
  }

  useItem(room,p,m,now) {
    if (!room.settings.items||p.spectator||!room.match?.includes(p)||!p.inventory.includes(m.item)) fail('這個道具不可用。');
    const phase=room.phase;
    if (phase==='result'&&room.round===room.settings.rounds) fail('所有回合已完成。');
    const round=phase==='result'?room.round+1:room.round;
    const onWheel=phase==='roll'&&(m.item==='veto'||(m.item==='reroll'&&room.game==='boxes'));
    if ((phase!=='result'&&!onWheel)||p.used===round) fail('每輪最多使用一個道具，請在結算或符合條件的轉盤畫面使用。');
    if (m.item==='reroll'&&!onWheel) fail('請在神秘盲盒的轉盤畫面使用轉運卡。');
    if (m.item==='veto') {
      if (phase!=='roll') fail('請在下一輪的轉盤畫面使用。');
      const alternatives=this.options(room).filter(id=>id!==room.game);
      if (!alternatives.length) fail('目前沒有其他可替換的遊戲。');
      this.roll(room,pick(alternatives),now);
      p.stats.disrupt=(p.stats.disrupt??0)+1;
    } else if (m.item==='steal') {
      const target=room.match.find(x=>x.id===m.target && x!==p && x.online);
      if (!target || !target.score) fail('請選擇目前仍有積分的線上對手。');
      if (!this.block(target,['shield','lock'],round)) {
        const amount=Math.min(target.score,30);
        target.score-=amount;
        p.score+=amount;
        p.stats.disrupt=(p.stats.disrupt??0)+1;
        target.stats.negative=(target.stats.negative??0)+1;
        room.result.notes.unshift(`${p.name} 從 ${target.name} 偷走 ${amount} 分。`);
      } else room.result.notes.unshift(`${target.name} 擋下了 ${p.name} 的小偷卡。`);
    } else {
      p.effects.push({id:m.item,round:['shield','lock'].includes(m.item)?Infinity:round});
    }
    p.inventory.splice(p.inventory.indexOf(m.item),1);
    p.used=round;
  }

  block(p,types,round) {
    const index=p.effects.findIndex(x=>types.includes(x.id)&&x.round>=round);
    if (index<0) return false;
    p.effects.splice(index,1);
    return true;
  }

  begin(room,now) {
    room.match=subset(room.players).filter(p=>p.online&&!p.left);
    for (const p of room.match) Object.assign(p,{score:0,inventory:[],effects:[],stats:{},used:-1});
    room.matchId=randomUUID();
    room.round=0;
    room.next={};
    room.result=null;
    room.final=null;
    room.lastTrivia=null;
    room.categoryCount={};
    room.learnedArenas=new Set();
    room.arenaLayout=int(0,starArenaLayout-1);
    room.lastArenaFrame=null;
    room.usedGames.clear();
    this.prepare(room,now);
  }

  options(room) {
    const count=room.match.length;
    const pool=room.settings.mode==='arena'?arenaGames:classicGames;
    const available=Object.values(pool).filter(g=>g.min<=count&&g.max>=count&&(g.arena||room.settings.category==='all'||g.category===room.settings.category));
    const fresh=available.filter(g=>!room.usedGames.has(g.id));
    const alternatives=available.filter(g=>g.id!==room.game);
    return (fresh.length?fresh:alternatives.length?alternatives:available).map(g=>g.id);
  }

  prepare(room,now) {
    room.round++;
    room.mods=room.next;
    room.next={};
    room.starRound=isStarSeries(room)?starRoundFor(room.round,room.settings.rounds):null;
    if (room.starRound) {
      this.roll(room,'arena-stars',now);
      if (!room.practice) {
        room.phase='countdown';
        room.deadline=now+this.ms(room,'countdown');
      }
      return;
    }
    if (room.settings.mode==='arena'&&room.usedGames.size>=Object.keys(arenaGames).length) {
      room.usedGames.clear();
      room.usedGames.add(room.game);
    }
    room.options=shuffle(this.options(room));
    const mode=room.mods.chooser?'manual':room.mods.vote?'vote':room.settings.selection;
    if (room.practiceGame || mode==='random') return this.roll(room,room.practiceGame??this.randomGame(room),now);
    room.chooser=mode==='manual'?(room.mods.chooser??room.host):null;
    room.votes=new Map();
    room.deadline=now+this.ms(room,'selection');
    room.phase='selection';
  }

  randomGame(room) {
    if (room.settings.mode==='arena') {
      const left=room.settings.rounds-room.round;
      if ((room.round===1||left===0)&&room.options.includes('arena-stars')) return 'arena-stars';
      if (left===1&&room.settings.rounds>5) return room.options.find(id=>id!=='arena-stars')??room.options[0];
      return room.options[0];
    }
    if (room.settings.category!=='all') return room.options[0];
    const openers=new Set(['stars','rush','shapes','minority','roulette']);
    const options=room.round===1?room.options.filter(id=>openers.has(id)&&(id!=='minority'||room.match.length>2)):room.options;
    const available=options.length?options:room.options;
    const count=id=>room.categoryCount[games[id].category]??0;
    const fewest=Math.min(...available.map(count));
    return available.find(id=>count(id)===fewest);
  }

  roll(room,id,now) {
    room.game=id;
    room.phase='roll';
    room.deadline=now+this.ms(room,'roll');
    const left=room.settings.rounds-room.round;
    room.multiplier=(room.settings.multiplier==='rising'?(left===0?2:left===1?1.5:1):1)*(room.mods.double?2:1);
  }

  ms(room,phase) {
    if (room.starRound&&phase==='result') return Math.round(5200*pace[room.settings.pace]*this.scale);
    const timings=room.settings.mode==='arena'?arenaPhases:phases;
    const delay=phase==='tutorial'&&room.settings.mode==='arena'&&room.learnedArenas.has(room.game)?8500:timings[phase];
    return Math.round(delay*pace[room.settings.pace]*this.scale);
  }

  beginPause(room,phase,now) {
    room.phase=phase;
    room.confirmed=new Set();
    room.earliestAdvance=now+Math.round(1200*this.scale);
    room.deadline=room.practice?null:now+this.ms(room,phase);
  }

  waitingPlayers(room) {
    return room.match.filter(p=>p.online&&!p.bot&&!p.left);
  }

  allConfirmed(room,now) {
    if (now<room.earliestAdvance) return false;
    const eligible=this.waitingPlayers(room);
    return eligible.length>0 && eligible.every(p=>room.confirmed.has(p.id));
  }

  nextStep(room,now) {
    if (room.phase==='tutorial') {
      room.phase='countdown';
      room.deadline=now+this.ms(room,'countdown');
    } else if (room.round===room.settings.rounds) this.conclude(room,now);
    else this.prepare(room,now);
  }

  play(room,now) {
    room.phase='play';
    room.usedGames.add(room.game);
    const game=games[room.game];
    if (game.arena) room.learnedArenas.add(room.game);
    room.categoryCount[game.category]=(room.categoryCount[game.category]??0)+1;
    const level=room.mods.hard?Math.min(2,difficulties.indexOf(room.settings.difficulty)+1):difficulties.indexOf(room.settings.difficulty);
    const seconds=Math.min(90,Math.max(15,(room.starRound?.seconds??game.seconds)*pace[room.settings.pace]*[1.1,1,.9][level]));
    room.deadline=now+Math.ceil(seconds*1000*this.scale);
    room.context={
      players:room.match,start:now,end:room.deadline,difficulty:difficulties[level],lastTrivia:room.lastTrivia,
      arenaLayout:roundLayout(room),starRound:room.starRound,opening:room.round===1,
      items:room.settings.items,chaos:room.settings.chaos,final:room.round===room.settings.rounds,
      rememberTrivia:question=>{room.lastTrivia=question;},
      hasEffect:(id,e)=>room.match.find(p=>p.id===id).effects.some(x=>x.id===e&&x.round>=room.round),
      blockSwap:id=>this.block(room.match.find(p=>p.id===id),['lock','shield'],room.round)
    };
    room.gameState=game.init(room.context);
    room.lastArenaFrame=game.arena?game.frame(room.gameState):null;
    room.botAt=new Map(room.match.filter(p=>p.bot&&!game.arena).map(p=>[p.id,now+int(350,1600)*this.scale]));
  }

  finish(room,now) {
    const game=games[room.game];
    const result=game.result(room.gameState);
    const previous=board(room.match);
    const rows=rankRound(room.match,result,room.multiplier,room.round);
    const newBoard=board(room.match);
    for (const p of room.match) {
      const row=rows.find(x=>x.id===p.id);
      for (const [stat,value] of Object.entries(result.stats[p.id])) {
        if (['math','timer'].includes(stat)) p.stats[stat]=Math.max(value,p.stats[stat]??0);
        else p.stats[stat]=(p.stats[stat]??0)+value;
      }
      if (['luck','survival','reflex'].includes(game.category) && row.rank!==null && !result.noPoints) {
        const key=game.category==='reflex'?'reaction':game.category;
        const normalizedRank=Math.round(20+80*(room.match.length-row.rank)/Math.max(1,room.match.length-1));
        p.stats[key]=(p.stats[key]??0)+normalizedRank;
      }
      const old=previous.find(x=>x.id===p.id).rank;
      const current=newBoard.find(x=>x.id===p.id).rank;
      if (room.round===1) p.firstRank=current;
      if (old>current && room.round>1) p.stats.rise=Math.max(old-current,p.stats.rise??0);
      p.effects=p.effects.filter(x=>x.round>room.round);
      if (!room.starRound&&!p.bot&&room.settings.items&&row.rank!==null&&!result.noPoints&&(row.rank===1||room.round%2===0)&&p.inventory.length<3) {
        p.inventory.push(pick(Object.keys(items).filter(id=>!game.arena||id!=='reroll')));
      }
    }
    const spotlight=rows.find(x=>x.rank!==null);
    room.result={rows,previous,notes:[...result.notes],spotlight:spotlight&&!result.noPoints?room.match.find(p=>p.id===spotlight.id).name:null,event:null};
    if (!room.starRound&&room.round<room.settings.rounds&&room.settings.chaos) this.chaos(room);
    game.cleanup(room.gameState);
    room.gameState=null;
    room.context=null;
    room.botAt=null;
    this.beginPause(room,'result',now);
  }

  chaos(room) {
    if (int(1,100)>42) return;
    const ranking=board(room.match);
    const first=room.match.find(p=>p.id===ranking[0].id);
    const humans=room.match.filter(p=>!p.bot&&p.online);
    const last=[...ranking].reverse().find(p=>humans.some(h=>h.id===p.id));
    const lucky=pick(room.match);
    const rebound=ranking.slice(Math.floor(ranking.length/2));
    const events=[
      ['雙倍狂歡','下一輪全員積分加倍。',()=>{room.next.double=true;}],
      ['逆風翻盤','排名後半的玩家下一輪獲得 1.5 倍。',()=>{for (const row of rebound) room.match.find(p=>p.id===row.id).effects.push({id:'underdog',round:room.round+1});}],
      ['首富稅',`${first.name} 繳交 5% 積分，最多 50 分。護盾可抵擋。`,()=>{
        const loss=Math.min(50,Math.round(first.score*.05));
        if (loss&&!this.block(first,['shield'],room.round)) {first.score-=loss;first.stats.negative=(first.stats.negative??0)+1;}
      }],
      ['全員發財','每位玩家增加 50 分。',()=>{for (const p of room.match) p.score+=50;}],
      ['幸運降臨',`${lucky.name} 獲得 50 分。`,()=>{lucky.score+=50;}],
      ['自由選擇',last?`下一輪由 ${last.name} 選遊戲。`:'下一輪由全體投票。',()=>{if (last) room.next.chooser=last.id; else room.next.vote=true;}],
      ['民主時刻','下一輪由全體投票選遊戲。',()=>{room.next.vote=true;}],
      ['地獄難度','下一輪提高難度。',()=>{room.next.hard=true;}],
      ['排名隱藏','下一輪暫時隱藏總排行榜。',()=>{room.next.hidden=true;}],
      ['平靜時刻','這次沒有額外效果。',()=>{}]
    ];
    const [name,description,apply]=pick(events);
    apply();
    room.result.event={name,description};
  }

  conclude(room,now) {
    const ranking=board(room.match);
    for (const p of room.match) p.stats.fall=Math.max(0,ranking.find(x=>x.id===p.id).rank-(p.firstRank??1));
    room.final={id:room.matchId,at:now,rounds:room.round,ranking,awards:awards(room.match,ranking)};
    room.phase='final';
    room.deadline=null;
  }

  tick(now=this.now()) {
    for (const room of this.rooms.values()) {
      this.transfer(room,now);
      const humans=room.players.filter(p=>!p.bot);
      if (!humans.some(p=>p.online) && now-room.seen>=this.idle) {
        if (room.gameState) games[room.game].cleanup(room.gameState);
        this.rooms.delete(room.code);
        continue;
      }
      if (room.phase==='lobby') {
        const keep=room.players.filter(p=>p.online||now-(p.offlineAt??now)<this.lobbyGrace);
        if (keep.length!==room.players.length) { room.players=keep; room.dirty=true; }
      } else if (room.phase==='play') {
        const game=games[room.game];
        const s=room.gameState;
        if (game.tick(s,room.context,now)) {
          if (game.arena) {
            room.lastArenaFrame=game.frame(s);
            this.publishArena(room);
          } else room.dirty=true;
        }
        if (!s.done) {
          for (const [id,due] of room.botAt) {
            if (now<due) continue;
            const value=game.bot(s,id,room.context);
            if (value!==undefined && game.input(s,id,value,room.context,now,s.stage)) room.dirty=true;
            const delays=game.type==='staged'?[1200,2200]:room.game==='maze'?[200,420]:room.game==='clicks'?[140,215]:[300,900];
            room.botAt.set(id,now+int(...delays)*this.scale);
          }
        }
        if (s.done) { this.finish(room,now); room.dirty=true; }
      } else if (['tutorial','result'].includes(room.phase) &&
        (this.allConfirmed(room,now) || (room.deadline!==null && now>=room.deadline))) {
        this.nextStep(room,now);
        room.dirty=true;
      } else if (room.deadline!==null && now>=room.deadline) {
        if (room.phase==='selection') {
          const tally=room.options.map(id=>[id,[...room.votes.values()].filter(x=>x===id).length]).sort((a,b)=>b[1]-a[1]);
          this.roll(room,pick(tally.filter(x=>x[1]===tally[0][1]))[0],now);
        } else if (room.phase==='roll') {
          this.beginPause(room,'tutorial',now);
        } else if (room.phase==='countdown') this.play(room,now);
        room.dirty=true;
      }
      if (room.dirty) this.publish(room);
    }
  }

  transfer(room,now) {
    const host=room.players.find(p=>p.id===room.host);
    if (host?.online || (host&&!host.left&&now-(host.offlineAt??now)<this.hostGrace)) return;
    let candidate=room.players.find(p=>p.online&&!p.spectator&&!p.bot);
    if (!candidate && ['lobby','final'].includes(room.phase)) {
      candidate=room.players.find(p=>p.online&&!p.bot);
      if (candidate) {
        if (subset(room.players).length>=room.settings.max) {
          const offline=room.players.find(p=>!p.spectator&&!p.online) ?? room.players.find(p=>p.bot);
          if (offline) room.players=room.players.filter(p=>p!==offline);
        }
        if (subset(room.players).length<room.settings.max) candidate.spectator=false;
        else candidate=undefined;
      }
    }
    if (candidate) { room.host=candidate.id; room.dirty=true; }
  }

  leaveSocket(connection) {
    const link=this.connections.get(connection);
    if (!link) return;
    this.connections.delete(connection);
    const {room,player:p}=link;
    p.socket=null; p.online=false; p.offlineAt=this.now();
    room.seen=p.offlineAt;
    if (room.phase==='play') games[room.game].disconnect(room.gameState,p.id,room.context);
    this.publish(room);
  }

  remove(room,p,now,message) {
    if (p.socket) {
      this.send(p.socket,{type:'exit',message});
      this.connections.delete(p.socket);
    }
    Object.assign(p,{socket:null,online:false,left:true,offlineAt:now,token:null});
    if (room.phase==='play' && room.match.includes(p)) games[room.game].disconnect(room.gameState,p.id,room.context);
    if (!room.match?.includes(p) || room.phase==='lobby') room.players=room.players.filter(x=>x!==p);
    room.seen=now;
    this.transfer(room,now);
    this.publish(room);
  }

  heartbeat(connection,rtt) {
    const link=this.connections.get(connection);
    if (link) {
      const {player:p,room}=link;
      p.rtt=Math.round(p.rtt===null?rtt:p.rtt*.6+rtt*.4);
      room.dirty=true;
    }
  }

  view(room,p) {
    const {phase}=room;
    const hidden=Boolean(room.mods?.hidden&&['roll','tutorial','countdown','play'].includes(phase));
    const people=room.players.filter(x=>!x.left).map(x=>({id:x.id,name:x.name,avatar:x.avatar,color:x.color,bot:x.bot,spectator:x.spectator,online:x.online,ready:x.ready,rtt:x.rtt}));
    const ranking=room.match&&!hidden&&phase!=='lobby'?board(room.match):[];
    const eligible=['tutorial','result'].includes(phase)?this.waitingPlayers(room):[];
    const gate=eligible.length?{count:eligible.filter(x=>room.confirmed.has(x.id)).length,total:eligible.length,allowed:eligible.includes(p),ready:room.confirmed.has(p.id)}:null;
    return {
      type:'state',serverNow:this.now(),room:{
        code:room.code,host:room.host,locked:room.locked,practice:room.practice,phase,deadline:room.deadline,
        matchId:room.matchId,arenaLayout:roundLayout(room),starRound:phase==='lobby'?null:room.starRound?.name,
        people,settings:room.settings,round:room.round,game:phase==='lobby'?null:room.game,multiplier:room.multiplier,
        effectiveDifficulty:room.mods?.hard?difficulties[Math.min(2,difficulties.indexOf(room.settings.difficulty)+1)]:room.settings.difficulty,
        hidden,ranking,chat:room.chat,options:phase==='selection'?room.options:[],chooser:phase==='selection'?room.chooser:null,
        vote:phase==='selection'?room.votes.get(p.id):null, votes:phase==='selection'?room.votes.size:0,
        result:phase==='result'?room.result:null,final:phase==='final'?room.final:null,gate,mods:phase==='play'||phase==='tutorial'?{underdog:p.effects.some(x=>x.id==='underdog'&&x.round===room.round)}:{},
        screen:phase==='play'?{...games[room.game].view(room.gameState,p.id,room.context), spectator:p.spectator||!room.match.includes(p)}:null,
        arenaFrame:phase==='play'&&games[room.game].arena?room.lastArenaFrame:null,
        inventory:p.inventory,itemUsed:p.used===(phase==='result'?room.round+1:room.round)
      }
    };
  }

  publish(room) {
    room.dirty=false;
    for (const p of room.players) if (p.socket) this.send(p.socket,this.view(room,p));
  }

  publishArena(room) {
    const update={type:'arena',code:room.code,round:room.round,frame:room.lastArenaFrame};
    for (const p of room.players) if (p.socket) this.send(p.socket,update);
  }
}
