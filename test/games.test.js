import test from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../server/games/index.js';
import { matches } from '../server/games/code.js';
import { makeMaze } from '../server/games/maze.js';
import { rankRound,board,awards } from '../server/results.js';
import { catalog } from '../public/catalog.js';
import { guideFor } from '../public/guides.js';

const start=1_000_000;
function players(n) {
  return Array.from({length:n},(_,i)=>({id:String(i+10),name:'玩家 '+i,avatar:'👾',color:'#bc8aff',score:0,stats:{},effects:[]}));
}
function context(game,n=4,difficulty='normal') {
  return {players:players(n),difficulty,start,end:start+game.seconds*1000};
}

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
