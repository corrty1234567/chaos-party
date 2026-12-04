import { catalog,categories,items,reactions,stickers } from './catalog.js';
import { esc,btn,initials,name,icon,gameGuide } from './layout.js';
import { arenaModes } from './arena-rules.js';

const levels={easy:'簡單',normal:'普通',hard:'困難'};
const stamps={lobby:'房間大廳',selection:'挑選遊戲',roll:'遊戲轉盤',tutorial:'回合教學',countdown:'同步倒數',play:'遊戲進行中',result:'回合結算',final:'最終結算'};
export const clock=(deadline,key='')=>deadline?`<span class="clock" data-deadline="${deadline}" data-clock-key="${key}">—</span>`:'';

export function roomHeader(room,me) {
  const online=room.people.filter(p=>p.online&&!p.bot&&!p.spectator).length;
  return `<header class="room-heading"><div><span class="eyebrow"><i></i> ${room.practice?'單人練習':stamps[room.phase]}</span><h1>${room.phase==='lobby'?'派對房間':room.phase==='final'?'派對結算':room.practice?'練習房':'混亂派對'}</h1><p>${room.round?`第 ${room.round} / ${room.settings.rounds} 輪 · `:''}${online} 位真人玩家在線</p></div>
  <div class="room-head-actions">${room.practice?'':btn(`<span class="room-code">${room.code}</span> <small>複製邀請</small>`,'copy','secondary code-button')}${btn('離開房間','leave','secondary')}${me?.spectator?'<span class="seat-tag">觀戰中</span>':''}</div></header>
  ${room.round?`<progress class="match-progress" aria-label="比賽回合進度" value="${room.round}" max="${room.settings.rounds}"></progress>`:''}`;
}
export function roster(room,self,embedded=false) {
  const host=self===room.host;
  const active=room.people.filter(p=>!p.spectator);
  const spectators=room.people.filter(p=>p.spectator);
  const playerRow=p=>`<li class="roster-row" style="--player:${p.color}">${initials(p)}<div>${name(p)}<div class="player-flags">${p.id===room.host?'<span class="host-label">房主</span>':''}${p.id===self?'<span>你</span>':''}${p.bot?'<span>AI</span>':`<span class="${p.online?'online':'offline'}">${p.online?p.rtt===null?'在線':p.rtt+' ms':'離線'}</span>`}</div></div>${room.phase==='lobby'&&!p.spectator?`<span class="badge ${p.ready?'ready':''}">${p.ready?'已準備':'等待中'}</span>`:''}
      ${host&&p.id!==self?`<button class="icon-button small" data-action="manage" data-id="${p.id}" aria-label="管理 ${esc(p.name)}">•••</button>`:''}</li>`;
  return `<section class="panel players${embedded?' roster-embedded':''}">${embedded?`<div class="arena-roster-title"><h2>玩家名單</h2><p>${active.length} / ${room.settings.max} 人</p></div>`:`<div class="section-head">${icon('♙','icon-purple')}<div><h2>玩家名單</h2><p>${active.length} / ${room.settings.max} 位玩家</p></div></div>`}
  <ul class="roster">${active.map(playerRow).join('')}</ul>
  ${spectators.length?`<h3 class="aside-label">觀戰者 · ${spectators.length}</h3><ul class="roster">${spectators.map(playerRow).join('')}</ul>`:''}</section>`;
}

export function chat(room,embedded=false) {
  return `<section class="panel chat${embedded?' chat-embedded':''}">${embedded?'':`<div class="section-head">${icon('◌','icon-purple')}<div><h2>房間聊天室</h2></div></div>`}
    <div class="chat-log" role="log" aria-label="聊天訊息">${room.chat.length?room.chat.map(m=>`<div class="chat-message ${m.sticker?'sticker':m.reaction?'reaction':''}"><b style="--message-color:${esc(m.color)}">${esc(m.avatar)} ${esc(m.name)}</b><span>${esc(m.text)}</span></div>`).join(''):'<p class="muted">揪團、交換情報，或傳個表情。</p>'}</div>
    <div class="reaction-bar">${reactions.map(e=>`<button class="reaction-button" data-action="reaction" data-text="${e}" aria-label="傳送 ${e}">${e}</button>`).join('')}</div>
    <div class="reaction-bar" aria-label="快速貼圖">${stickers.map(([label,e])=>`<button class="reaction-button" data-action="sticker" data-text="${e}" title="${label}" aria-label="傳送貼圖 ${label}">${e}</button>`).join('')}</div>
    <form data-form="chat" class="chat-form"><input name="message" placeholder="輸入訊息…" aria-label="聊天訊息" maxlength="180" autocomplete="off" required><button class="button primary" aria-label="送出聊天訊息">送出</button></form>
  </section>`;
}

