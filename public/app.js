import { websocket } from './config.js';
import { catalog,categories,avatars,colors,items } from './catalog.js';
import { esc,btn,home,catalogMarkup,profileForm,settingsForm,personalSettings,statusText } from './layout.js';
import { roomHeader,roster,chat,renderBoardRanking,itemsPanel,roundView,finalView } from './game-view.js';
import { audioPrefs,unlockAudio,sound } from './audio.js';

const main=document.querySelector('#main');
const dialog=document.querySelector('#dialog');
const toast=document.querySelector('#toast');
const memory=new WeakMap();
const notes=new Map();
let profile=read(localStorage,'chaos-profile',{name:'',avatar:avatars[0],color:colors[0]});
let prefs=read(localStorage,'chaos-prefs',{volume:55,mute:false,music:true,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,colorblind:false});
let history=read(localStorage,'chaos-history',[]);
let session=read(sessionStorage,'chaos-session',null);
let room;
let view='home';
let filter='all';
let code=new URL(location.href).searchParams.get('room')?.replace(/\D/g,'').slice(0,6)??'';
let connection='connecting';
let socket;
let retry=0;
let retryTimer;
let syncTimer;
let messageId=0;
let offset=0;
let minRtt=Infinity;
let phaseKey='';
let countdownKey='';
let floorDirection;
let toastTimer;
let matchForDownload;
let modalProfile;
let pingMarker=0;
let joinPending=false;

function read(storage,key,fallback) {
  try { return JSON.parse(storage.getItem(key))??fallback; } catch { return fallback; }
}
function write(storage,key,value) { try { storage.setItem(key,JSON.stringify(value)); } catch { /* settings may be unavailable */ } }
function exitSession() {
  session=null;
  room=null;
  phaseKey='';
  try { sessionStorage.removeItem('chaos-session'); } catch { /* storage may be unavailable */ }
  const invite=new URL(location.href);
  if (invite.searchParams.has('room')) {
    invite.searchParams.delete('room');
    window.history.replaceState(null,'',invite);
  }
  code='';
  if (dialog.open) dialog.close();
  setView('home');
}
function notice(message) {
  if (!message) return;
  toast.textContent=message;
  toast.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{toast.hidden=true;},3400);
}

function connect() {
  clearTimeout(retryTimer);
  const address=websocket||`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/ws`;
  try { socket=new WebSocket(address); } catch { schedule(); return; }
  socket.addEventListener('open',()=>{
    retry=0;
    minRtt=Infinity;
    updateConnection('open');
    sync();
    clearInterval(syncTimer);
    syncTimer=setInterval(sync,3500);
    if (session) send('resume',{code:session.code,token:session.token},false);
  });
  socket.addEventListener('message',event=>{
    const m=JSON.parse(event.data);
    if (m.type==='sync') {
      if (m.request!==pingMarker) return;
      const elapsed=Date.now()-m.request;
      if (elapsed<=minRtt+50) { minRtt=Math.min(minRtt,elapsed); offset=m.serverNow+elapsed/2-Date.now(); }
      return;
    }
    if (m.type==='session') {
      joinPending=false;
      session={code:m.code,token:m.token,id:m.id};
      write(sessionStorage,'chaos-session',session);
      if (dialog.open) dialog.close();
      setView('room',false);
      return;
    }
    if (m.type==='state') {
      if (!session) return;
      const next=m.room;
      const key=`${next.code}:${next.round}:${next.phase}:${next.game??''}:${next.screen?.stage??''}`;
      if (phaseKey!==key) {
        if (next.phase!==room?.phase) {
          if (['roll','countdown'].includes(next.phase)) sound('count');
          if (next.phase==='play') sound('go');
          if (['result','final'].includes(next.phase)) sound(next.phase);
        }
        phaseKey=key;
        floorDirection=undefined;
        const answer=main.querySelector('[name="answer"]');
        if (answer) answer.value='';
      }
      const enteringFinal=next.phase==='final'&&room?.final?.id!==next.final.id;
      room=next;
      if (enteringFinal) {
        matchForDownload=room.final;
        if (room.final.ranking.some(p=>p.id===session.id) && !history.some(x=>x.id===room.final.id)) {
          history=[{...room.final,self:session.id},...history].slice(0,30);
          write(localStorage,'chaos-history',history);
        }
      }
      if (view==='room') render();
      return;
    }
    if (m.type==='exit') { joinPending=false; exitSession(); notice(m.message); return; }
    if (m.type==='error') {
      joinPending=false;
      if (m.code==='SESSION_EXPIRED') exitSession();
      notice(m.message);
      notes.delete(m.request);
      return;
    }
    if (m.type==='ack') {
      const handler=notes.get(m.request);
      if (typeof handler==='function') handler();
      notes.delete(m.request);
    }
  });
  socket.addEventListener('close',schedule);
  socket.addEventListener('error',()=>{ if (socket.readyState===WebSocket.OPEN) socket.close(); });
}
function schedule() {
  clearInterval(syncTimer);
  notes.clear();
  joinPending=false;
  updateConnection('offline');
  retryTimer=setTimeout(connect,Math.min(10000,500*2**retry++)+Math.random()*200);
}
function sync() {
  if (socket?.readyState!==WebSocket.OPEN) return;
  pingMarker=Date.now();
  socket.send(JSON.stringify({type:'sync',request:pingMarker}));
}
function send(type,details={},feedback=true,handler) {
  if (socket?.readyState!==WebSocket.OPEN) {
    if (feedback) notice('正在重新連線，請稍後再試。');
    return false;
  }
  const request=++messageId;
  if (handler) notes.set(request,handler);
  socket.send(JSON.stringify({type,request,...details}));
  return true;
}
function updateConnection(status) {
  connection=status;
  const label=document.querySelector('#connection-text');
  if (label) {
    label.textContent=statusText(status);
    label.previousElementSibling.className=status;
  }
  if (view==='room') render();
}

