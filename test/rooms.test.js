import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createPartyServer } from '../server/index.js';
import { Rooms } from '../server/rooms.js';

function roomFixture() {
  let now=100000;
  const messages=new Map([['a',[]],['b',[]]]);
  const engine=new Rooms({now:()=>now,send:(id,message)=>messages.get(id).push(message)});
  engine.receive('a',{type:'create',name:'房主'});
  const room=[...engine.rooms.values()][0];
  engine.receive('b',{type:'join',name:'來賓',code:room.code});
  return {engine,room,messages,advance:value=>{now=value;engine.tick();}};
}

async function start(t,options={}) {
  const party=createPartyServer({scale:.08,hostGrace:160,tickRate:12,...options});
  await new Promise((resolve,reject)=>{party.server.once('error',reject);party.server.listen(0,'127.0.0.1',resolve);});
  t.after(()=>party.close());
  return {party,url:'ws://127.0.0.1:'+party.server.address().port+'/ws'};
}
async function client(url,options) {
  const ws=new WebSocket(url,options);
  const log=[];
  ws.on('message',body=>log.push(JSON.parse(body)));
  await new Promise((resolve,reject)=>{ws.once('open',resolve);ws.once('error',reject);});
  let request=0;
  return {
    log,ws,
    send(type,values={}) {const id=++request;ws.send(JSON.stringify({type,request:id,...values}));return id;},
    async find(predicate,timeout=6000) {
      const end=Date.now()+timeout;
      while (Date.now()<end) {
        const data=log.findLast(predicate);
        if (data) return data;
        await wait(12);
      }
      throw new Error('沒有收到預期事件：'+JSON.stringify(log.slice(-3)));
    },
    state(predicate) {return this.find(m=>m.type==='state'&&predicate(m.room)).then(m=>m.room);},
    ack(id) {return this.find(m=>m.type==='ack'&&m.request===id);},
    refuse(id) {return this.find(m=>m.type==='error'&&m.request===id);}
  };
}

test('WebSocket 雙人與觀戰同步、祕密選項、結算、逾時、連續三輪及再玩',async t=>{
  const {url}=await start(t);
  const a=await client(url), b=await client(url), spectator=await client(url);
  a.send('create',{name:'主辦'});
  const sa=await a.find(m=>m.type==='session');
  assert.match(sa.code,/^\d{6}$/);
  assert.equal((await b.refuse(b.send('join',{code:'12345',name:'玩家'}))).type,'error');
  b.send('join',{code:sa.code,name:'玩家'});
  const sb=await b.find(m=>m.type==='session');
  spectator.send('join',{code:sa.code,name:'觀眾',spectator:true});
  await spectator.find(m=>m.type==='session');
  await a.state(r=>r.people.length===3);
  assert.equal((await b.refuse(b.send('start'))).type,'error');
  await a.ack(a.send('settings',{values:{mode:'classic',rounds:3,category:'mind',selection:'manual',chaos:false,items:false}}));
  await a.ack(a.send('ready'));
  await b.ack(b.send('ready'));
  await a.ack(a.send('chat',{text:'交換情報'}));
  assert.equal((await a.refuse(a.send('chat',{text:'洗版'}))).type,'error');
  await b.state(r=>r.chat.some(c=>c.text==='交換情報'));
  await a.ack(a.send('start'));

  const chosen=['guess','minority','buttons'];
  for (let round=1;round<=3;round++) {
    await a.state(r=>r.phase==='selection'&&r.round===round);
    await a.ack(a.send('pick',{game:chosen[round-1]}));
    const tutorial=await a.state(r=>r.phase==='tutorial'&&r.round===round);
    assert.equal(tutorial.gate.count,0);
    await a.ack(a.send('advance',{round,phase:'tutorial'}));
    await b.state(r=>r.phase==='tutorial'&&r.round===round&&r.gate.count===1);
    if (round===1) await spectator.refuse(spectator.send('advance',{round,phase:'tutorial'}));
    await b.ack(b.send('advance',{round,phase:'tutorial'}));
    const arbiter=await a.state(r=>r.phase==='play'&&r.round===round);
    const partner=await b.state(r=>r.phase==='play'&&r.round===round);
    const watch=await spectator.state(r=>r.phase==='play'&&r.round===round);
    assert.equal(arbiter.deadline,partner.deadline);
    assert.equal(watch.screen.control,undefined);
    assert.equal(watch.screen.spectator,true);
    assert.equal(watch.people.some(p=>p.token),false);
    assert.equal((await spectator.refuse(spectator.send('input',{round,stage:0,value:51}))).type,'error');
    const av=[51,'A',0][round-1];
    await a.ack(a.send('input',{round,stage:0,value:av}));
    assert.equal((await a.refuse(a.send('input',{round,stage:0,value:av}))).type,'error');
    if (round<3) await b.ack(b.send('input',{round,stage:0,value:round===1?17:'B'}));
    const results=await b.state(r=>r.phase==='result'&&r.round===round);
    assert.equal(results.result.rows.length,2);
    if (round===1) assert.equal(results.result.rows[0].id,sb.id);
    if (round===3) assert.equal(results.result.rows.find(p=>p.id===sb.id).points,0);
    await a.ack(a.send('advance',{round,phase:'result'}));
    await b.ack(b.send('advance',{round,phase:'result'}));
  }
  const final=await b.state(r=>r.phase==='final');
  assert.equal(final.final.ranking.length,2);
  assert.equal(final.final.rounds,3);
  assert.ok(final.final.ranking.every(p=>p.score>=0));
  await a.ack(a.send('replay'));
  await b.state(r=>r.phase==='selection'&&r.round===1);
  await a.ack(a.send('leave'));
  await b.state(r=>r.host===sb.id);
});