export function renderBoardRanking(room) {
  if (room.hidden) return '<section class="panel compact"><h2>總排行榜</h2><p class="muted">混亂事件已暫時隱藏排名。</p></section>';
  if (!room.ranking.length) return '';
  return `<section class="panel compact"><h2>總排行榜</h2><ol class="board-ranking">${room.ranking.map(row=>`<li data-rank-id="${row.id}"><span>${row.rank}</span>${initials(row,'tiny')}${name(row)}<strong>${row.score}</strong></li>`).join('')}</ol></section>`;
}

export function lobby(room,me) {
  const host=room.host===me.id;
  const active=room.people.filter(p=>!p.spectator);
  const ready=active.filter(p=>p.online&&p.ready).length;
  return `<section class="panel lobby-card page-enter">
    <div class="lobby-symbol" aria-hidden="true">✦</div><h2>準備開始比賽</h2>
    <p>${room.locked?'房間已上鎖。':room.practice?'使用同一套比賽規則與 AI 練習。':'分享代碼或邀請連結，等所有玩家準備完成。'}</p>
    <div class="ready-meter"><span>${ready} / ${active.length} 已準備</span><progress max="${active.length||1}" value="${ready}"></progress></div>
    <div class="inline-actions center">${me.spectator?'':btn(me.ready?'取消準備':'我準備好了','ready',me.ready?'secondary':'primary')}${host?btn('開始比賽','start','primary',active.length<2||ready!==active.length?'disabled':''):btn(me.spectator?'加入遊玩':'切換觀戰','mode','secondary')}${btn('編輯角色','edit-profile','secondary')}</div>
    ${host?`<div class="lobby-tools">${btn('房間規則','rules')}${btn(room.locked?'解除房間鎖定':'鎖定房間','lock')}${room.settings.ai&&active.length<room.settings.max?btn('新增 AI 玩家','bot'):''}</div>`:''}
    <div class="lobby-rules"><span>${room.settings.rounds} 輪</span><span>${room.settings.mode==='arena'?'共享競技場':categories[room.settings.category]?.name??'全部類型'}</span><span>${levels[room.settings.difficulty]}</span><span>${({random:'隨機抽取',manual:'手動選擇',vote:'玩家投票'})[room.settings.selection]}</span><span>${room.settings.chaos?'混亂事件開啟':'混亂事件關閉'}</span><span>${room.settings.items?'道具開啟':'道具關閉'}</span></div>
  </section>`;
}
export function itemsPanel(room,me) {
  if (!room.inventory.length || me.spectator || !['roll','result'].includes(room.phase)) return '';
  if (room.phase==='result'&&room.round===room.settings.rounds) return '';
  const available=room.phase==='roll'?id=>id==='veto'||(id==='reroll'&&room.game==='boxes'):id=>!['veto','reroll'].includes(id);
  return `<section class="panel compact item-panel"><h2>你的道具</h2><p class="muted">${room.itemUsed?'這輪已使用道具。':room.phase==='roll'?'此時可否決遊戲，神秘盲盒也可使用轉運卡。':'每輪限一張。下一輪效果立即登記。'}</p><div class="inline-actions">
    ${room.inventory.map(id=>btn(items[id][0],'item-info','secondary',`data-id="${id}" title="${esc(items[id][1])}" ${room.itemUsed||!available(id)?'data-unavailable="true"':''}`)).join('')}</div></section>`;
}
function notesMarkup(notes) {
  if (!notes?.length) return '';
  return `<ul class="round-notes">${notes.map(note=>`<li>${note.source?.startsWith('https://')?`<a href="${esc(note.source)}" target="_blank" rel="noopener noreferrer">查看題目來源</a>`:esc(note)}</li>`).join('')}</ul>`;
}
export function phaseGate(room,label,waiting) {
  const gate=room.gate;
  if (!gate) return '';
  return `<div class="phase-gate">
    <p aria-live="polite">${room.practice?(gate.ready?'✓ 已確認':'準備好後再繼續'):`<strong>${gate.count} / ${gate.total}</strong> 位玩家已確認`}</p>
    ${gate.allowed?btn(gate.ready?waiting:label,'advance','primary',gate.ready?'disabled':''):''}
  </div>`;
}
function resultView(room) {
  const people=room.ranking;
  return `<section class="panel round-result page-enter"><div class="round-top"><div><span class="eyebrow"><i></i> 第 ${room.round} 輪結算${room.starRound&&room.multiplier>1?` · 星分 ×${room.multiplier}`:''}</span><h2>${room.starRound??(arenaModes[room.game]??catalog[room.game]).name}</h2></div>${clock(room.deadline,'result')}</div>
  ${room.result.spotlight?`<p class="spotlight">✦ 本輪領先 · ${esc(room.result.spotlight)}</p>`:''}
  ${room.result.event?`<div class="chaos-event"><b>⚡ ${esc(room.result.event.name)}</b><span>${esc(room.result.event.description)}</span></div>`:''}
  <div class="result-table" role="table" aria-label="本輪積分">
    <div class="result-row table-header" role="row"><span role="columnheader">玩家</span><span role="columnheader">本輪</span><span role="columnheader">總分</span><span role="columnheader">差距</span></div>
    ${room.result.rows.map(row=>{
      const p=people.find(p=>p.id===row.id);
      const delta=(room.result.previous.find(p=>p.id===row.id)?.rank??p.rank)-p.rank;
      return `<div class="result-row change-row" role="row"><div role="cell"><span class="rank-number">${row.rank??'—'}</span>${initials(p,'tiny')}${name(p)}</div><strong role="cell">+${row.points}</strong><span role="cell">${p.score} <span class="${delta>0?'gain':'loss'}">${delta?delta>0?'↑'+delta:'↓'+Math.abs(delta):''}</span></span><span role="cell">${p.gap}</span></div>`;
    }).join('')}
  </div>${phaseGate(room,room.round===room.settings.rounds?'看總排名':'前往下一輪','✓ 已確認，等待其他玩家')}${notesMarkup(room.result.notes)}</section>`;
}

