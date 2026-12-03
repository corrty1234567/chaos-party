import { arenaModes,arenaLayouts } from './arena-rules.js';
import { btn,esc } from './layout.js';
import { clock,phaseGate,itemsPanel,roundView,lobby,roster,chat } from './game-view.js';

export function arenaGuide(mode) {
  return `<p class="arena-rule">${esc(mode.goal)}</p><p>${esc(mode.sub)}</p>
    <div class="arena-how">
      <div><strong>移動</strong><span><kbd>WASD</kbd>、方向鍵或按住地圖 · 手機用左下搖桿</span></div>
      <div><strong>衝刺</strong><span><kbd>空白鍵</kbd> · 手機按右下衝刺</span></div>
      <div><strong>躲紅圈</strong><span>紅圈是爆破預警，看到就先跑開</span></div>
    </div>`;
}

function toolbar(room,mode) {
  const playing=room.phase==='play';
  return `<div class="arena-toolbar">
    <div class="arena-ident"><span aria-hidden="true">${mode?.icon??'✦'}</span><div><strong>${mode?.name??'混亂競技場'}</strong>${room.round?`<small>第 ${room.round} / ${room.settings.rounds} 輪 · ${arenaLayouts[room.arenaLayout].name}</small>`:''}</div></div>
    <div class="arena-tools">
      ${playing?btn('玩法','live-guide','secondary',`data-id="${mode.id}"`)+btn('選單','arena-menu','secondary'):
        (room.practice?'':btn(`<span class="room-code">${room.code}</span><small>複製邀請</small>`,'copy','secondary code-button'))+btn('全螢幕','fullscreen','secondary')+btn('離開房間','leave','secondary')}
    </div>
  </div>`;
}

function hud(room,self) {
  const mode=arenaModes[room.game];
  const playing=Boolean(room.screen?.arena&&room.screen.arena.self>=0&&!self.spectator);
  return `<section class="arena-live" data-arena-hud aria-label="共享競技場">
    ${toolbar(room,mode)}
    <div class="arena-meters"><div><small>${playing?'本輪分數':'觀戰中'}</small><strong data-arena-points>—</strong></div><div class="arena-time"><small>剩餘時間</small>${clock(room.deadline,'arena-play')}</div><div><small>目前領先</small><strong data-arena-lead>等你先得分</strong></div></div>
    <p class="arena-event" data-arena-event hidden></p>
    <div class="arena-bottom">
      <p class="arena-objective">${esc(mode.goal)}</p>
      ${playing?`<div class="arena-controls">
        <div class="arena-stick" aria-label="移動搖桿"><i></i></div>
        <span class="arena-keyboard"><kbd>WASD</kbd> 或方向鍵移動</span>
        <button class="arena-dash" type="button" data-arena-dash data-arena-charge data-action="arena-dash"><strong>衝刺</strong><small>可用</small></button>
      </div>`:''}
    </div>
  </section>`;
}

export function arenaRoom(room,self) {
  const mode=arenaModes[room.game];
  if (room.phase==='play'&&mode) return hud(room,self);
  let center;
  if (room.phase==='lobby') center=lobby(room,self);
  else if (room.phase==='roll') center=`<section class="arena-panel arena-quick"><span class="arena-large-icon" aria-hidden="true">${mode.icon}</span><h2>${mode.name}</h2><p>${mode.sub}</p></section>`;
  else if (room.phase==='tutorial') center=`<section class="arena-panel arena-intro">
    <div class="arena-intro-title"><span class="arena-large-icon" aria-hidden="true">${mode.icon}</span><div><p class="arena-eyebrow">${arenaLayouts[room.arenaLayout].name}</p><h2>${mode.name}</h2></div>${clock(room.deadline,'tutorial')}</div>
    ${arenaGuide(mode)}
    ${phaseGate(room,'進入競技場','✓ 等其他玩家')}
  </section>`;
  else if (room.phase==='countdown') center=`<section class="arena-panel arena-quick"><h2>${mode.name}</h2>${clock(room.deadline,'countdown')}<p>${mode.sub}</p></section>`;
  else if (room.phase==='selection') {
    const chooser=room.people.find(p=>p.id===room.chooser);
    const allowed=!self.spectator&&(!chooser||chooser.id===self.id);
    center=`<section class="arena-panel"><div class="round-top"><h2>${chooser?'選下一個模式':'投票選下一個模式'}</h2>${clock(room.deadline,'selection')}</div>
      ${chooser?`<p>由 ${esc(chooser.name)} 選擇。</p>`:''}<div class="arena-pick">${room.options.map(id=>btn(`<span aria-hidden="true">${arenaModes[id].icon}</span><span><strong>${arenaModes[id].name}</strong><small>${arenaModes[id].sub}</small></span>`,'pick',room.vote===id?'primary':'secondary',`data-id="${id}" ${allowed?'':'disabled'}`)).join('')}</div>
    </section>`;
  } else center=roundView(room,self);
  return `<section class="arena-overlay-room">
    ${toolbar(room,mode)}
    ${room.phase==='lobby'?'<h1 class="arena-room-title">派對房間</h1>':''}
    <div class="arena-stage-panels">
      <div>${center}${itemsPanel(room,self)}</div>
      ${room.phase==='lobby'?`<aside>${roster(room,self)}${chat(room)}</aside>`:''}
    </div>
  </section>`;
}
