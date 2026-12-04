import { websocket } from './config.js';
import { catalog,avatars,colors,items } from './catalog.js';
import { esc,btn,home,invitePage,catalogMarkup,profileForm,settingsForm,personalSettings,statusText,gameGuide } from './layout.js';
import { roomHeader,roster,chat,renderBoardRanking,itemsPanel,roundView,finalView } from './game-view.js';
import { guideFor } from './guides.js';
import { audioPrefs,unlockAudio,setSoundScene,sound } from './audio.js';
import { arenaModes } from './arena-rules.js';
import { ArenaStage } from './arena-stage.js';
import { arenaRoom,arenaGuide } from './arena-view.js';

const main=document.querySelector('#main');
const dialog=document.querySelector('#dialog');
const toast=document.querySelector('#toast');
const memory=new WeakMap();
const notes=new Map();
let profile=read(localStorage,'chaos-profile',{name:'',avatar:avatars[0],color:colors[0]});
let prefs={volume:55,mute:false,music:true,sfx:true,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,colorblind:false,autoArenaItem:true,...read(localStorage,'chaos-prefs',{})};
let history=read(localStorage,'chaos-history',[]);
const inviteParam=new URL(location.href).searchParams.get('room');
const inviteCode=/^\d{6}$/.test(inviteParam??'')?inviteParam:'';
let session=read(sessionStorage,'chaos-session',null);
let previousSession=null;
if (inviteParam!==null&&session&&session.code!==inviteCode) {
  previousSession=session;
  session=null;
}
let room;
let view=inviteParam===null?'home':'invite';
let filter='all';
let code='';
let inviteError='';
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
let urgencyKey='';
let floorDirection;
let toastTimer;
let matchForDownload;
let modalProfile;
let profileScope='room';
let modalGuide;
let guideAnswer;
let pickFilter='all';
let lobbyChatOpen=matchMedia('(min-width: 900px)').matches;
let deferredEntry;
let pingMarker=0;
let joinPending=false;
const arenaStage=new ArenaStage(document.querySelector('#arena-world'),{
  canPlay:()=>view==='room'&&connection==='open'&&!dialog.open,
  autoItem:()=>prefs.autoArenaItem,
  serverNow:()=>Date.now()+offset,
  send:value=>{
    if (socket?.readyState===WebSocket.OPEN && room?.phase==='play' && room.screen.arena) {
      socket.send(JSON.stringify({type:'input',round:room.round,stage:0,value}));
    }
  }
});