export function finalView(final,host=false,live=false) {
  const podium=final.ranking.slice(0,3);
  const champion=podium.filter(p=>p.rank===1).map(p=>p.name).join('、');
  return `<section class="panel finale page-enter">
    ${live?`<div class="confetti" aria-hidden="true">${Array.from({length:26},(_,i)=>`<i style="--x:${(i*23)%100}%;--delay:${(i%7)*.13}s;--spin:${i*83}deg;--c:${['#fc72d4','#cfff74','#ab86ff','#63effa'][i%4]}"></i>`).join('')}</div><div class="fireworks" aria-hidden="true">✷ &nbsp; ✺ &nbsp; ✷</div>`:''}
    <span class="eyebrow"><i></i> 最終頒獎 · ${final.rounds} 輪</span><h2>混亂之王</h2><p class="champion">${esc(champion)}</p>
    <div class="podium">${podium.map(p=>`<div class="podium-place place-${p.rank}">${initials(p)}<strong>${esc(p.name)}</strong><span>${p.score} 分</span><b aria-label="第 ${p.rank} 名">${['','🥇','🥈','🥉'][p.rank]??p.rank}</b></div>`).join('')}</div>
    <h3>完整排行榜</h3><ol class="board-ranking final-ranks">${final.ranking.map(p=>`<li><span>${p.rank}</span>${initials(p,'tiny')}${name(p)}<strong>${p.score} 分</strong></li>`).join('')}</ol>
    ${final.awards.length?`<h3>派對稱號</h3><div class="award-list">${final.awards.map(a=>`<div title="${esc(a.detail)}"><b>✦ ${esc(a.title)}</b><span>${esc(final.ranking.find(p=>p.id===a.id)?.name)} · ${esc(a.detail)}</span></div>`).join('')}</div>`:''}
    <div class="inline-actions center">${btn('下載結算圖片','download','primary')}${host?btn('再玩一次','replay')+btn('返回房間','lobby'):''}</div>
    ${live&&!host?'<p class="muted">房主可以開啟下一場或返回大廳。</p>':''}
    </section>`;
}

