import { arenaModes,arenaLayouts } from './arena-rules.js';
import { btn,esc } from './layout.js';
import { clock,phaseGate,itemsPanel,roundView,roster,chat } from './game-view.js';

export function arenaGuide(mode,withItems=true,autoItem=true,starSeries=false) {
  if (starSeries) return `<p class="arena-rule">跑過星星就得分。比賽結束時，累計分數最高的人獲勝。</p>
    <div class="arena-how">
      <div><strong>✦ 藍星 +1 · 金星 +3</strong><span>金圈倒數結束會掉下金星，先跑過去搶。</span></div>
      <div><strong>✦ 星核 +10</strong><span>快結束時留意場上的星核倒數，只有一個人能拿到。</span></div>
      <div><strong>點星星就跑</strong><span>手機也可以拖曳，電腦也能用方向鍵或 WASD。</span></div>
      <div><strong>想搶就衝</strong><span>點衝刺或按空白鍵，撞到人會掉一顆星。</span></div>
      ${withItems?`<div><strong>彩色菱形是道具</strong><span>${autoItem?'跑過就撿，時機到了會自動使用。':'跑過就撿，按 E 或點道具使用。'}</span></div>`:''}
    </div>`;
  return `<p class="arena-rule">${esc(mode.goal)}</p><p>${esc(mode.sub)}</p>
    <div class="arena-how">
      <div><strong>移動</strong><span>手機在地圖上拖曳 · 電腦按 <kbd>WASD</kbd>、方向鍵或用滑鼠按住地圖</span></div>
      <div><strong>衝刺</strong><span>點右下「衝刺」或按 <kbd>空白鍵</kbd></span></div>
      ${withItems?`<div><strong>道具</strong><span>${autoItem?'跑過彩色道具就會撿起，時機到了會自動使用':'跑過彩色道具就會撿起，點道具或按 <kbd>E</kbd> 使用'}</span></div>`:''}
    </div>`;
}

function toolbar(room,mode) {
  const playing=room.phase==='play';
  return `<div class="arena-toolbar">
    <div class="arena-ident"><span aria-hidden="true">${mode?.icon??'✦'}</span><div><strong>${room.starRound??mode?.name??'混亂競技場'}${room.round===room.settings.rounds&&!room.starRound?' <b class="arena-finals-label">決勝輪</b>':''}</strong>${room.round?`<small>第 ${room.round} / ${room.settings.rounds} 輪 · ${arenaLayouts[room.arenaLayout].name}</small>`:''}</div></div>
    <div class="arena-tools">
      ${playing?btn('玩法','live-guide','secondary',`data-id="${mode.id}"`)+btn('選單','arena-menu','secondary'):
        btn('全螢幕','fullscreen','secondary')+btn('離開房間','leave','secondary')}
    </div>
  </div>`;
}

function arenaLobby(room,self,showChat) {
  const host=self.id===room.host;
  const players=room.people.filter(p=>!p.spectator);
  const ready=players.filter(p=>p.online&&p.ready).length;
  let waiting='所有玩家都準備好了';
  if (players.length<2) waiting=host&&room.settings.ai?'至少需要兩位玩家。邀請朋友或加入 AI。':'至少需要兩位玩家才能開始';
  else if (ready<players.length) waiting=`等候 ${players.length-ready} 位玩家準備`;
  return `<section class="arena-lobby-shell">
    ${toolbar(room)}
    <div class="arena-lobby-grid">
      <div class="arena-panel lobby-rail">
        <div class="lobby-rail-title"><h1>派對房間</h1><span>${room.settings.arenaSet==='stars'?'搶星大賽 · ':''}${room.settings.rounds} 輪${room.locked?' · 已上鎖':''}</span></div>
        ${room.practice?'':btn(`<span><small>房間代碼</small><strong class="room-code">${room.code}</strong></span><span class="lobby-copy">複製邀請連結</span>`,'copy','invite-link-button wide')}
        <div class="lobby-ready">
          <div><strong>${ready} / ${players.length} 已準備</strong><span>${waiting}</span></div>
          <progress max="${players.length||1}" value="${ready}" aria-label="玩家準備進度"></progress>
        </div>
        <div class="lobby-play-actions">
          ${self.spectator?'':btn(self.ready?'取消準備':'我準備好了','ready',self.ready?'secondary':'primary')}
          ${host?btn('開始比賽','start',self.ready?'primary':'secondary',players.length<2||ready!==players.length?'disabled':''):
            btn(self.spectator?'加入遊玩':'切換觀戰','mode','secondary')}
        </div>
        ${roster(room,self.id,true)}
        <div class="lobby-management">
          ${host?btn('房間規則','rules','secondary'):''}
          ${host&&room.settings.ai&&players.length<room.settings.max?btn('新增 AI 玩家','bot','secondary'):''}
          ${btn('編輯角色','edit-profile','secondary')}
          ${host?btn(room.locked?'解鎖房間':'鎖定房間','lock','secondary'):''}
        </div>
      </div>
      <aside class="arena-panel lobby-social">
        <button class="lobby-chat-toggle" type="button" data-action="lobby-chat-toggle" aria-expanded="${showChat}" aria-controls="lobby-chat"><strong>房間聊天室</strong><span>${showChat?'收合':'展開'}</span></button>
        <div id="lobby-chat" ${showChat?'':'hidden'}>${chat(room,true)}</div>
      </aside>
    </div>
  </section>`;
}

