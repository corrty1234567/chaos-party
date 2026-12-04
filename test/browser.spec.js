import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir,readFile } from 'node:fs/promises';
import { accessSync } from 'node:fs';
import { join } from 'node:path';
import { chromium,devices } from 'playwright-core';
import { createPartyServer } from '../server/index.js';
import { colors } from '../public/catalog.js';

async function listen(server) {
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  return 'http://127.0.0.1:'+server.address().port;
}
const browserPath=process.env.BROWSER_PATH;
let defaultBrowser;
if (process.platform==='win32') {
  for (const path of ['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe']) {
    try { accessSync(path); defaultBrowser=path; break; } catch { /* use next candidate */ }
  }
}
async function isVisible(locator,timeout=9000) { await locator.waitFor({state:'visible',timeout}); }

test('桌面、手機觸控及平板觀戰以不同 WebSocket 工作階段跨來源同場遊玩',async t=>{
  let backend;
  const frontend=createServer(async (req,res)=>{
    if (req.url==='/config.js') {
      res.writeHead(200,{'Content-Type':'application/javascript'});
      res.end(`export const websocket=${JSON.stringify(backend.replace('http:','ws:')+'/ws')};`);
      return;
    }
    const upstream=await fetch(backend+req.url);
    res.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type')});
    res.end(Buffer.from(await upstream.arrayBuffer()));
  });
  const url=await listen(frontend);
  const service=createPartyServer({scale:.20,tickRate:15,origins:url});
  backend=await listen(service.server);
  t.after(()=>new Promise(resolve=>frontend.close(resolve)));
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const desktop=await browser.newContext({viewport:{width:1440,height:990},permissions:['clipboard-read','clipboard-write']});
  const mobile=await browser.newContext({...devices['Pixel 7']});
  const tablet=await browser.newContext({...devices['iPad (gen 7) landscape']});
  const [a,b,c]=await Promise.all([desktop.newPage(),mobile.newPage(),tablet.newPage()]);
  const errors=[];
  for (const page of [a,b,c]) page.on('pageerror',error=>errors.push(error.message));

  await a.goto(url);
  await isVisible(a.getByText('即時伺服器已連線'));
  assert.equal(await a.locator('#arena-world').evaluate(canvas=>canvas.getBoundingClientRect().width===innerWidth),true);
  if (process.env.QA_SCREENSHOT_DIR) {
    await mkdir(process.env.QA_SCREENSHOT_DIR,{recursive:true});
    await a.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'home-desktop.png'),fullPage:true,animations:'disabled'});
  }
  await a.locator('#nickname').fill('桌面甲');
  await a.getByRole('button',{name:'建立房間',exact:true}).click();
  await isVisible(a.getByRole('heading',{name:'派對房間'}));
  const code=await a.locator('.room-code').innerText();
  await a.locator('[data-action="copy"]').click();
  const invite=await a.evaluate(()=>navigator.clipboard.readText());
  assert.equal(new URL(invite).searchParams.get('room'),code);

  await Promise.all([b.goto(invite),c.goto(invite)]);
  await isVisible(b.getByText('即時伺服器已連線'));
  await isVisible(b.getByRole('heading',{name:'加入派對'}));
  assert.equal(await b.locator('.invite-room .room-code').innerText(),code);
  assert.equal(await b.locator('input[name=code]').count(),0);
  assert.equal(await b.getByRole('button',{name:'建立房間',exact:true}).count(),0);
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if (process.env.QA_SCREENSHOT_DIR) await b.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'invite-mobile.png'),fullPage:true,animations:'disabled'});
  await b.getByRole('textbox',{name:'玩家暱稱'}).fill('手機乙');
  await b.getByRole('button',{name:'機器人',exact:true}).tap();
  await b.getByRole('button',{name:'藍色',exact:true}).tap();
  await b.getByRole('button',{name:'加入房間',exact:true}).tap();
  await c.getByRole('textbox',{name:'玩家暱稱'}).fill('平板丙');
  await c.getByRole('button',{name:'以觀眾身分加入'}).tap();
  await isVisible(c.getByText('觀戰者 · 1'));
  await isVisible(a.getByText('手機乙',{exact:true}));
  const guestAvatar=a.locator('.roster-row').filter({hasText:'手機乙'}).locator('.avatar');
  assert.equal(await guestAvatar.innerText(),'🤖');
  assert.match(await guestAvatar.getAttribute('style'),/#70e7ff/);
  if (process.env.QA_SCREENSHOT_DIR) await a.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'lobby-desktop.png'),animations:'disabled'});
  await a.getByRole('button',{name:'房間規則'}).click();
  await a.locator('dialog select[name=mode]').selectOption('classic');
  await a.locator('dialog select[name=rounds]').selectOption('3');
  await a.locator('dialog select[name=category]').selectOption('mind');
  await a.locator('dialog select[name=selection]').selectOption('manual');
  await a.locator('dialog input[name=chaos]').uncheck();
  await a.locator('dialog input[name=items]').uncheck();
  await a.getByRole('button',{name:'儲存房間規則'}).click();
  await b.getByRole('textbox',{name:'聊天訊息'}).fill('手機可以操作');
  await b.getByRole('button',{name:'送出聊天訊息'}).tap();
  await isVisible(a.getByText('手機可以操作',{exact:true}));
  await b.reload();
  await isVisible(b.getByRole('heading',{name:'派對房間'}));
  await a.getByRole('button',{name:'我準備好了'}).click();
  await b.getByRole('button',{name:'我準備好了'}).tap();
  await a.getByRole('button',{name:'開始比賽'}).click();

  for (const [index,game] of ['guess','minority','buttons'].entries()) {
    const pick=a.locator(`[data-action="pick"][data-id="${game}"]`);
    await isVisible(pick,10000);
    await pick.click();
    if (game==='guess') {
      await a.getByRole('button',{name:'40',exact:true}).click();
      await isVisible(a.getByText(/答對了.*40.2/));
      if (process.env.QA_SCREENSHOT_DIR) await a.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'how-to.png'),fullPage:false,animations:'disabled'});
    }
    await a.getByRole('button',{name:'看懂了，準備開始'}).click();
    await isVisible(a.getByRole('button',{name:'已確認，等待其他玩家',exact:false}));
    await b.getByRole('button',{name:'看懂了，準備開始'}).tap();
    if (game==='guess') {
      await a.getByRole('spinbutton',{name:'輸入 0–100'}).fill('50');
      await b.getByRole('spinbutton',{name:'輸入 0–100'}).fill('17');
      assert.equal(await c.locator('.play-card [name=answer]').count(),0);
      await a.getByRole('button',{name:'確認送出'}).click();
      await b.getByRole('button',{name:'確認送出'}).tap();
    } else if (game==='minority') {
      await isVisible(a.getByRole('button',{name:'A 方',exact:true}));
      await a.keyboard.press('1');
      await b.getByRole('button',{name:'B 方',exact:true}).tap();
    } else {
      await a.getByRole('button',{name:'藍色',exact:true}).click();
      await b.getByRole('button',{name:'綠色',exact:true}).tap();
    }
    await isVisible(a.getByText(`第 ${index+1} 輪結算`));
    const proceed=index===2?'看總排名':'前往下一輪';
    await a.getByRole('button',{name:proceed}).click();
    await b.getByRole('button',{name:proceed}).tap();
  }
  await isVisible(c.getByRole('heading',{name:'混亂之王'}));
  await isVisible(a.getByRole('heading',{name:'完整排行榜'}));
  const [image]=await Promise.all([a.waitForEvent('download'),a.getByRole('button',{name:'下載結算圖片'}).click()]);
  assert.match(image.suggestedFilename(),/\.png$/);
  const bytes=await readFile(await image.path());
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  await a.getByRole('button',{name:'返回房間',exact:true}).click();
  await isVisible(b.getByRole('heading',{name:'派對房間'}));
  await a.getByRole('button',{name:'遊戲紀錄',exact:true}).click();
  await isVisible(a.getByText('1 場派對',{exact:false}));
  assert.deepEqual(errors,[]);
});