const actionValue=x=>esc(JSON.stringify(x));
function cellMarkup(board,control) {
  const floor=control?.type==='floor';
  const options=new Map(control?.type==='grid'?control.options:floor?control.targets.map(i=>[i,i]):[]);
  return `<div class="game-grid" style="--size:${board.size}" aria-label="遊戲格子">${board.cells.map((cell,i)=>{
    const text=esc(cell.text);
    const css=`class="cell ${cell.tone??''}" ${cell.color?`style="--tile:${esc(cell.color)}"`:''}`;
    return options.has(i)?`<button type="button" ${css} data-action="${floor?'floor-cell':'answer'}" data-value="${i}" data-key="cell-${i}" aria-label="第 ${i+1} 格 ${esc(cell.caption??cell.text)}">${text}</button>`:`<span ${css}>${text}</span>`;
  }).join('')}</div>`;
}

function controlMarkup(control) {
  if (!control || control.type==='grid') return '';
  if (control.type==='move'||control.type==='floor') {
    const options=control.options??control.directions;
    return `<div class="move-controls">${options.map(([key,text])=>btn(esc(text),control.type==='floor'?'floor-direction':'answer','secondary',`data-value="${actionValue(key)}" data-key="move-${key}"`)).join('')}</div>`;
  }
  if (control.type==='choice') {
    const buttons=control.options.map(([key,text],i)=>btn(`<span>${esc(text)}${control.optionNotes?.[key]?`<small>${esc(control.optionNotes[key])}</small>`:''}</span>${i<9&&!control.groups?`<kbd aria-hidden="true">${i+1}</kbd>`:''}`,'answer','choice',`data-value="${actionValue(key)}" data-key="choice-${i}" ${control.tones?.[i]?`style="--choice:${esc(control.tones[i])}"`:''}`));
    if (!control.groups) return `<div class="choice-list">${buttons.join('')}</div>`;
    let start=0;
    return control.groups.map(({label,size})=>{
      const list=`<div class="choice-list">${buttons.slice(start,start+=size).join('')}</div>`;
      return label?`<details class="choice-group" data-preserve-open><summary>${esc(label)}</summary>${list}</details>`:list;
    }).join('');
  }
  const attrs=control.type==='number'?`type="number" min="${control.min}" max="${control.max}" step="1" inputmode="numeric"`:`type="text" maxlength="${control.max}" ${control.pattern?`pattern="${esc(control.pattern)}" inputmode="numeric"`:''}`;
  return `<form class="answer-form" data-form="answer"><input name="answer" aria-label="${esc(control.label)}" placeholder="${esc(control.label)}" autocomplete="off" ${attrs} required><button class="button primary">確認送出</button></form>`;
}