test('2–16 名額、鎖房／移交／踢除及主機離線接手與重連',async t=>{
  const {url}=await start(t);
  const a=await client(url), b=await client(url), c=await client(url);
  a.send('create',{name:'主辦'});
  const sa=await a.find(m=>m.type==='session');
  await a.ack(a.send('settings',{values:{max:2}}));
  b.send('join',{name:'候補',code:sa.code});
  const sb=await b.find(m=>m.type==='session');
  assert.equal((await c.refuse(c.send('join',{name:'訪客',code:sa.code}))).type,'error');
  await a.ack(a.send('lock'));
  assert.equal((await c.refuse(c.send('join',{name:'訪客',code:sa.code,spectator:true}))).type,'error');
  await a.ack(a.send('lock'));
  c.send('join',{name:'訪客',code:sa.code,spectator:true});
  const sc=await c.find(m=>m.type==='session');
  await a.ack(a.send('kick',{target:sc.id}));
  await c.find(m=>m.type==='exit');
  await a.ack(a.send('transfer',{target:sb.id}));
  await b.ack(b.send('transfer',{target:sa.id}));
  a.ws.terminate();
  await b.state(r=>r.people.some(p=>p.id===sa.id&&!p.online));
  await b.state(r=>r.host===sb.id&&r.people.some(p=>p.id===sa.id&&!p.online));
  const restored=await client(url);
  restored.send('resume',{code:sa.code,token:sa.token});
  assert.equal((await restored.find(m=>m.type==='session')).id,sa.id);
  await b.state(r=>r.host===sb.id&&r.people.some(p=>p.id===sa.id&&p.online)&&r.people.length===2);
});
    
test('十六個獨立 WebSocket 參賽者，含外部網站來源驗證',async t=>{
  const {url}=await start(t,{origins:'https://chaos.example'});
  const first=await client(url,{origin:'https://chaos.example'});
  first.send('create',{name:'房主'});
  const {code}=await first.find(m=>m.type==='session');
  const peers=await Promise.all(Array.from({length:15},()=>client(url,{origin:'https://chaos.example'})));
  for (const [i,peer] of peers.entries()) peer.send('join',{name:'玩家 '+i,code});
  await Promise.all(peers.map(peer=>peer.state(r=>r.people.length===16)));
  await assert.rejects(client(url,{origin:'https://unlisted.example'}),/403/);
  const extra=await client(url);
  assert.equal((await extra.refuse(extra.send('join',{name:'額滿玩家',code}))).type,'error');
});

