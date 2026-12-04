import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../server/games/index.js';
import { matches } from '../server/games/code.js';
import { makeMaze } from '../server/games/maze.js';
import { rankRound,board,awards } from '../server/results.js';
import { catalog } from '../public/catalog.js';
import { guideFor } from '../public/guides.js';
import { arenaGames } from '../server/games/arena.js';
import { arenaCorePoints,arenaLayouts,starArenaLayout,starRoundFor } from '../public/arena-rules.js';
import { ArenaPrediction,ArenaTimeline } from '../public/arena-sync.js';

const start=1_000_000;
function players(n) {
  return Array.from({length:n},(_,i)=>({id:String(i+10),name:'玩家 '+i,avatar:'👾',color:'#bc8aff',score:0,stats:{},effects:[]}));
}
function context(game,n=4,difficulty='normal') {
  return {players:players(n),difficulty,start,end:start+game.seconds*1000};
}

test('本機預測在延遲期間先移動，再以伺服器序號確認而不重複衝刺',()=>{
  const prediction=new ArenaPrediction();
  const layout=arenaLayouts[starArenaLayout];
  const sample=(time,x,seq,move=0,dash=0)=>({time,rapid:0,turbo:0,players:[
    [x,300,0,0,4,dash?900:0,0,'',0,0,[seq,move,0,480,dash,0,0,0,0]]
  ]});
  let frame=sample(start,200,0);
  prediction.accept(frame,frame.players[0],layout,1000,160);
  assert.equal(prediction.input({x:100,y:0,dash:true},1010).seq,1);
  const immediate=prediction.sample(1050);
  assert.ok(immediate.x>226);
  assert.ok(immediate.dashUntil>1050);

  frame=sample(start+61,203,1,100,28);
  prediction.accept(frame,frame.players[0],layout,1150,75);
  assert.equal(prediction.inputs.length,0);
  assert.ok(prediction.sample(1150).dashUntil<1150);
  assert.equal(prediction.input({x:0,y:0,dash:false},1151).seq,2);
});

test('客戶端重播遠端快照的中間位置，跨過改向角度時沿最短方向轉動',()=>{
  const timeline=new ArenaTimeline();
  timeline.push({time:5000,players:[[200,300,310,0,4]],ball:null},1000);
  timeline.push({time:5050,players:[[220,310,-310,0,4]],ball:null},1050);
  const [x,y,angle]=timeline.sample(1100).players[0];
  assert.equal(x,210);
  assert.equal(y,305);
  assert.ok(angle>310);
});

test('星核先預告、落地後只發給一人十星分，即使當時有雙倍事件',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),arenaLayout:starArenaLayout,starRound:starRoundFor(2,7),items:false};
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:130,y:120});
  Object.assign(b,{x:1150,y:680});
  s.stars=[];
  s.nextStar=Infinity;
  game.tick(s,ctx,start+Math.ceil((ctx.end-start)*.73));
  assert.equal(game.frame(s).core[3],false);
  const core=s.core;
  game.tick(s,ctx,core.at);
  assert.equal(game.frame(s).core[3],true);
  s.stars=s.stars.filter(star=>star.worth===arenaCorePoints);
  assert.equal(s.stars.length,1);
  Object.assign(a,{x:core.x,y:core.y});
  Object.assign(b,{x:core.x+19,y:core.y});
  s.active.add(a.id);
  s.active.add(b.id);
  s.doubleUntil=ctx.end;
  game.tick(s,ctx,core.at+30);
  assert.equal(a.points,10);
  assert.equal(b.points,0);
  assert.equal(game.frame(s).core,null);
  assert.ok(s.effects.some(effect=>effect.kind==='core'));
});

test('搶星大賽的金圈先倒數再落下金星，撿星只按當前標示計分',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),arenaLayout:starArenaLayout,starRound:starRoundFor(2,7)};
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a]=s.players;
  const event=start+Math.ceil((ctx.end-start)*.26);
  s.now=start;
  assert.equal(game.input(s,a.id,{x:100,y:0,dash:false},ctx,start,0),true);
  const at=a.x;
  s.nextStar=Infinity;
  s.stars=[{id:++s.starCounter,x:at+51,y:a.y,worth:1}];
  game.tick(s,ctx,start+5);
  assert.equal(a.points,1);
  Object.assign(a,{x:90,y:90});
  game.tick(s,ctx,event);
  assert.equal(game.frame(s).vaults.length,1);
  const vault=s.vaults[0];
  const stars=s.stars.length;
  game.tick(s,ctx,vault.at-1);
  assert.equal(s.stars.length,stars);
  game.tick(s,ctx,vault.at);
  assert.equal(game.frame(s).vaults.length,1);
  assert.ok(s.stars.filter(star=>star.worth===3).length>=vault.count);
  s.stars=[];
  game.tick(s,ctx,vault.at+30);
  assert.equal(game.frame(s).vaults.length,0);
});