test('遊戲圖鑑可進入指定遊戲的真人對 AI 單輪練習',async t=>{
  const service=createPartyServer({scale:.16,tickRate:15});
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  await isVisible(page.getByText('即時伺服器已連線'));
  await page.locator('#nickname').fill('練習玩家');
  await page.locator('.nav-link[data-action="catalog"]').click();
  assert.equal(await page.locator('.game-card').count(),26);
  await page.locator('[data-action="filter-catalog"][data-id="mind"]').click();
  assert.equal(await page.locator('.game-card').count(),6);
  await page.locator('[data-action="game-guide"][data-id="guess"]').click();
  await page.getByRole('button',{name:'和 AI 練習'}).click();
  await isVisible(page.getByRole('button',{name:'看懂了，準備開始'}));
  assert.equal(await page.locator('.tutorial-deadline').count(),0);
  await page.getByRole('button',{name:'看懂了，準備開始'}).click();
  await isVisible(page.getByRole('spinbutton',{name:'輸入 0–100'}));
  assert.equal(await page.locator('.roster-row').count(),4);
  await page.getByRole('spinbutton',{name:'輸入 0–100'}).fill('29');
  await page.getByRole('button',{name:'確認送出'}).click();
  await page.getByRole('button',{name:'看總排名'}).click();
  await isVisible(page.getByRole('heading',{name:'混亂之王'}));
  await page.getByRole('button',{name:'離開房間',exact:true}).click();
  await page.getByRole('button',{name:'離開',exact:true}).click();
  await isVisible(page.getByRole('heading',{name:'CHAOS PARTY'}));
});