test('離線無人房間會清理，逾期工作階段無法恢復',async t=>{
  const {url,party}=await start(t,{idle:70});
  const a=await client(url);
  a.send('create',{name:'主辦'});
  const sa=await a.find(m=>m.type==='session');
  a.ws.terminate();
  await wait(170);
  assert.equal(party.engine.rooms.has(sa.code),false);
  const b=await client(url);
  assert.equal((await b.refuse(b.send('resume',{token:sa.token,code:sa.code}))).code,'SESSION_EXPIRED');
});

test('玩家可改票，伺服器按時選出最高票遊戲',()=>{
  const {engine,room,advance}=roomFixture();
  engine.receive('a',{type:'settings',values:{mode:'classic',selection:'vote',category:'mind'}});
  engine.receive('a',{type:'ready'});
  engine.receive('b',{type:'ready'});
  engine.receive('a',{type:'start'});
  engine.receive('a',{type:'pick',game:'auction'});
  engine.receive('a',{type:'pick',game:'minority'});
  engine.receive('b',{type:'pick',game:'minority'});
  assert.equal(room.votes.size,2);
  advance(room.deadline);
  assert.equal(room.phase,'roll');
  assert.equal(room.game,'minority');
});

test('道具受使用階段、每輪次數、護盾及最低總分保護約束',()=>{
  const {engine,room,messages}=roomFixture();
  const [a,b]=room.players;
  room.match=[a,b];
  room.phase='result';
  room.confirmed=new Set();
  room.round=1;
  room.result={notes:[]};
  a.inventory=['steal','steal','veto'];
  b.inventory=['shield'];
  b.score=15;
  engine.receive('b',{type:'item',item:'shield'});
  engine.receive('a',{type:'item',item:'steal',target:b.id});
  assert.equal(b.score,15);
  assert.equal(b.effects.length,0);
  assert.match(room.result.notes[0],/擋下/);
  engine.receive('a',{type:'item',item:'steal',target:b.id});
  assert.equal(messages.get('a').at(-1).type,'error');
  room.round++;
  engine.receive('a',{type:'item',item:'steal',target:b.id});
  assert.equal(b.score,0);
  assert.equal(a.score,15);
  assert.equal(a.stats.disrupt,1);
});

test('單人教學不限時，只有玩家確認後才進入倒數',()=>{
  let now=10000;
  const engine=new Rooms({now:()=>now,send:()=>{}});
  engine.receive('a',{type:'practice',name:'練習者',game:'stars'});
  const room=[...engine.rooms.values()][0];
  now=room.deadline;
  engine.tick();
  assert.equal(room.phase,'tutorial');
  assert.equal(room.deadline,null);
  now+=120000;
  engine.tick();
  assert.equal(room.phase,'tutorial');
  engine.receive('a',{type:'advance',round:1,phase:'tutorial'});
  assert.equal(room.phase,'countdown');
});

test('多人標準教學在未全員確認時保留 42 秒',()=>{
  const {engine,room,advance}=roomFixture();
  engine.receive('a',{type:'settings',values:{mode:'classic'}});
  engine.receive('a',{type:'ready'});
  engine.receive('b',{type:'ready'});
  engine.receive('a',{type:'start'});
  const tutorialStart=room.deadline;
  advance(tutorialStart);
  assert.equal(room.phase,'tutorial');
  assert.equal(room.deadline,tutorialStart+42000);
  engine.receive('a',{type:'advance',round:1,phase:'tutorial'});
  advance(tutorialStart+10000);
  assert.equal(room.phase,'tutorial');
  advance(tutorialStart+42000);
  assert.equal(room.phase,'countdown');
});