function patch(element,markup) {
  if (memory.get(element)===markup) return;
  const active=document.activeElement;
  const owned=element.contains(active);
  const key=owned?(active.dataset.key??active.name):null;
  const caret=owned&&Number.isInteger(active.selectionStart)?[active.selectionStart,active.selectionEnd]:null;
  const drafts=Object.fromEntries([...element.querySelectorAll('input[name]')].filter(i=>['nickname','code','message','answer'].includes(i.name)).map(i=>[i.name,i.value]));
  const log=element.querySelector('.chat-log');
  const scroll=log ? [log.scrollTop,log.scrollHeight-log.scrollTop-log.clientHeight<35] : null;
  const positions=new Map(prefs.reduced?[]:[...element.querySelectorAll('[data-rank-id]')].map(row=>[row.dataset.rankId,row.getBoundingClientRect().y]));
  element.innerHTML=markup;
  for (const input of element.querySelectorAll('input[name]')) if (Object.hasOwn(drafts,input.name)) input.value=drafts[input.name];
  if (key) {
    const next=[...element.querySelectorAll('input[name],button[data-key]')].find(node=>(node.dataset.key??node.name)===key);
    next?.focus({preventScroll:true});
    if (next&&caret) next.setSelectionRange?.(...caret);
  }
  const nextLog=element.querySelector('.chat-log');
  if (nextLog) nextLog.scrollTop=!scroll||scroll[1]?nextLog.scrollHeight:scroll[0];
  if (positions.size) for (const row of element.querySelectorAll('[data-rank-id]')) {
    const adjustment=positions.get(row.dataset.rankId)-row.getBoundingClientRect().y;
    if (adjustment) row.animate([{transform:`translateY(${adjustment}px)`},{transform:'none'}],{duration:360,easing:'ease-out'});
  }
  memory.set(element,markup);
}
function setView(next,scroll=true) {
  if (view!==next) {
    if (view==='home') {
      formProfile();
      code=main.querySelector('[name="code"]')?.value??code;
    }
    view=next;
    if (scroll) window.scrollTo({top:0,behavior:'instant'});
  }
  render();
}
function render() {
  document.querySelectorAll('.nav-link').forEach(b=>{
    const selected=b.dataset.action===(view==='room'?'home':view);
    b.classList.toggle('selected',selected);
    if (selected) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  if (view==='home') return patch(main,home(profile,code,connection,Boolean(session)));
  if (view==='catalog') return patch(main,catalogMarkup(filter,true));
  if (view==='history') return patch(main,historyMarkup());
  if (!room||!session) return patch(main,'<section class="panel empty-state"><h1>正在進入房間…</h1><p>請稍候。</p></section>');
  const me=room.people.find(p=>p.id===session.id);
  if (!me) return;
  if (!main.querySelector('#room-layout')) {
    patch(main,'<div id="room-layout"><div id="room-header"></div><p id="room-status" class="reconnect-banner" hidden>連線中斷，正在重新加入房間…</p><div class="room-columns"><div class="room-primary"><div id="match-area"></div><div id="item-area"></div></div><aside><div id="roster-area"></div><div id="score-area"></div><div id="chat-area"></div></aside></div></div>');
  }
  document.querySelector('#room-status').hidden=connection==='open';
  patch(document.querySelector('#room-header'),roomHeader(room,me));
  patch(document.querySelector('#match-area'),roundView(room,me));
  patch(document.querySelector('#item-area'),itemsPanel(room,me));
  patch(document.querySelector('#roster-area'),roster(room,me.id));
  patch(document.querySelector('#score-area'),room.phase==='final'?'':renderBoardRanking(room));
  patch(document.querySelector('#chat-area'),chat(room));
  paintFloor();
  updateClocks();
}

function historyMarkup() {
  return `<section class="catalog-page page-enter"><div class="page-heading"><span class="eyebrow"><i></i> 本機紀錄</span><h1>遊戲紀錄</h1><p>保留此瀏覽器最近 30 場派對的排行榜與稱號。</p></div>
  ${history.length?`<p class="stat-line">${history.length} 場派對 · ${history.reduce((s,m)=>s+m.rounds,0)} 輪挑戰 · ${history.filter(m=>m.ranking.some(p=>p.id===m.self&&p.rank===1)).length} 場第一名</p><div class="game-cards">${history.map((m,i)=>`<article class="panel game-card"><span class="category-icon">🏆</span><h2>${esc(m.ranking[0]?.name??'—')}</h2><p>${new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeStyle:'short'}).format(m.at)} · ${m.rounds} 輪 · ${m.ranking.length} 人</p>${btn('觀看結算','history-detail','secondary',`data-index="${i}"`)}</article>`).join('')}</div>`:'<div class="panel empty-state"><h2>還沒有遊戲紀錄</h2><p>完成一場派對後，結算會自動儲存。</p>'+btn('回到大廳','home','primary')+'</div>'}</section>`;
}

function formProfile() {
  const nickname=main.querySelector('[name="nickname"]');
  if (view==='home'&&nickname) {
    profile.name=nickname.value.trim();
    write(localStorage,'chaos-profile',profile);
  }
  return profile;
}
function starting(type,details={}) {
  if (session) { notice('請先離開目前的房間。'); setView('room'); return; }
  if (joinPending) return;
  const local=formProfile();
  if (!local.name || [...local.name].length>18) {
    if (view!=='home' || dialog.open) { dialog.close(); setView('home'); }
    notice('請輸入 1～18 字的暱稱，再開始派對。');
    document.querySelector('#nickname')?.focus();
    return;
  }
  if (type==='join'&&!/^\d{6}$/.test(details.code)) {
    notice('請輸入六位數房間代碼。');
    main.querySelector('[name="code"]')?.focus();
    return;
  }
  joinPending=send(type,{...local,...details});
}
function show(title,markup) {
  dialog.innerHTML=`<div class="dialog-inner"><header><h2>${esc(title)}</h2><button class="icon-button" data-action="close" aria-label="關閉">×</button></header>${markup}</div>`;
  if (!dialog.open) dialog.showModal();
}
function gameplayHelp() {
  show('玩法說明',`<div class="guide"><ol><li>輸入暱稱，建立房間或使用六位代碼加入。</li><li>每位玩家點選「我準備好了」，由房主開始。單人模式會自動加入 AI。</li><li>依提示完成迷你遊戲。電腦可用數字鍵選答案，移動遊戲可用方向鍵或 WASD。手機可直接點畫面。</li><li>分數按名次換算。全體準備迎接回合倍率、道具和可能出現的混亂事件。</li><li>所有回合結束後看總排名，或下載結算圖片。</li></ol>${btn('瀏覽遊戲圖鑑','catalog','primary')}</div>`);
}
function applyPrefs() {
  document.documentElement.classList.toggle('reduced',prefs.reduced);
  document.documentElement.classList.toggle('colorblind',prefs.colorblind);
  const button=document.querySelector('[data-action="sound"]');
  button.textContent=prefs.mute?'♩':'♫';
  button.setAttribute('aria-pressed',String(!prefs.mute));
  button.title=prefs.mute?'解除靜音':'靜音';
  audioPrefs(prefs);
  write(localStorage,'chaos-prefs',prefs);
}
function updateClocks() {
  const now=Date.now()+offset;
  for (const node of document.querySelectorAll('[data-deadline]')) {
    const diff=Math.max(0,Number(node.dataset.deadline)-now);
    const seconds=Math.ceil(diff/1000);
    const label=node.dataset.clockKey==='countdown'?(seconds||'開始'):`${seconds} 秒`;
    if (node.textContent!==String(label)) node.textContent=label;
    node.classList.toggle('urgent',seconds<=3);
    if (node.dataset.clockKey==='countdown') {
      const key=phaseKey+':'+seconds;
      if (key!==countdownKey && seconds) sound('count');
      countdownKey=key;
    }
  }
}
function input(value) {
  if (room?.phase!=='play') return;
  send('input',{round:room.round,stage:room.screen.stage,value});
}
function paintFloor() {
  if (!room?.screen?.control || room.screen.control.type!=='floor') return;
  for (const b of main.querySelectorAll('[data-action="floor-direction"]')) {
    const selected=JSON.parse(b.dataset.value)===floorDirection;
    b.classList.toggle('chosen',selected);
    b.setAttribute('aria-pressed',String(selected));
  }
}
async function copyInvite() {
  const link=new URL(location.href);
  link.searchParams.set('room',room.code);
  try {
    await navigator.clipboard.writeText(link.href);
    notice('已複製邀請連結。');
  } catch {
    show('邀請朋友',`<label class="field-label">房間代碼 ${room.code}</label><input name="invite" readonly value="${esc(link.href)}" aria-label="邀請連結">`);
    dialog.querySelector('input').select();
  }
}

async function fullScreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else notice('此瀏覽器未提供網頁全螢幕。');
  } catch { notice('瀏覽器目前無法進入全螢幕。'); }
}