export function playMarkup(room) {
  const s=room.screen;
  const game=catalog[room.game];
  const control=s.locked||s.spectator?undefined:s.control;
  return `<section class="panel play-card ${s.signal??''}" style="--accent:${categories[game.category].color}">
    <div class="round-top"><span class="game-chip">${game.icon} ${game.name} · ${room.multiplier}×</span><div class="inline-actions">${btn('玩法','live-guide','secondary',`data-id="${game.id}"`)}${s.hideTimer?'':clock(s.deadline,`play-${s.stage}`)}</div></div>
    <h2>${esc(s.prompt)}</h2>${s.hint?`<p class="play-hint">${esc(s.hint)}</p>`:''}
    ${s.stimulus?`<div class="stimulus" ${s.ink?`style="--ink:${esc(s.ink)}"`:''}>${esc(s.stimulus)}${s.inkLabel?`<small class="color-label">墨色：${esc(s.inkLabel)}</small>`:''}</div>`:''}
    ${s.badges?.length?`<div class="status-pills">${s.badges.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`:''}
    ${s.briefing?.length?`<ul class="game-briefing">${s.briefing.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
    ${control?.type==='floor'?controlMarkup(control):''}
    ${s.board?cellMarkup(s.board,control):''}
    ${control?.type!=='floor'?controlMarkup(control):''}
    ${s.spectator?'<p class="seat-tag">觀戰中</p>':s.locked&&(s.submitted!==undefined||!s.feedback)?'<p class="submit-status">✓ 已送出，等待下一步</p>':''}
    ${s.feedback&&!s.spectator?`<p class="game-feedback ${s.feedback.tone}" role="status">${esc(s.feedback.text)}</p>`:''}
    ${s.submitted!==undefined?`<p class="muted submit-progress">${s.submitted} / ${s.required} 已提交</p>`:''}
    ${s.history?.length?`<ol class="guess-list">${s.history.slice(-12).reverse().map(x=>`<li>${esc(x)}</li>`).join('')}</ol>`:''}
  </section>`;
}

export function roundView(room,me,{guideAnswer,pickFilter='all'}={}) {
  const game=catalog[room.game];
  if (room.phase==='selection') {
    const chooser=room.people.find(p=>p.id===room.chooser);
    const filters=[['all','全部'],...Object.entries(categories).filter(([key])=>room.options.some(id=>catalog[id].category===key)).map(([key,c])=>[key,c.name])];
    return `<section class="panel pick-card page-enter"><div class="round-top"><div><span class="eyebrow"><i></i> 第 ${room.round} 輪</span><h2>${chooser?'選下一款遊戲':'投票選遊戲'}</h2></div>${clock(room.deadline,'selection')}</div>
    <p>${chooser?`由 ${esc(chooser.name)} 選擇下一款遊戲。`:`${room.votes} 人已投票。時間到時，由最高票的遊戲勝出。`}</p>
    ${filters.length>2?`<div class="filters" aria-label="選擇遊戲分類">${filters.map(([key,label])=>btn(label,'pick-filter',pickFilter===key?'selected-filter':'secondary',`data-id="${key}" aria-pressed="${pickFilter===key}"`)).join('')}</div>`:''}
    <div class="choice-list pick-list">${room.options.filter(id=>pickFilter==='all'||catalog[id].category===pickFilter).map(id=>{
      const g=catalog[id];
      return btn(`<span class="pick-icon" aria-hidden="true">${g.icon}</span><span><strong>${g.name}</strong><small>${esc(g.description)}</small></span>`,'pick',room.vote===id?'primary':'choice',`data-id="${id}" ${me.spectator||(chooser&&chooser.id!==me.id)?'disabled':''}`);
    }).join('')}</div></section>`;
  }
  if (room.phase==='roll') {
    return `<section class="panel spin-card page-enter" style="--accent:${categories[game.category].color}"><span class="eyebrow"><i></i> 遊戲轉盤 · ${room.multiplier}×</span><div class="wheel-wrap"><div class="wheel-marker"></div><div class="wheel"><span>✦</span></div><b>${game.icon}</b></div><h2>${game.name}</h2>${clock(room.deadline,'roll')}</section>`;
  }
  if (room.phase==='tutorial') {
    return `<section class="panel tutorial-card" style="--accent:${categories[game.category].color}">
      <div class="round-top"><div class="tutorial-title"><span class="category-icon">${game.icon}</span><div><span class="eyebrow"><i></i> ${categories[game.category].name} · ${levels[room.effectiveDifficulty]}</span><h2>${game.name}</h2></div></div>
        ${room.deadline?`<div class="tutorial-deadline"><small>自動開始</small>${clock(room.deadline,'tutorial')}</div>`:''}</div>
      ${gameGuide(game.id,guideAnswer)}
      ${phaseGate(room,'看懂了，準備開始','✓ 已確認，等待其他玩家')}
      ${room.multiplier!==1||room.mods.underdog?`<div class="status-pills"><span>回合倍率 ${room.multiplier}×</span>${room.mods.underdog?'<span>逆風翻盤：你的積分再乘 1.5×</span>':''}</div>`:''}
    </section>`;
  }
  if (room.phase==='countdown') {
    return `<section class="panel countdown-card page-enter"><span class="eyebrow"><i></i> 同步開始</span><h2>${game.name}</h2>${clock(room.deadline,'countdown')}<p>準備開始！</p></section>`;
  }
  if (room.phase==='play') return playMarkup(room);
  if (room.phase==='result') return resultView(room);
  if (room.phase==='final') return finalView(room.final,me.id===room.host,true);
  return lobby(room,me);
}