test('競技場拒絕超範圍輸入，碰撞由伺服器扣分、掉星及限制衝刺',()=>{
  const game=arenaGames['arena-stars'];
  const ctx=context(game,2);
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:580,y:410,angle:0});
  Object.assign(b,{x:628,y:410,points:5,angle:0});
  s.stars=[];
  s.nextStar=Infinity;
  s.now=start;
  assert.equal(game.input(s,a.id,{x:400,y:0,dash:true},ctx,start,0),false);
  assert.equal(game.input(s,a.id,{x:100,y:0,dash:true},ctx,start,0),true);
  game.tick(s,ctx,start+40);
  assert.equal(b.points,3);
  assert.equal(a.bumps,1);
  assert.ok(b.stunned>start+40);
  const cooldown=a.nextDash;
  s.now=start+60;
  game.input(s,a.id,{x:100,y:0,dash:true},ctx,s.now,0);
  assert.equal(a.nextDash,cooldown);
});

test('競技場記住最後移動方向，並在冷卻結束時補上稍早按下的衝刺',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),items:false,chaos:false};
  ctx.players[0].online=true;
  const s=game.init(ctx);
  const [a]=s.players;
  function input(now,x,y,dash) {
    s.now=now;
    game.input(s,a.id,{x,y,dash},ctx,now,0);
  }
  Object.assign(a,{x:475,y:410,angle:0,nextDash:start+320});
  input(start,-100,0,true);
  game.tick(s,ctx,start+320);
  assert.equal(a.dashUntil,0);
  a.nextDash=start+460;
  input(start+365,0,-100,false);
  input(start+375,0,0,true);
  game.tick(s,ctx,start+420);
  assert.equal(a.dashUntil,0);
  game.tick(s,ctx,start+465);
  assert.ok(a.dashUntil>start+465);
  assert.equal(a.dashRequestedUntil,0);
  assert.equal(a.angle,-Math.PI/2);
});

test('自動道具依情境觸發，關閉個人設定後仍可手動使用',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),chaos:false};
  ctx.players.forEach(p=>{p.online=true;p.bot=false;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:470,y:410,item:'shield'});
  Object.assign(b,{x:780,y:410,item:'magnet'});
  function input(now,player,values) {
    s.now=now;
    return game.input(s,player.id,{x:0,y:0,dash:false,...values},ctx,now,0);
  }
  assert.equal(input(start,a,{autoItem:'yes'}),false);
  assert.equal(input(start,a,{autoItem:true}),true);
  game.tick(s,ctx,start+30);
  assert.ok(a.shieldUntil>start+30);
  assert.equal(b.item,'magnet');

  a.item='shock';
  game.tick(s,ctx,start+60);
  assert.equal(a.item,'shock');
  b.x=575;
  game.tick(s,ctx,start+90);
  assert.equal(a.item,'');
  assert.ok(b.stunned>start+90);

  a.item='blink';
  game.tick(s,ctx,start+120);
  assert.equal(a.x,470);
  input(start+140,a,{x:-100,dash:true});
  assert.ok(a.x<300);
  assert.equal(a.item,'');

  a.item='magnet';
  input(start+160,a,{autoItem:false});
  game.tick(s,ctx,start+175);
  assert.equal(a.item,'magnet');
  input(start+190,a,{item:true});
  assert.ok(a.magnetUntil>start+190);
});

test('五種競技場都會產生伺服器事件、記錄操作並正常結算',()=>{
  assert.equal(Object.keys(arenaGames).length,5);
  for (const game of Object.values(arenaGames)) {
    const ctx={...context(game,16,'hard'),arenaLayout:2};
    ctx.players.forEach(p=>{p.online=true;p.bot=true;});
    const s=game.init(ctx);
    for (let now=start;now<=ctx.end;now+=40) game.tick(s,ctx,now);
    assert.equal(game.frame(s).players.length,16);
    assert.equal(s.done,true);
    assert.ok(s.alertCounter>3);
    const result=game.result(s);
    assert.equal(result.active.size,16);
    assert.equal(Object.keys(result.scores).length,16);
    assert.ok(Object.values(result.scores).every(points=>Number.isFinite(points)&&points>=0));
    game.cleanup(s);
  }
});