test('搶星大賽同步鍵盤、手機點地與拖曳、衝刺及道具',async t=>{
  const service=createPartyServer({scale:.48,tickRate:20});
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const desktop=await browser.newContext({viewport:{width:1440,height:900}});
  const mobile=await browser.newContext({...devices['Pixel 7']});
  const [a,b]=await Promise.all([desktop.newPage(),mobile.newPage()]);
  const tracks=new Map();
  for (const page of [a,b]) {
    const frames=[];
    tracks.set(page,frames);
    page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
      const message=JSON.parse(payload);
      if (message.type==='arena' || message.room?.screen?.arena) frames.push(message);
    }));
  }
  await a.goto(url);
  await isVisible(a.getByText('即時伺服器已連線'));
  await a.locator('#nickname').fill('鍵盤跑者');
  await a.getByRole('button',{name:'建立房間',exact:true}).click();
  await isVisible(a.getByRole('heading',{name:'派對房間'}));
  const code=await a.locator('.room-code').innerText();
  await b.goto(url+'/?room='+code);
  await isVisible(b.getByText('即時伺服器已連線'));
  await b.getByRole('textbox',{name:'玩家暱稱'}).fill('觸控跑者');
  await b.getByRole('button',{name:'加入房間',exact:true}).tap();
  const lobbyChat=b.getByRole('button',{name:/房間聊天室/});
  await isVisible(lobbyChat);
  assert.equal(await lobbyChat.getAttribute('aria-expanded'),'false');
  await lobbyChat.tap();
  await isVisible(b.getByRole('textbox',{name:'聊天訊息'}));
  await lobbyChat.tap();
  await a.getByRole('button',{name:'我準備好了'}).click();
  await b.getByRole('button',{name:'我準備好了'}).tap();
  await a.getByRole('button',{name:'開始比賽'}).click();
  await isVisible(a.getByRole('heading',{name:'搶星開局'}));
  await isVisible(a.locator('.arena-live'));
  await isVisible(b.locator('.arena-stick'));
  await isVisible(b.getByText('撿星星得分',{exact:true}));
  const aFrames=tracks.get(a),bFrames=tracks.get(b);
  const aStart=aFrames.find(m=>m.type==='state').room;
  const bStart=bFrames.find(m=>m.type==='state').room;
  const own=aStart.screen.arena.self,peer=bStart.screen.arena.self;
  assert.notEqual(own,peer);
  assert.deepEqual(aStart.screen.arena.ids,bStart.screen.arena.ids);
  assert.deepEqual(aStart.arenaFrame,bStart.arenaFrame);
  assert.equal(await a.locator('.play-card').count(),0);
  assert.equal(await a.locator('.arena-live').evaluate(node=>node.getBoundingClientRect().height===innerHeight),true);
  const ownStart=aStart.arenaFrame.players[own];
  const theirStart=bStart.arenaFrame.players[peer];
  const live=service.engine.rooms.get(code).gameState;
  live.chaosEnabled=false;
  const hKey=ownStart[0]<660?'d':'a',vKey=ownStart[1]<410?'s':'w';
  await a.keyboard.down(hKey);
  await a.keyboard.down(vKey);
  await a.keyboard.press('Space');
  await new Promise(resolve=>setTimeout(resolve,470));
  await a.keyboard.up(hKey);
  await a.keyboard.up(vKey);
  const cdp=await mobile.newCDPSession(b);
  const viewport=b.viewportSize();
  const origin={id:1,x:Math.round(viewport.width*.58),y:Math.round(viewport.height*.47)};
  const thumb={id:origin.id,x:origin.x+(theirStart[0]<660?26:-26),y:origin.y+(theirStart[1]<410?26:-26)};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[origin]});
  await isVisible(b.locator('.arena-stick[data-floating]'));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[thumb]});
  await new Promise(resolve=>setTimeout(resolve,400));
  const dash=await b.locator('[data-arena-dash]').boundingBox();
  const tap={id:2,x:Math.round(dash.x+dash.width/2),y:Math.round(dash.y+dash.height/2)};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[thumb,tap]});
  await new Promise(resolve=>setTimeout(resolve,180));
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await b.locator('.arena-stick[data-floating]').count(),0);
  assert.ok(aFrames.some(m=>m.type==='arena'&&(m.frame.players[peer][4]&1)!==0));
  const moved=(frames,index,initial)=>frames.some(m=>m.type==='arena'&&Math.hypot(m.frame.players[index][0]-initial[0],m.frame.players[index][1]-initial[1])>22);
  assert.equal(moved(bFrames,own,ownStart),true);
  assert.equal(moved(aFrames,peer,theirStart),true);
  const beforeTap=aFrames.findLast(m=>m.type==='arena').frame;
  const tapStart=beforeTap.players[peer];
  await b.touchscreen.tap(Math.round(viewport.width*(tapStart[0]<660?.85:.15)),Math.round(viewport.height*.46));
  await new Promise(resolve=>setTimeout(resolve,560));
  assert.equal(moved(aFrames.filter(m=>m.frame?.time>beforeTap.time),peer,tapStart),true);
  const beforeMouse=bFrames.findLast(m=>m.type==='arena').frame;
  const pointerStart=beforeMouse.players[own];
  await a.mouse.move(pointerStart[0]<660?1040:410,pointerStart[1]<410?612:295);
  await a.mouse.down();
  await new Promise(resolve=>setTimeout(resolve,510));
  await a.mouse.up();
  assert.equal(moved(bFrames.filter(m=>m.frame?.time>beforeMouse.time),own,pointerStart),true);
  function putCrate(index,power) {
    const p=live.players[index];
    p.item='';
    p.stunned=0;
    live.crates=[{id:++live.crateId,x:p.x,y:p.y,power,until:Date.now()+10000}];
  }
  putCrate(own,'shield');
  await isVisible(a.getByText('道具自動',{exact:true}));
  assert.equal(await a.locator('[data-arena-item]').count(),0);
  await new Promise(resolve=>setTimeout(resolve,260));
  assert.ok(bFrames.some(m=>m.type==='arena'&&(m.frame.players[own][4]&8)!==0));
  await b.getByRole('button',{name:'選單',exact:true}).tap();
  await b.getByRole('button',{name:'遊戲設定',exact:true}).tap();
  await b.getByRole('switch',{name:'競技場自動使用道具'}).uncheck();
  await b.getByRole('button',{name:'關閉',exact:true}).tap();
  await isVisible(b.getByRole('button',{name:'道具槽目前是空的'}),3000);
  putCrate(peer,'magnet');
  const magnet=b.getByRole('button',{name:/使用磁鐵/});
  await isVisible(magnet,3000);
  await magnet.tap();
  await isVisible(b.getByRole('button',{name:'道具槽目前是空的'}),3000);
  assert.ok(aFrames.some(m=>m.type==='arena'&&(m.frame.players[peer][4]&16)!==0));
  await a.getByRole('button',{name:'玩法',exact:true}).click();
  await isVisible(a.locator('dialog .arena-rule'));
  await a.getByRole('button',{name:'關閉',exact:true}).click();
  if (process.env.QA_SCREENSHOT_DIR) {
    await mkdir(process.env.QA_SCREENSHOT_DIR,{recursive:true});
    await a.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'arena-desktop.png'),animations:'disabled'});
    await b.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'arena-mobile.png'),animations:'disabled'});
  }
  await isVisible(a.getByRole('button',{name:'前往下一輪'}),18000);
  await a.getByRole('button',{name:'前往下一輪'}).click();
  await b.getByRole('button',{name:'前往下一輪'}).tap();
  await isVisible(a.getByRole('heading',{name:'金星空投'}));
  await Promise.all([a,b].map(page=>isVisible(page.getByText('金星空投 · 跑向金圈！',{exact:true}))));
  const drop=bFrames.findLast(m=>m.type==='arena'&&m.frame.vaults?.length);
  assert.ok(drop);
  assert.ok(aFrames.some(m=>m.type==='arena'&&m.frame.vaults?.[0]?.[3]===drop.frame.vaults[0][3]));
  if (process.env.QA_SCREENSHOT_DIR) {
    await a.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'star-drop.png'),animations:'disabled'});
  }
  await isVisible(a.getByText('星核已落地 · +10！',{exact:true}),12000);
  const core=aFrames.findLast(m=>m.type==='arena'&&m.frame.core?.[3]);
  assert.ok(core);
  await isVisible(b.getByText('星核已落地 · +10！',{exact:true}));
  assert.ok(bFrames.some(m=>m.type==='arena'&&m.frame.core?.[2]===core.frame.core[2]));
  if (process.env.QA_SCREENSHOT_DIR) {
    await a.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'star-core.png'),animations:'disabled'});
  }
});