test('搶星大賽直接倒數，打滿七輪並提高最後兩輪倍率',()=>{
  const {engine,room,advance}=roomFixture();
  assert.equal(room.settings.rounds,7);
  engine.receive('a',{type:'settings',values:{chaos:false}});
  engine.receive('a',{type:'ready'});
  engine.receive('b',{type:'ready'});
  engine.receive('a',{type:'start'});
  const roundNames=[];
  const multipliers=[];
  for (let i=0;i<7;i++) {
    assert.equal(room.phase,'countdown');
    assert.equal(room.game,'arena-stars');
    roundNames.push(room.starRound.name);
    multipliers.push(room.multiplier);
    const startsAt=room.deadline;
    advance(startsAt);
    assert.equal(room.phase,'play');
    const state=room.gameState;
    const player=state.players[0];
    state.stars=[{id:1,x:player.x+43,y:player.y,worth:3}];
    state.nextStar=Infinity;
    engine.receive('a',{type:'input',round:room.round,stage:0,value:{x:100,y:0,dash:false}});
    advance(startsAt+30);
    assert.equal(player.points,3);
    advance(room.deadline);
    assert.equal(room.phase,'result');
    advance(room.deadline);
  }
  assert.equal(room.phase,'final');
  assert.equal(room.final.rounds,7);
  assert.equal(new Set(roundNames).size,7);
  assert.deepEqual(multipliers,[1,1,1,1,1,1.5,2]);
  assert.equal(room.final.ranking[0].score,26);
});

test('房主仍可選擇混合競技場，前五輪會輪遍五款玩法',()=>{
  const {engine,room,advance}=roomFixture();
  engine.receive('a',{type:'settings',values:{arenaSet:'mixed',chaos:false}});
  engine.receive('a',{type:'ready'});
  engine.receive('b',{type:'ready'});
  engine.receive('a',{type:'start'});
  const games=new Set();
  for (let i=0;i<5;i++) {
    assert.equal(room.phase,'roll');
    games.add(room.game);
    assert.equal(room.starRound,null);
    for (const phase of ['tutorial','countdown','play','result']) {
      advance(room.deadline);
      assert.equal(room.phase,phase);
    }
    advance(room.deadline);
  }
  assert.equal(games.size,5);
});

test('兩名玩家與觀眾收到同一張共享地圖，移動與斷線由伺服器同步',async t=>{
  const {url}=await start(t,{scale:.24});
  const a=await client(url), b=await client(url), spectator=await client(url);
  a.send('create',{name:'東方跑者'});
  const sa=await a.find(m=>m.type==='session');
  b.send('join',{name:'西方跑者',code:sa.code});
  const sb=await b.find(m=>m.type==='session');
  spectator.send('join',{name:'觀察者',code:sa.code,spectator:true});
  await spectator.find(m=>m.type==='session');
  await a.ack(a.send('ready'));
  await b.ack(b.send('ready'));
  await a.ack(a.send('start'));
  await b.state(r=>r.phase==='countdown'&&r.game==='arena-stars');
  const startA=await a.state(r=>r.phase==='play');
  const startB=await b.state(r=>r.phase==='play');
  const watch=await spectator.state(r=>r.phase==='play');
  const actor=startA.screen.arena.self;
  assert.ok(actor>=0);
  assert.notEqual(startB.screen.arena.self,actor);
  assert.deepEqual(startA.screen.arena.ids,startB.screen.arena.ids);
  assert.equal(watch.screen.arena.self,-1);
  assert.equal(watch.arenaLayout,startA.arenaLayout);
  assert.deepEqual(watch.arenaFrame,startA.arenaFrame);
  const initial=startA.arenaFrame.players[actor];
  const x=initial[0]<660?100:-100;
  const y=initial[1]<410?100:-100;
  await a.ack(a.send('input',{round:1,stage:0,value:{x,y,dash:true}}));
  const moved=await a.find(m=>m.type==='arena'&&Math.hypot(m.frame.players[actor][0]-initial[0],m.frame.players[actor][1]-initial[1])>=15);
  const observed=await b.find(m=>m.type==='arena'&&m.frame.time===moved.frame.time);
  assert.deepEqual(observed.frame,moved.frame);
  const watcherFrame=await spectator.find(m=>m.type==='arena'&&m.frame.time===moved.frame.time);
  assert.deepEqual(watcherFrame.frame,moved.frame);
  b.ws.terminate();
  await a.find(m=>m.type==='arena'&&!(m.frame.players[startB.screen.arena.self][4]&4));
  const restored=await client(url);
  restored.send('resume',{code:sa.code,token:sb.token});
  const rejoined=await restored.state(r=>r.phase==='play');
  assert.equal(rejoined.screen.arena.self,startB.screen.arena.self);
  await a.find(m=>m.type==='arena'&&m.frame.time>moved.frame.time&&m.frame.players[startB.screen.arena.self][4]&4);
});