function read(storage,key,fallback) {
  try { return JSON.parse(storage.getItem(key))??fallback; } catch { return fallback; }
}
function write(storage,key,value) { try { storage.setItem(key,JSON.stringify(value)); } catch { /* settings may be unavailable */ } }
function clearInviteLink() {
  const invite=new URL(location.href);
  if (invite.searchParams.has('room')) {
    invite.searchParams.delete('room');
    window.history.replaceState(null,'',invite);
  }
}
function cancelInvite() {
  clearInviteLink();
  inviteError='';
  if (previousSession) {
    session=previousSession;
    previousSession=null;
  }
  if (session) {
    setView('room');
    send('resume',{code:session.code,token:session.token},false);
  } else setView('home');
}
function exitSession(keepInvite=false) {
  session=null;
  room=null;
  phaseKey='';
  try { sessionStorage.removeItem('chaos-session'); } catch { /* storage may be unavailable */ }
  if (!keepInvite) clearInviteLink();
  code='';
  if (dialog.open) dialog.close();
  setView(keepInvite?'invite':'home');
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
      previousSession=null;
      inviteError='';
      session={code:m.code,token:m.token,id:m.id};
      write(sessionStorage,'chaos-session',session);
      if (dialog.open) dialog.close();
      setView('room');
      return;
    }
    if (m.type==='arena') {
      if (room?.code===m.code && room.round===m.round && room.phase==='play' && room.screen?.arena) {
        room.arenaFrame=m.frame;
        if (view==='room') arenaStage.incoming(m.frame);
      }
      return;
    }
    if (m.type==='state') {
      if (!session) return;
      const next=m.room;
      const key=`${next.code}:${next.round}:${next.phase}:${next.game??''}:${next.screen?.stage??''}`;
      const changedPhase=next.phase!==room?.phase;
      if (view==='room') {
        if (changedPhase) {
          const cue={lobby:'join',selection:'switch',roll:'roll',tutorial:'reveal',play:'go',result:'result',final:'final'}[next.phase];
          if (cue) sound(cue);
          if (next.result?.event) setTimeout(()=>sound('event'),380);
          if (modalGuide?.live && dialog.open) dialog.close();
          if (['tutorial','countdown','play','result','final'].includes(next.phase)&&document.activeElement?.name!=='message') window.scrollTo({top:0,behavior:'instant'});
        }
        if (!changedPhase && next.screen?.feedback && (next.screen.feedback.id!==room.screen?.feedback?.id || next.screen.feedback.tone!==room.screen?.feedback?.tone)) sound(next.screen.feedback.tone);
        if (next.screen?.signal && next.screen.signal!==room?.screen?.signal) sound(next.screen.signal==='go'?'reveal':'tap');
        const latest=next.chat.at(-1);
        if (room&&latest&&latest.key!==room.chat.at(-1)?.key) sound(latest.reaction?'reaction':'chat');
      }
      if (phaseKey!==key) {
        if (changedPhase) { guideAnswer=undefined; pickFilter='all'; }
        else if (next.phase==='play' && !['stars','clicks','reaction','territory','maze'].includes(next.game)) sound('switch');
        phaseKey=key;
        floorDirection=undefined;
        const answer=main.querySelector('[name="answer"]');
        if (answer) answer.value='';
      }
      const enteringFinal=next.phase==='final'&&room?.final?.id!==next.final.id;
      room=next;
      updateSoundScene();
      if (enteringFinal) {
        matchForDownload=room.final;
        if (room.final.ranking.some(p=>p.id===session.id) && !history.some(x=>x.id===room.final.id)) {
          history=[{...room.final,self:session.id},...history].slice(0,30);
          write(localStorage,'chaos-history',history);
        }
      }
      if (view==='room') render();
      if (dialog.open) {
        const overlay=dialog.querySelector('[data-room-chat]');
        if (overlay) patch(overlay,chat(room));
      }
      return;
    }
    if (m.type==='exit') { joinPending=false; exitSession(); notice(m.message); return; }
    if (m.type==='error') {
      joinPending=false;
      sound('error');
      if (m.code==='SESSION_EXPIRED') exitSession(view==='invite');
      if (view==='invite') {
        inviteError=m.message;
        render();
      } else notice(m.message);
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
  arenaStage.controls.reset();
  arenaStage.resetConnection();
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
  if (view==='invite') {render();return;}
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
  const hasOpenGroup=Boolean(element.querySelector('details[data-preserve-open][open]'));
  const scroll=log ? [log.scrollTop,log.scrollHeight-log.scrollTop-log.clientHeight<35] : null;
  const positions=new Map(prefs.reduced?[]:[...element.querySelectorAll('[data-rank-id]')].map(row=>[row.dataset.rankId,row.getBoundingClientRect().y]));
  element.innerHTML=markup;
  if (hasOpenGroup) {
    const group=element.querySelector('details[data-preserve-open]');
    if (group) group.open=true;
  }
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
    arenaStage.controls.reset();
    if (view==='home'||view==='invite') formProfile();
    if (view==='home') code=main.querySelector('[name="code"]')?.value??code;
    view=next;
    if (scroll) window.scrollTo({top:0,behavior:'instant'});
  }
  updateSoundScene();
  render();
}
function updateSoundScene() {
  if (view!=='room'||!room) return setSoundScene('home');
  if (room.phase==='play'&&room.starRound) {
    const tracks=['arena-stars','arena-ball','arena-zone'];
    const finale=room.round===room.settings.rounds&&room.settings.rounds>1;
    return setSoundScene(finale?'arena-bomb':tracks[(room.round-1)%tracks.length]);
  }
  if (room.phase==='play') return setSoundScene(room.game==='timer'?'silent':arenaModes[room.game]?room.game:catalog[room.game].category);
  const scene={lobby:'lobby',selection:'pick',roll:'silent',tutorial:'tutorial',countdown:'silent',result:'result',final:'final'}[room.phase];
  setSoundScene(scene??'home');
}
function render() {
  const arenaRoomActive=view==='room'&&room?.settings.mode==='arena';
  document.body.classList.toggle('arcade-home',view==='home');
  document.body.classList.toggle('arcade-invite',view==='invite');
  document.body.classList.toggle('arena-room-active',arenaRoomActive);
  document.body.classList.toggle('arena-lobby-active',arenaRoomActive&&room.phase==='lobby');
  document.body.classList.toggle('arena-playing',arenaRoomActive&&room.phase==='play');
  document.body.classList.toggle('classic-playing',view==='room'&&!arenaRoomActive&&room?.phase==='play');
  arenaStage.sync(arenaRoomActive?room:null,session?.id);
  document.querySelectorAll('.nav-link').forEach(b=>{
    const selected=b.dataset.action===(view==='room'?'home':view);
    b.classList.toggle('selected',selected);
    if (selected) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  if (view==='home') return patch(main,home(profile,code,connection,Boolean(session)));
  if (view==='invite') return patch(main,invitePage(profile,inviteCode,{status:connection,pending:joinPending,error:inviteError,resuming:Boolean(session),canReturn:Boolean(previousSession||session)}));
  if (view==='catalog') return patch(main,catalogMarkup(filter));
  if (view==='history') return patch(main,historyMarkup());
  if (!room||!session) return patch(main,'<section class="panel empty-state"><h1>正在進入房間…</h1><p>請稍候。</p></section>');
  const me=room.people.find(p=>p.id===session.id);
  if (!me) return;
  if (arenaRoomActive) {
    const status=connection==='open'?'':'<p class="reconnect-banner arena-reconnect">連線中斷，正在重新加入競技場…</p>';
    patch(main,status+arenaRoom(room,me,lobbyChatOpen,prefs.autoArenaItem));
    arenaStage.updateHud();
    updateClocks();
    return;
  }
  if (!main.querySelector('#room-layout')) {
    patch(main,'<div id="room-layout"><div id="room-header"></div><p id="room-status" class="reconnect-banner" hidden>連線中斷，正在重新加入房間…</p><div class="room-columns"><div class="room-primary"><div id="match-area"></div><div id="item-area"></div></div><aside><div id="roster-area"></div><div id="score-area"></div><div id="chat-area"></div></aside></div></div>');
  }
  document.querySelector('#room-status').hidden=connection==='open';
  patch(document.querySelector('#room-header'),roomHeader(room,me));
  patch(document.querySelector('#match-area'),roundView(room,me,{guideAnswer,pickFilter}));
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
  if (['home','invite'].includes(view)&&nickname) {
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
    if (view==='invite') {
      inviteError='請輸入 1～18 字的暱稱。';
      render();
      main.querySelector('[name="nickname"]')?.focus();
      return;
    }
    if (view!=='home'||dialog.open) {
      deferredEntry={type,details};
      show('先取個暱稱',`<form data-form="entry-name"><label class="field-label" for="entry-name">玩家暱稱</label><input id="entry-name" name="nickname" maxlength="36" required value="${esc(local.name)}"><button class="button primary wide dialog-action">繼續練習</button></form>`);
      dialog.querySelector('input').focus();
      return;
    }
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
  if (view==='invite'&&joinPending) {
    inviteError='';
    render();
  }
}
function show(title,markup,wide=false) {
  arenaStage.controls.reset();
  modalGuide=undefined;
  dialog.classList.toggle('wide-dialog',wide);
  dialog.innerHTML=`<div class="dialog-inner"><header><h2>${esc(title)}</h2><button class="icon-button" data-action="close" aria-label="關閉">×</button></header>${markup}</div>`;
  if (!dialog.open) dialog.showModal();
}
function showGameGuide(id,live=false,answer) {
  const arena=arenaModes[id];
  if (arena) {
    show(arena.name,`${arenaGuide(arena,room?.settings.items??true,prefs.autoArenaItem,Boolean(room?.starRound)||(!live&&id==='arena-stars'))}${live?'':btn('和 AI 試玩','practice','primary dialog-action',`data-id="${id}"`)}`,true);
    modalGuide={id,live};
    return;
  }
  const game=catalog[id];
  show(`${game.icon} ${game.name}`,`${live?'<p class="guide-live-note">本輪仍在計時。</p>':''}${gameGuide(id,answer)}${live?'':btn('和 AI 練習','practice','primary dialog-action',`data-id="${id}"`)}`,true);
  modalGuide={id,live};
  if (answer!==undefined) dialog.querySelector(`[data-key="guide-${answer}"]`)?.focus({preventScroll:true});
}
function gameplayHelp() {
  show('搶星大賽玩法',`${arenaGuide(arenaModes['arena-stars'],true,prefs.autoArenaItem,true)}${btn('試玩搶星亂鬥','practice','primary dialog-action','data-id="arena-stars"')}`,true);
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
    } else if ((node.dataset.clockKey?.startsWith('play-')||node.dataset.clockKey==='arena-play') && seconds>0 && seconds<=3) {
      const key=phaseKey+':'+seconds;
      if (urgencyKey!==key) sound('urgent');
      urgencyKey=key;
    }
  }
}
function input(value) {
  if (room?.phase!=='play') return;
  if (['maze','territory','clicks','stars'].includes(room.game)) sound('tap');
  else if (!room.screen.feedback) sound('received');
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
  bg.addColorStop(0,'#eae1ff'); bg.addColorStop(1,'#d1f8e7');
  c.fillStyle=bg; c.fillRect(0,0,canvas.width,canvas.height);
  c.fillStyle='#5633d3'; c.font='900 60px system-ui'; c.fillText('CHAOS PARTY',54,95);
  c.fillStyle='#201745'; c.font='700 28px "Microsoft JhengHei", sans-serif'; c.fillText(`混亂派對 · 最終結算 · ${final.rounds} 輪`,56,148);
  final.ranking.forEach((p,i)=>{
    const y=203+67*i;
    c.fillStyle=i%2?'#f3efff':'#fff'; c.fillRect(54,y-27,892,58);
    c.fillStyle=p.color; c.fillRect(54,y-27,6,58);
    c.fillStyle='#201745'; c.font='bold 25px "Microsoft JhengHei", sans-serif';
    c.fillText(`${p.rank}     ${p.avatar}  ${p.name}`,76,y+10,670);
    c.textAlign='right'; c.fillText(`${p.score} 分`,918,y+10); c.textAlign='left';
  });
  const top=242+67*final.ranking.length;
  c.fillStyle='#5633d3'; c.font='bold 23px "Microsoft JhengHei", sans-serif';
  if (final.awards.length) c.fillText('派對稱號',55,top-20);
  final.awards.forEach((award,i)=>{
    const p=final.ranking.find(row=>row.id===award.id);
    c.fillStyle='#473967'; c.font='21px "Microsoft JhengHei", sans-serif';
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
  if (!['answer','floor-cell','floor-direction','guide-try','advance','ready','sound'].includes(action)) sound('press');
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
    case 'sound': prefs.mute=!prefs.mute; applyPrefs(); if (!prefs.mute) sound('press'); break;
    case 'create': starting('create'); break;
    case 'practice': starting('practice',{game:id}); break;
    case 'cancel-invite': cancelInvite(); break;
    case 'spectate-invite': starting('join',{code:inviteCode,spectator:true}); break;
    case 'arena-dash': if (event.detail===0) arenaStage.controls.emit({dash:true}); break;
    case 'arena-item': if (event.detail===0) arenaStage.controls.emit({item:true}); break;
    case 'arena-menu':
      show('競技場選單',`<div class="inline-actions">${btn('房間聊天室','arena-chat')}${btn('玩家名單','arena-roster')}${room.practice?'':btn('複製邀請連結','copy')}${btn('遊戲設定','settings')}${btn('全螢幕','fullscreen')}${btn('離開房間','leave','danger')}</div>`);
      break;
    case 'arena-chat': show('房間聊天室',`<div data-room-chat>${chat(room)}</div>`); break;
    case 'arena-roster': show('玩家名單',roster(room,session.id)); break;
    case 'lobby-chat-toggle': lobbyChatOpen=!lobbyChatOpen; render(); break;
    case 'spectate': starting('join',{code:main.querySelector('[name="code"]')?.value.trim(),spectator:true}); break;
    case 'home-profile':
      profileScope='home';
      modalProfile={...formProfile()};
      show('你的角色',profileForm(modalProfile,profileScope));
      break;
    case 'avatar': case 'color': {
      const choice=(action==='avatar'?avatars:colors)[Number(index)];
      if (!button.closest('dialog')) {
        const local=formProfile();
        local[action]=choice;
        write(localStorage,'chaos-profile',local);
        render();
        break;
      }
      modalProfile[action]=choice;
      modalProfile.name=dialog.querySelector('[name="nickname"]').value;
      dialog.querySelector('.identity').outerHTML=profileForm(modalProfile,profileScope);
      dialog.querySelector(`[data-action="${action}"][data-index="${index}"]`).focus({preventScroll:true});
      break;
    }
    case 'rules': show('房間規則',settingsForm(room.settings)); break;
    case 'edit-profile': {
      const me=room.people.find(p=>p.id===session.id);
      profileScope='room';
      modalProfile={name:me.name,avatar:me.avatar,color:me.color};
      show('編輯角色',profileForm(modalProfile,profileScope));
      break;
    }
    case 'save-profile': {
      const current={...modalProfile,name:dialog.querySelector('[name="nickname"]').value.trim()};
      function save() {
        profile=current;
        const field=main.querySelector('#nickname');
        if (field) field.value=current.name;
        write(localStorage,'chaos-profile',profile);
        dialog.close();
        render();
      }
      if (id==='home') save();
      else send('profile',current,true,save);
      break;
    }
    case 'game-guide': case 'live-guide': showGameGuide(id,action==='live-guide'); break;
    case 'guide-try': {
      const chosen=Number(index);
      sound(chosen===guideFor(id).example[3]?'correct':'wrong');
      if (dialog.open&&modalGuide) showGameGuide(id,modalGuide.live,chosen);
      else { guideAnswer=chosen; render(); }
      break;
    }
    case 'copy': copyInvite(); break;
    case 'leave': show('離開房間',`<p>確定離開這場派對？</p><div class="inline-actions">${btn('離開','confirm-leave','primary')}${btn('繼續遊玩','close')}</div>`); break;
    case 'confirm-leave':
      if (!send('leave')) exitSession();
      else dialog.close();
      break;
    case 'ready': send(action,{},true,()=>sound('ready')); break;
    case 'advance': send(action,{round:room.round,phase:room.phase},true,()=>sound('ready')); break;
    case 'mode': case 'start': case 'lock': case 'bot': case 'lobby': case 'replay': send(action);break;
    case 'manage': {
      const p=room.people.find(p=>p.id===id);
      if (!p) return;
      show('管理 '+p.name,`<div class="inline-actions">${p.online&&!p.bot&&!p.spectator?btn('轉移房主','transfer','primary',`data-id="${id}"`):''}${btn('移出房間','kick','danger',`data-id="${id}"`)}</div>`);
      break;
    }
    case 'transfer': case 'kick': send(action,{target:id},true,()=>dialog.close()); break;
    case 'pick': send('pick',{game:id}); break;
    case 'pick-filter': pickFilter=id; render(); break;
    case 'reaction': send('chat',{text,reaction:true}); break;
    case 'sticker': send('chat',{text,reaction:'sticker'}); break;
    case 'answer': input(JSON.parse(value)); break;
    case 'floor-direction': sound('tap');floorDirection=JSON.parse(value);paintFloor();break;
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
    case 'use-item': send('item',{item:id,target:dialog.querySelector('[name="target"]')?.value},true,()=>{sound('item');dialog.close();notice('道具已使用。');});break;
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
  if (kind==='entry-name') {
    const nickname=String(data.get('nickname')).trim();
    if (!nickname || [...nickname].length>18) { notice('請輸入 1～18 字的暱稱。'); return; }
    profile.name=nickname;
    write(localStorage,'chaos-profile',profile);
    dialog.close();
    const {type,details}=deferredEntry;
    deferredEntry=undefined;
    starting(type,details);
  }
  if (kind==='join') { code=String(data.get('code')).trim();starting('join',{code}); }
  if (kind==='invite') starting('join',{code:inviteCode});
  if (kind==='chat') {
    const field=form.elements.message;
    const text=field.value.trim();
    send('chat',{text},true,()=>{
      const current=(dialog.open?dialog:main).querySelector('.chat-form [name="message"]');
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
  if (field.name==='nickname'&&['home','invite'].includes(view)&&!dialog.open) formProfile();
  if (field.name==='rounds') field.form.querySelector('.custom-rounds').hidden=field.value!=='custom';
  if (['mode','arenaSet'].includes(field.name)&&field.form?.dataset.form==='rules') {
    const form=field.form;
    const arena=form.elements.mode.value==='arena';
    form.querySelector('[data-classic-field]').hidden=arena;
    form.querySelector('[data-arena-set]').hidden=!arena;
    form.querySelector('[data-mode-selection]').hidden=arena&&form.elements.arenaSet.value==='stars';
  }
  if (field.closest('.personal-settings')&&field.type==='checkbox') {
    prefs[field.name]=field.checked;
    applyPrefs();
    if (field.name==='autoArenaItem'&&view==='room') render();
  }
});
document.addEventListener('input',event=>{
  const field=event.target;
  if (field.name==='code') field.value=field.value.replace(/\D/g,'').slice(0,6);
  if (field.name==='volume') { prefs.volume=Number(field.value);dialog.querySelector('#volume-value').textContent=prefs.volume+'%';applyPrefs(); }
});
document.addEventListener('keydown',event=>{
  if (dialog.open||view!=='room'||room?.phase!=='play'||room.screen.arena||room.screen.locked||room.screen.spectator||event.target.closest?.('input,select,textarea,[contenteditable]')) return;
  const control=room.screen.control;
  const direction={ArrowUp:'up',w:'up',ArrowDown:'down',s:'down',ArrowLeft:'left',a:'left',ArrowRight:'right',d:'right'}[event.key];
  if (direction && control?.type==='move') { event.preventDefault();input(direction); }
  else if (direction && control?.type==='floor') { event.preventDefault();floorDirection=direction;paintFloor(); }
  else if (/^[1-9]$/.test(event.key)&&control?.type==='choice'&&!control.groups&&!event.repeat) {
    const option=control.options[Number(event.key)-1];
    if (option) { event.preventDefault();input(option[0]); }
  }
});

applyPrefs();
render();
connect();
setInterval(updateClocks,125);