test('輸入被延後 350 毫秒時，競技場仍先畫出本機角色移動',async t=>{
  const service=createPartyServer({scale:.48,tickRate:20});
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:850}});
  const color=colors[4];
  await page.addInitScript(playerColor=>{
    localStorage.setItem('chaos-profile',JSON.stringify({name:'測試跑者',avatar:'👾',color:playerColor}));
    const originalSend=WebSocket.prototype.send;
    WebSocket.prototype.send=function(data) {
      if (typeof data==='string'&&JSON.parse(data).type==='input') {
        setTimeout(()=>{if (this.readyState===WebSocket.OPEN) originalSend.call(this,data);},350);
      } else originalSend.call(this,data);
    };
    const context=CanvasRenderingContext2D.prototype;
    const arc=context.arc,fill=context.fill,begin=context.beginPath;
    let body=null;
    context.beginPath=function(...args) { body=null;return begin.apply(this,args); };
    context.arc=function(x,y,r,...args) {
      if (this.canvas.id==='arena-world'&&r===21) body={x,y};
      return arc.call(this,x,y,r,...args);
    };
    context.fill=function(...args) {
      if (body&&this.fillStyle===playerColor) window.arenaPosition={...body};
      return fill.apply(this,args);
    };
  },color);
  await page.goto(url);
  await isVisible(page.getByText('即時伺服器已連線'));
  await page.getByRole('button',{name:'和 AI 試玩',exact:true}).click();
  await page.getByRole('button',{name:'進入競技場'}).click();
  await isVisible(page.locator('.arena-live'));
  const room=[...service.engine.rooms.values()][0];
  const player=room.gameState.players.find(p=>!p.bot);
  const x=player.x;
  await page.waitForFunction(startX=>Math.abs(window.arenaPosition?.x-startX)<2,x);
  const key=x<660?'ArrowRight':'ArrowLeft';
  await page.keyboard.down(key);
  await page.waitForFunction(startX=>Math.abs(window.arenaPosition?.x-startX)>10,x,{timeout:275});
  assert.equal(player.x,x);
  for (let i=0;i<26&&Math.abs(player.x-x)<=8;i++) await new Promise(resolve=>setTimeout(resolve,25));
  assert.ok(Math.abs(player.x-x)>8);
  await page.keyboard.up(key);
});