function hud(room,self,autoItem) {
  const mode=arenaModes[room.game];
  const playing=Boolean(room.screen?.arena&&room.screen.arena.self>=0&&!self.spectator);
  return `<section class="arena-live" data-arena-hud ${playing?'data-arena-playable':''} aria-label="共享競技場">
    ${toolbar(room,mode)}
    <div class="arena-meters"><div><small>${playing?'本輪分數':'觀戰中'}</small><strong data-arena-points>—</strong></div><div class="arena-time"><small>剩餘時間</small>${clock(room.deadline,'arena-play')}</div><div><small>目前領先</small><strong data-arena-lead>等你先得分</strong></div></div>
    <p class="arena-event" data-arena-event hidden></p>
    <div class="arena-bottom">
      ${room.starRound?`<div class="arena-objective star-rule"><strong>撿星星得分</strong><span>藍星 <b data-blue-star>+1</b></span><span>金星 <b data-gold-star>+3</b></span></div>
        ${playing?'<p class="star-first" data-star-first>點星星就跑，也可以拖曳或按方向鍵</p>':''}`:`<p class="arena-objective">${esc(mode.goal)}</p>`}
      ${playing?`<div class="arena-controls">
        <div class="arena-stick" aria-hidden="true"><i></i><span>拖曳移動</span></div>
        <span class="arena-keyboard"><kbd>WASD</kbd> 或方向鍵移動</span>
        <div class="arena-action-buttons">
          ${room.settings.items?itemSlot(autoItem):''}
          <button class="arena-dash" type="button" data-arena-dash data-arena-charge data-action="arena-dash"><strong>衝刺</strong><small>可用</small></button>
        </div>
      </div>`:''}
    </div>
  </section>`;
}

function itemSlot(autoItem) {
  const icon='<span data-item-icon aria-hidden="true">◇</span>';
  return autoItem
    ? `<div class="arena-item-status" data-arena-item-slot data-arena-item-auto>${icon}<strong data-item-name>道具自動</strong><small data-item-hint>踩過就撿</small></div>`
    : `<button class="arena-dash arena-item" type="button" data-arena-item-slot data-arena-item data-action="arena-item" aria-label="道具槽目前是空的" disabled>${icon}<strong data-item-name>撿道具</strong><small data-item-hint>空</small></button>`;
}

export function arenaRoom(room,self,showChat,autoItem) {
  const mode=arenaModes[room.game];
  if (room.phase==='play'&&mode) return hud(room,self,autoItem);
  if (room.phase==='lobby') return arenaLobby(room,self,showChat);
  let center;
  if (room.phase==='roll') center=`<section class="arena-panel arena-quick"><span class="arena-large-icon" aria-hidden="true">${mode.icon}</span><h2>${mode.name}</h2><p>${mode.sub}</p></section>`;
  else if (room.phase==='tutorial') center=`<section class="arena-panel arena-intro">
    <div class="arena-intro-title"><span class="arena-large-icon" aria-hidden="true">${mode.icon}</span><div><p class="arena-eyebrow">${arenaLayouts[room.arenaLayout].name} · ${room.round===room.settings.rounds?'決勝輪 · ':''}${room.multiplier}× 積分</p><h2>${mode.name}</h2></div>${clock(room.deadline,'tutorial')}</div>
    ${arenaGuide(mode,room.settings.items,autoItem,Boolean(room.starRound))}
    ${phaseGate(room,'進入競技場','✓ 等其他玩家')}
  </section>`;
  else if (room.phase==='countdown') center=`<section class="arena-panel arena-quick"><h2>${room.starRound??mode.name}</h2>${clock(room.deadline,'countdown')}<p>${room.starRound?'撿星星得分 · 藍星 +1 · 金星 +3':mode.sub}</p></section>`;
  else if (room.phase==='selection') {
    const chooser=room.people.find(p=>p.id===room.chooser);
    const allowed=!self.spectator&&(!chooser||chooser.id===self.id);
    center=`<section class="arena-panel"><div class="round-top"><h2>${chooser?'選下一個模式':'投票選下一個模式'}</h2>${clock(room.deadline,'selection')}</div>
      ${chooser?`<p>由 ${esc(chooser.name)} 選擇。</p>`:''}<div class="arena-pick">${room.options.map(id=>btn(`<span aria-hidden="true">${arenaModes[id].icon}</span><span><strong>${arenaModes[id].name}</strong><small>${arenaModes[id].sub}</small></span>`,'pick',room.vote===id?'primary':'secondary',`data-id="${id}" ${allowed?'':'disabled'}`)).join('')}</div>
    </section>`;
  } else center=roundView(room,self);
  return `<section class="arena-overlay-room">
    ${toolbar(room,mode)}
    <div class="arena-stage-panels">
      <div>${center}${itemsPanel(room,self)}</div>
    </div>
  </section>`;
}