test('競技場道具可撿取和施放，護盾只擋一次並拒絕重複施放',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),chaos:false};
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:585,y:410,angle:0});
  Object.assign(b,{x:636,y:410,angle:Math.PI});
  s.crates=[{id:50,x:585,y:410,power:'shield',until:start+5000}];
  s.now=start;
  assert.equal(game.input(s,a.id,{x:1,y:0,dash:false,item:'盾'},ctx,start,0),false);
  game.input(s,a.id,{x:1,y:0,dash:false},ctx,start,0);
  game.tick(s,ctx,start+40);
  assert.equal(game.frame(s).players[0][7],'shield');
  s.now=start+40;
  game.input(s,a.id,{x:0,y:0,dash:false,item:true},ctx,s.now,0);
  game.input(s,a.id,{x:0,y:0,dash:false,item:true},ctx,s.now,0);
  assert.equal(a.itemUses,1);
  game.input(s,b.id,{x:-100,y:0,dash:true},ctx,s.now,0);
  game.tick(s,ctx,start+80);
  assert.equal(a.shieldUntil,0);
  assert.equal(a.stunned,0);
  assert.equal(b.bumps,0);
  assert.ok(game.frame(s).effects.some(([kind])=>kind==='shield'));
});

test('瞬移、衝擊波、磁鐵與彈跳地雷都會改變伺服器場地',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),chaos:false};
  ctx.players.forEach(p=>{p.online=true;});
  function run(power) {
    const s=game.init(ctx);
    const [a,b]=s.players;
    Object.assign(a,{x:585,y:410,angle:0,item:power});
    Object.assign(b,{x:655,y:410,points:4});
    s.stars=[];
    s.nextStar=Infinity;
    s.now=start;
    game.input(s,a.id,{x:0,y:0,dash:false,item:true},ctx,start,0);
    return {s,a,b};
  }
  const blink=run('blink');
  assert.ok(blink.a.x>=700);
  const shock=run('shock');
  assert.ok(shock.b.stunned>start);
  assert.equal(shock.b.points,2);
  const magnet=run('magnet');
  magnet.s.stars=[{id:91,x:520,y:410,worth:3}];
  game.tick(magnet.s,ctx,start+40);
  assert.equal(magnet.a.points,3);
  const mine=run('mine');
  mine.b.x=608;
  game.tick(mine.s,ctx,start+40);
  assert.equal(mine.b.stunned,0);
  game.tick(mine.s,ctx,start+720);
  assert.ok(mine.b.stunned>start+720);
  assert.equal(mine.a.stunned,0);
});

test('亂鬥事件輪抽九種，決勝加速與開關由伺服器控制',()=>{
  const game=arenaGames['arena-stars'];
  const ctx={...context(game,2),end:start+100000};
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  for (let i=0;i<10;i++) game.tick(s,ctx,s.nextEvent);
  assert.equal(new Set(s.eventHistory.slice(0,9)).size,9);
  assert.notEqual(s.eventHistory[8],s.eventHistory[9]);
  const finals=game.init({...ctx,final:true});
  game.tick(finals,ctx,finals.end-10000);
  assert.equal(finals.finalRush,true);
  assert.equal(finals.rapid,finals.end);
  const calm=game.init({...ctx,chaos:false,items:false,final:true});
  game.tick(calm,ctx,calm.end-10000);
  assert.equal(calm.finalRush,false);
  assert.equal(calm.eventHistory.length,0);
  assert.equal(game.frame(calm).crates.length,0);
});

test('爆彈可衝刺傳走，倒數到期時安全玩家得分',()=>{
  const game=arenaGames['arena-bomb'];
  const ctx={...context(game,2),chaos:false,items:false};
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:580,y:410,angle:0});
  Object.assign(b,{x:631,y:410});
  Object.assign(s.bomb,{holder:a.id,changed:start-1000,until:start+2500});
  s.now=start;
  game.input(s,a.id,{x:100,y:0,dash:true},ctx,start,0);
  game.tick(s,ctx,start+40);
  assert.equal(s.bomb.holder,b.id);
  assert.equal(a.points,2);
  game.tick(s,ctx,start+2500);
  assert.equal(s.bomb.blasts,1);
  assert.equal(a.points,7);
  assert.ok(b.stunned>start+2500);
});

test('彈珠必須從衝刺取得碰撞歸屬，進球後加分並切換球門',()=>{
  const game=arenaGames['arena-ball'];
  const ctx={...context(game,2),chaos:false,items:false};
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:610,y:410,angle:0});
  Object.assign(b,{x:866,y:410});
  s.now=start;
  game.input(s,a.id,{x:100,y:0,dash:true},ctx,start,0);
  game.tick(s,ctx,start+40);
  assert.equal(s.ball.touched,a.id);
  const goal=s.ball.goal;
  Object.assign(s.ball,{x:goal.x,y:goal.y,vx:0,vy:0});
  game.tick(s,ctx,start+80);
  assert.equal(a.points,12);
  assert.equal(s.ball.goals,1);
  assert.notEqual(s.ball.goal,goal);
});