test('無效邀請清楚顯示原因，加入失敗可保留暱稱和頭像',async t=>{
  const service=createPartyServer();
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url+'/?room=123');
  await isVisible(page.getByRole('heading',{name:'邀請連結有誤'}));
  assert.equal(await page.getByRole('button',{name:'加入房間',exact:true}).count(),0);
  await page.getByRole('button',{name:'回到大廳',exact:true}).click();
  assert.equal(new URL(page.url()).searchParams.has('room'),false);
  await isVisible(page.getByRole('button',{name:'建立房間',exact:true}));
  await page.goto(url+'/?room=000000');
  await isVisible(page.getByText('即時伺服器已連線'));
  const nickname=page.getByRole('textbox',{name:'玩家暱稱'});
  await nickname.fill('留住我的角色');
  await page.getByRole('button',{name:'狐狸',exact:true}).click();
  await page.getByRole('button',{name:'加入房間',exact:true}).click();
  await isVisible(page.getByRole('alert').getByText(/找不到/));
  assert.equal(await nickname.inputValue(),'留住我的角色');
  assert.equal(await page.getByRole('button',{name:'狐狸',exact:true}).getAttribute('aria-pressed'),'true');
});

test('同一分頁開新邀請，可以返回原座位或加入新房',async t=>{
  const service=createPartyServer();
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  async function host(name) {
    const page=await browser.newPage();
    await page.goto(url);
    await isVisible(page.getByText('即時伺服器已連線'));
    await page.getByRole('textbox',{name:'玩家暱稱'}).fill(name);
    await page.getByRole('button',{name:'建立房間',exact:true}).click();
    await isVisible(page.getByRole('heading',{name:'派對房間'}));
    return [page,await page.locator('.room-code').innerText()];
  }
  const [guest,oldCode]=await host('原房主');
  const [,newCode]=await host('朋友房主');
  const link=url+'/?room='+newCode;
  await guest.goto(link);
  await isVisible(guest.getByRole('heading',{name:'加入派對'}));
  await guest.getByRole('button',{name:'回到原本的房間'}).click();
  await isVisible(guest.getByRole('heading',{name:'派對房間'}));
  assert.equal(await guest.locator('.room-code').innerText(),oldCode);
  await guest.goto(link);
  await guest.getByRole('button',{name:'加入房間',exact:true}).click();
  await isVisible(guest.getByRole('heading',{name:'派對房間'}));
  assert.equal(await guest.locator('.room-code').innerText(),newCode);
});