function download(final) {
  if (!final) return;
  const canvas=document.createElement('canvas');
  canvas.width=1000;
  canvas.height=320+67*final.ranking.length+46*Math.ceil(final.awards.length/2);
  const c=canvas.getContext('2d');
  const bg=c.createLinearGradient(0,0,canvas.width,canvas.height);
  bg.addColorStop(0,'#251749'); bg.addColorStop(1,'#100c20');
  c.fillStyle=bg; c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#ddff78'; c.font='900 60px system-ui'; c.fillText('CHAOS PARTY',54,95);
  c.fillStyle='#fff'; c.font='700 28px "Microsoft JhengHei", sans-serif'; c.fillText(`混亂派對 · 最終結算 · ${final.rounds} 輪`,56,148);
  final.ranking.forEach((p,i)=>{
    const y=203+67*i;
    c.fillStyle=i%2?'#2b2150':'#34275b'; c.fillRect(54,y-27,892,58);
    c.fillStyle=p.color; c.fillRect(54,y-27,6,58);
    c.fillStyle='#fff'; c.font='bold 25px "Microsoft JhengHei", sans-serif';
    c.fillText(`${p.rank}     ${p.avatar}  ${p.name}`,76,y+10,670);
    c.textAlign='right'; c.fillText(`${p.score} 分`,918,y+10); c.textAlign='left';
  });
  const top=242+67*final.ranking.length;
  c.fillStyle='#f995d8'; c.font='bold 23px "Microsoft JhengHei", sans-serif';
  if (final.awards.length) c.fillText('派對稱號',55,top-20);
  final.awards.forEach((award,i)=>{
    const p=final.ranking.find(row=>row.id===award.id);
    c.fillStyle='#eadffd'; c.font='21px "Microsoft JhengHei", sans-serif';
    c.fillText(`${award.title} · ${p.name}`,55+(i%2)*450,top+21+46*Math.floor(i/2),420);
  });
  canvas.toBlob(blob=>{
    if (!blob) { notice('無法產生圖片。'); return; }
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url; link.download='chaos-party-'+final.id.slice(0,8)+'.png'; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
    notice('已產生結算圖片。');
  },'image/png');
}