test('皇冠可用衝刺奪取，離線時隨角色掉落',()=>{
  const game=arenaGames['arena-crown'];
  const ctx=context(game,2);
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:580,y:410,angle:0});
  Object.assign(b,{x:628,y:410});
  s.crown.holder=b.id;
  s.now=start;
  game.input(s,a.id,{x:100,y:0,dash:true},ctx,start,0);
  game.tick(s,ctx,start+40);
  assert.equal(s.crown.holder,a.id);
  assert.ok(a.points>0);
  game.disconnect(s,a.id);
  assert.equal(s.crown.holder,null);
});

test('熱區只有操作過的玩家可以得分，獨佔得分速度加倍',()=>{
  const game=arenaGames['arena-zone'];
  const ctx=context(game,2);
  ctx.players.forEach(p=>{p.online=true;});
  const s=game.init(ctx);
  const [a,b]=s.players;
  Object.assign(a,{x:620,y:410});
  Object.assign(b,{x:708,y:410});
  s.now=start;
  game.input(s,a.id,{x:1,y:0,dash:false},ctx,start,0);
  game.tick(s,ctx,start+60);
  assert.equal(a.points,.24);
  assert.equal(b.points,0);
  s.now=start+60;
  game.input(s,b.id,{x:1,y:0,dash:false},ctx,s.now,0);
  game.tick(s,ctx,start+120);
  assert.equal(a.points,.36);
  assert.equal(b.points,.12);
});

test('26 款遊戲都有教學，皆可透過合法操作得分並在時間內結算',async t=>{
  assert.deepEqual(Object.keys(games).sort(),Object.keys(catalog).sort());
  assert.equal(Object.keys(games).length,26);
  for (const game of Object.values(games)) {
    await t.test(game.name,()=>{
      assert.equal(guideFor(game.id).steps.length,3);
      assert.ok(guideFor(game.id).example[4]);
      for (const [n,level] of [[2,'easy'],[5,'normal'],[16,'hard']]) {
        const ctx=context(game,n,level);
        const s=game.init(ctx);
        assert.equal(game.input(s,'999','none',ctx,start,0),false);
        for (let now=start;now<=ctx.end+250&&!s.done;now+=250) {
          game.tick(s,ctx,now);
          if (s.done) break;
          for (const p of ctx.players) {
            const v=game.view(s,p.id,ctx);
            assert.equal(typeof v.prompt,'string');
            assert.doesNotThrow(()=>JSON.stringify(v));
            const value=game.bot(s,p.id,ctx);
            if (value!==undefined) game.input(s,p.id,value,ctx,now,v.stage);
          }
        }
        assert.equal(s.done,true);
        const result=game.result(s);
        assert.ok(result.active.size>0);
        assert.equal(Object.values(result.scores).every(Number.isFinite),true);
        assert.equal(game.view(s,'watcher',ctx).control,undefined);
        game.disconnect(s,'10',ctx);
        game.cleanup(s);
      }
    });
  }
});

test('搶星風暴的同一顆星只能領一次，連擊與踩陷阱由伺服器處理',()=>{
  const game=games.stars;
  const ctx=context(game,3);
  const s=game.init(ctx);
  const gold=s.tiles.indexOf('gold');
  const stars=s.tiles.flatMap((item,i)=>item==='star'?[i]:[]).slice(0,2);
  const trap=s.tiles.indexOf('trap');
  assert.equal(game.input(s,'10',gold,ctx,start,0),true);
  assert.equal(game.input(s,'11',gold,ctx,start,0),false);
  for (const i of stars) {
    s.now+=155;
    assert.equal(game.input(s,'10',i,ctx,s.now,0),true);
  }
  assert.equal(s.scores['10'],7);
  s.now+=155;
  assert.equal(game.input(s,'10',trap,ctx,s.now,0),true);
  assert.equal(s.scores['10'],6);
  assert.equal(s.combos['10'],0);
});

test('甜點搶單撞單時由低分者先交，其他人保留水果',()=>{
  const game=games.rush;
  const ctx=context(game,2,'easy');
  const s=game.init(ctx);
  s.scores['10']=7;
  const ticket='order-0';
  assert.equal(game.input(s,'10',ticket,ctx,start,0),true);
  assert.equal(game.input(s,'11',ticket,ctx,start,0),true);
  game.tick(s,ctx,start+700);
  assert.equal(s.scores['10'],8);
  assert.deepEqual(s.baskets['10'],[2,2,2]);
  assert.equal(s.served['11'],1);
  assert.equal(s.stage,1);
});