test('首頁可試玩爆彈接力和狂撞彈珠，場地收到爆彈和球門狀態',async t=>{
  const service=createPartyServer({scale:.27,tickRate:16});
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:920}});
  const errors=[];
  const frames=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    const message=JSON.parse(payload);
    if (message.type==='arena') frames.push(message.frame);
  }));
  await page.goto(url);
  await isVisible(page.getByText('即時伺服器已連線'));
  await page.getByRole('textbox',{name:'玩家暱稱'}).fill('試玩玩家');
  for (const [title,field,file] of [['爆彈接力','bomb','bomb-mode.png'],['狂撞彈珠','ball','ball-mode.png']]) {
    frames.length=0;
    await page.getByRole('button',{name:'試玩'+title,exact:true}).click();
    await page.getByRole('button',{name:'進入競技場'}).click();
    await isVisible(page.locator('.arena-live'));
    await new Promise(resolve=>setTimeout(resolve,450));
    assert.ok(frames.some(frame=>Array.isArray(frame[field])));
    if (process.env.QA_SCREENSHOT_DIR) {
      await mkdir(process.env.QA_SCREENSHOT_DIR,{recursive:true});
      await page.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,file),animations:'disabled'});
    }
    await page.getByRole('button',{name:'選單',exact:true}).click();
    await page.getByRole('button',{name:'離開房間',exact:true}).click();
    await page.getByRole('button',{name:'離開',exact:true}).click();
    await isVisible(page.getByRole('heading',{name:'CHAOS PARTY'}));
  }
  assert.deepEqual(errors,[]);
});