document.addEventListener('click',event=>{
  if (event.target===dialog) { dialog.close(); return; }
  const button=event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  unlockAudio();
  const {action,id,index,value,text,unavailable}=button.dataset;
  if (!['answer','floor-cell','floor-direction'].includes(action)) sound('press');
  switch (action) {
    case 'home': case 'catalog': case 'history':
      if (dialog.open) dialog.close();
      if (action==='catalog') filter='all';
      setView(action);
      break;
    case 'room': setView('room'); break;
    case 'filter-catalog': filter=id; setView('catalog'); break;
    case 'close': dialog.close(); break;
    case 'settings': show('遊戲設定',personalSettings(prefs)); break;
    case 'fullscreen': fullScreen(); break;
    case 'help': gameplayHelp(); break;
    case 'sound': prefs.mute=!prefs.mute; applyPrefs(); break;
    case 'create': starting('create'); break;
    case 'practice': starting('practice',{game:id}); break;
    case 'spectate': starting('join',{code:main.querySelector('[name="code"]')?.value.trim(),spectator:true}); break;
    case 'avatar': case 'color': {
      const editing=dialog.open&&dialog.querySelector('.identity');
      const current=editing?modalProfile:formProfile();
      current[action]=(action==='avatar'?avatars:colors)[Number(index)];
      if (editing) {
        current.name=dialog.querySelector('[name="nickname"]').value;
        dialog.querySelector('.identity').outerHTML=profileForm(current,true);
      } else {
        write(localStorage,'chaos-profile',profile);
        render();
      }
      break;
    }
    case 'rules': show('房間規則',settingsForm(room.settings)); break;
    case 'edit-profile': {
      const me=room.people.find(p=>p.id===session.id);
      modalProfile={name:me.name,avatar:me.avatar,color:me.color};
      show('編輯角色',profileForm(modalProfile,true));
      break;
    }
    case 'save-profile': {
      const current={...modalProfile,name:dialog.querySelector('[name="nickname"]').value.trim()};
      send('profile',current,true,()=>{profile=current;write(localStorage,'chaos-profile',profile);dialog.close();});
      break;
    }
    case 'game-guide': {
      const g=catalog[id];
      show(g.name,`<div class="detail-guide" style="--accent:${categories[g.category].color}"><span class="category-icon">${g.icon}</span><p>${g.description}</p><p class="muted">${g.min}–${g.max} 人 · 約 ${g.seconds} 秒</p>${btn('和 AI 練習','practice','primary',`data-id="${id}"`)}</div>`);
      break;
    }
    case 'copy': copyInvite(); break;
    case 'leave': show('離開房間',`<p>確定離開這場派對？</p><div class="inline-actions">${btn('離開','confirm-leave','primary')}${btn('繼續遊玩','close')}</div>`); break;
    case 'confirm-leave':
      if (!send('leave')) exitSession();
      else dialog.close();
      break;
    case 'ready': case 'mode': case 'start': case 'lock': case 'bot': case 'lobby': case 'replay': send(action);break;
    case 'manage': {
      const p=room.people.find(p=>p.id===id);
      if (!p) return;
      show('管理 '+p.name,`<div class="inline-actions">${p.online&&!p.bot&&!p.spectator?btn('轉移房主','transfer','primary',`data-id="${id}"`):''}${btn('移出房間','kick','danger',`data-id="${id}"`)}</div>`);
      break;
    }
    case 'transfer': case 'kick': send(action,{target:id},true,()=>dialog.close()); break;
    case 'pick': send('pick',{game:id}); break;
    case 'reaction': send('chat',{text,reaction:true}); break;
    case 'sticker': send('chat',{text,reaction:'sticker'}); break;
    case 'answer': input(JSON.parse(value)); break;
    case 'floor-direction': floorDirection=JSON.parse(value);paintFloor();break;
    case 'floor-cell':
      if (!floorDirection) notice('請先選擇你的移動方向。');
      else input({direction:floorDirection,target:Number(value)});
      break;
    case 'item-info': {
      const targets=room.ranking.filter(p=>p.id!==session.id&&p.score&&room.people.find(x=>x.id===p.id)?.online);
      const active=!unavailable&&(id!=='steal'||targets.length);
      show(items[id][0],`<p>${items[id][1]}</p>${id==='steal'&&targets.length?`<label class="field-label">指定對手<select name="target">${targets.map(p=>`<option value="${p.id}">${esc(p.name)} · ${p.score} 分</option>`).join('')}</select></label>`:''}${active?btn('使用道具','use-item','primary',`data-id="${id}"`):'<p class="muted">此道具目前無法使用。</p>'}`);
      break;
    }
    case 'use-item': send('item',{item:id,target:dialog.querySelector('[name="target"]')?.value},true,()=>{dialog.close();notice('道具已使用。');});break;
    case 'history-detail':
      matchForDownload=history[Number(index)];
      show('遊戲紀錄',finalView(matchForDownload));
      break;
    case 'download': download(dialog.open?matchForDownload:room?.final??matchForDownload); break;
  }
});

