import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir,readFile } from 'node:fs/promises';
import { accessSync } from 'node:fs';
import { join } from 'node:path';
import { chromium,devices } from 'playwright-core';
import { createPartyServer } from '../server/index.js';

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
  assert.equal(await a.locator('.hero img').evaluate(async image=>{await image.decode();return image.naturalWidth;}),1536);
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
  assert.equal(await b.locator('input[name=code]').inputValue(),code);
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  if (process.env.QA_SCREENSHOT_DIR) await b.screenshot({path:join(process.env.QA_SCREENSHOT_DIR,'home-mobile.png'),fullPage:true,animations:'disabled'});
  await b.locator('#nickname').fill('手機乙');
  await b.getByRole('button',{name:'更換頭像與代表色'}).tap();
  await b.locator('[data-action="avatar"][data-index="2"]').tap();
  await b.getByRole('button',{name:'儲存角色'}).tap();
  await b.getByRole('button',{name:'加入',exact:true}).tap();
  await c.locator('#nickname').fill('平板丙');
  await c.getByRole('button',{name:'以觀眾身分加入'}).tap();
  await isVisible(c.getByText('觀戰者 · 1'));
  await isVisible(a.getByText('手機乙',{exact:true}));
  await a.getByRole('button',{name:'房間規則'}).click();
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
  await page.getByRole('button',{name:'迷你遊戲',exact:true}).click();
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

test('從首頁試玩兩款新遊戲，驗證場景配樂和搶星、補貨音效',async t=>{
  const service=createPartyServer({scale:.24,tickRate:15});
  const url=await listen(service.server);
  t.after(()=>service.close());
  const browser=await chromium.launch({headless:true,executablePath:browserPath??defaultBrowser});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.addInitScript(()=>{
    window.partyAudio=[];
    const start=OscillatorNode.prototype.start;
    OscillatorNode.prototype.start=function(...args) {
      window.partyAudio.push({voice:this.type,frequency:this.frequency.value});
      return start.apply(this,args);
    };
  });
  await page.goto(url);
  await isVisible(page.getByText('即時伺服器已連線'));
  await page.locator('#nickname').fill('星星玩家');
  await page.getByRole('button',{name:'試玩搶星風暴'}).click();
  await page.getByRole('button',{name:'看懂了，準備開始'}).click();
  await page.waitForFunction(()=>{
    if (document.querySelector('.game-feedback.correct')) return true;
    document.querySelector('button.cell.gold,button.cell.star')?.click();
    return false;
  },{},{polling:150,timeout:6000});
  await page.waitForFunction(()=>window.partyAudio.some(note=>note.voice==='square'),{},{timeout:4000});
  await page.getByRole('button',{name:'離開房間',exact:true}).click();
  await page.getByRole('button',{name:'離開',exact:true}).click();
  await page.getByRole('button',{name:'試玩甜點搶單'}).click();
  await page.getByRole('button',{name:'看懂了，準備開始'}).click();
  await page.getByRole('button',{name:/補貨 草莓/}).click();
  await isVisible(page.getByText('草莓已補貨 +2'));
  await page.waitForFunction(()=>window.partyAudio.some(note=>note.voice==='sawtooth'),{},{timeout:4000});
  assert.ok(await page.evaluate(()=>new Set(window.partyAudio.map(note=>note.frequency)).size>=9));
});