test('全部迷你遊戲逾時後可正常結算',()=>{
  for (const game of Object.values(games)) {
    const ctx=context(game);
    const s=game.init(ctx);
    for (let now=start;now<=ctx.end+250&&!s.done;now+=250) game.tick(s,ctx,now);
    assert.equal(s.done,true,game.id);
    assert.equal(game.result(s).active.size,0,game.id);
  }
});

test('猜心答案保密，無效和重複輸入拒絕，結算公布平均和目標',()=>{
  const game=games.guess;
  const ctx=context(game,2);
  const s=game.init(ctx);
  assert.equal(game.input(s,'10',-1,ctx,start,0),false);
  assert.equal(game.input(s,'10',51,ctx,start,0),true);
  assert.equal(game.input(s,'10',44,ctx,start,0),false);
  assert.equal(game.view(s,'10',ctx).locked,true);
  assert.equal(game.view(s,'11',ctx).locked,false);
  assert.doesNotMatch(JSON.stringify(game.view(s,'11',ctx)),/51/);
  assert.equal(game.input(s,'11',17,ctx,start,0),true);
  game.tick(s,ctx,start+1000);
  const result=game.result(s);
  assert.ok(result.scores['11']>result.scores['10']);
  assert.match(result.notes[0],/34\.00.*22\.78/);
});

test('少數決同邊零分、平票同名次、未操作零分',()=>{
  const ctx=context(games.minority,4);
  for (const [choices,expected] of [[['A','A','A'],[0,0,0,0]],[['A','B'],[87,87,0,0]],[['A','A','B'],[60,60,100,0]]]) {
    const s=games.minority.init(ctx);
    choices.forEach((choice,i)=>games.minority.input(s,ctx.players[i].id,choice,ctx,start,0));
    games.minority.tick(s,ctx,ctx.end);
    for (const p of ctx.players) p.score=0;
    const points=rankRound(ctx.players,games.minority.result(s),1,1);
    assert.deepEqual(ctx.players.map(p=>points.find(x=>x.id===p.id).points),expected);
  }
});

test('密碼包含重複數字時，每個數字只計入一次比對',()=>{
  assert.deepEqual(matches('1122','2211'),[0,4]);
  assert.deepEqual(matches('0020','0222'),[2,0]);
  assert.deepEqual(matches('0202','2002'),[2,2]);
});

test('各難度迷宮均有公平起點及可通過的路徑',()=>{
  for (const size of [7,9,11]) for (let i=0;i<30;i++) {
    const m=makeMaze(size);
    assert.equal(m.route[0],0);
    assert.equal(m.route.at(-1),m.goal);
    assert.ok(m.route.includes(m.gate));
    assert.equal(m.portals.length,2);
    for (let j=1;j<m.route.length;j++) {
      const pair=[m.route[j-1],m.route[j]].sort((a,b)=>a-b);
      assert.ok(m.edges.has(pair.join(':')));
    }
  }
});

test('倍率、保險、同分及條件稱號均由伺服器結算',()=>{
  const ps=players(3);
  ps[0].effects=[{id:'double',round:2},{id:'comeback',round:2}];
  ps[1].effects=[{id:'insurance',round:2}];
  const rows=rankRound(ps,{scores:{10:9,11:1,12:0},active:new Set(['10','11'])},1.5,2);
  assert.deepEqual(rows.map(r=>r.points),[330,90,0]);
  const prizes=awards(ps,board(ps));
  assert.ok(prizes.some(x=>x.title==='萬年第二'));
  assert.ok(!prizes.some(x=>x.title==='數學鬼才'));
});

test('騙局隱藏正解與作者，而且禁止投自己的答案',()=>{
  const game=games.trivia;
  const ctx=context(game,2);
  const s=game.init(ctx);
  assert.doesNotMatch(JSON.stringify(game.view(s,'10',ctx)),new RegExp(s.question[1]));
  game.input(s,'10','精神上的隕石',ctx,start,0);
  game.input(s,'11','超級浮游生物',ctx,start,0);
  game.tick(s,ctx,s.phaseEnd);
  const mine=game.view(s,'10',ctx).control.options;
  const other=game.view(s,'11',ctx).control.options;
  assert.ok(!mine.some(o=>o[1]==='精神上的隕石'));
  assert.ok(other.some(o=>o[1]==='精神上的隕石'));
  assert.ok(!JSON.stringify(game.view(s,'10',ctx)).includes('authors'));
});