document.addEventListener('submit',event=>{
  const form=event.target;
  const kind=form.dataset.form;
  if (!kind) return;
  event.preventDefault();
  unlockAudio();
  const data=new FormData(form);
  if (kind==='join') { code=String(data.get('code')).trim();starting('join',{code}); }
  if (kind==='chat') {
    const field=form.elements.message;
    const text=field.value.trim();
    send('chat',{text},true,()=>{
      const current=document.querySelector('.chat-form [name="message"]');
      if (current?.value.trim()===text) current.value='';
    });
  }
  if (kind==='answer') input(room.screen.control.type==='number'?Number(data.get('answer')):String(data.get('answer')).trim());
  if (kind==='rules') {
    const values=Object.fromEntries(data);
    values.max=Number(values.max);
    values.rounds=Number(values.rounds==='custom'?values.customRounds:values.rounds);
    delete values.customRounds;
    for (const key of ['ai','items','chaos']) values[key]=data.has(key);
    send('settings',{values},true,()=>dialog.close());
  }
});
document.addEventListener('change',event=>{
  const field=event.target;
  if (field.name==='nickname'&&view==='home'&&!dialog.open) formProfile();
  if (field.name==='rounds') field.form.querySelector('.custom-rounds').hidden=field.value!=='custom';
  if (field.closest('.personal-settings')&&field.type==='checkbox') { prefs[field.name]=field.checked; applyPrefs(); }
});
document.addEventListener('input',event=>{
  const field=event.target;
  if (field.name==='code') field.value=field.value.replace(/\D/g,'').slice(0,6);
  if (field.name==='volume') { prefs.volume=Number(field.value);dialog.querySelector('#volume-value').textContent=prefs.volume+'%';applyPrefs(); }
});
document.addEventListener('keydown',event=>{
  if (dialog.open||view!=='room'||room?.phase!=='play'||room.screen.locked||room.screen.spectator||event.target.closest?.('input,select,textarea,[contenteditable]')) return;
  const control=room.screen.control;
  const direction={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'}[event.key];
  if (direction && control?.type==='move') { event.preventDefault();input(direction); }
  else if (direction && control?.type==='floor') { event.preventDefault();floorDirection=direction;paintFloor(); }
  else if (/^[1-9]$/.test(event.key)&&control?.type==='choice'&&!event.repeat) {
    const option=control.options[Number(event.key)-1];
    if (option) { event.preventDefault();input(option[0]); }
  }
});

applyPrefs();
render();
connect();
setInterval(updateClocks,125);
