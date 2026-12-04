import { avatars,colors,categories,catalog } from './catalog.js';
import { guideFor } from './guides.js';
import { arenaModes } from './arena-rules.js';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const icon=(value,cls='')=>`<span class="icon ${cls}" aria-hidden="true">${value}</span>`;
export const btn=(label,action,cls='secondary',extra='')=>`<button class="button ${cls}" type="button" data-action="${action}" ${extra}>${label}</button>`;
export const initials=(p,size='')=>`<span class="avatar ${size}" style="--player:${esc(p.color)}">${esc(p.avatar)}</span>`;
export const name=(p)=>`<span class="person-name">${esc(p?.name)}</span>`;

const avatarNames=['惡魔','外星人','機器人','幽靈','狐狸','青蛙','貓咪','熊貓','章魚','骷髏','獨角獸','恐龍'];
const colorNames=['紫','粉','黃綠','藍','綠','橘','靛','紅'];
function profileOptions(p) {
  return `<fieldset class="profile-options"><legend>選擇頭像</legend>
    <div class="avatar-options">${avatars.map((a,i)=>`<button type="button" class="avatar-option ${a===p.avatar?'chosen':''}" data-action="avatar" data-index="${i}" data-key="avatar-${i}" aria-label="${avatarNames[i]}" aria-pressed="${a===p.avatar}">${a}</button>`).join('')}</div>
  </fieldset><fieldset class="profile-options"><legend>代表色</legend>
    <div class="swatches">${colors.map((color,i)=>`<button type="button" class="swatch ${color===p.color?'chosen':''}" style="--color:${color}" data-action="color" data-index="${i}" data-key="color-${i}" aria-label="${colorNames[i]}色" aria-pressed="${color===p.color}"></button>`).join('')}</div>
  </fieldset>`;
}

export function profileForm(p,scope='room') {
  return `<section class="panel identity">
    <label class="field-label" for="edit-nickname">玩家暱稱</label>
    <input id="edit-nickname" name="nickname" autocomplete="nickname" placeholder="輸入你的暱稱" maxlength="36" value="${esc(p.name)}">
    ${profileOptions(p)}
    ${btn('儲存角色','save-profile','primary wide',`data-id="${scope}"`)}
  </section>`;
}

export function invitePage(p,code,{status,pending,error,resuming,canReturn}) {
  const heading=code?'加入派對':'邀請連結有誤';
  return `<div class="invite-layout">
    <section class="arena-panel invite-panel" aria-labelledby="invite-title">
      <header class="invite-header">
        <span class="arena-large-icon" aria-hidden="true">✦</span>
        <div><h1 id="invite-title">${heading}</h1><p>${code?'選好角色，準備和朋友同場。':'這個連結缺少六位數房間代碼。'}</p></div>
      </header>
      ${code?`<div class="invite-room"><div><span>受邀加入房間</span><strong class="room-code">${esc(code)}</strong></div>
        <p class="connection-line"><i class="${status}"></i><span id="connection-text">${statusText(status)}</span></p></div>
        <form class="invite-form" data-form="invite">
          <div class="invite-identity">${initials(p,'invite-avatar')}<label for="invite-nickname">玩家暱稱<input id="invite-nickname" name="nickname" autocomplete="nickname" placeholder="輸入暱稱" maxlength="36" required value="${esc(p.name)}"></label></div>
          ${profileOptions(p)}
          ${error?`<p class="invite-error" role="alert">${esc(error)}</p>`:''}
          <button class="button primary wide" ${status==='open'&&!pending&&!resuming?'':'disabled'}>${resuming?'正在恢復座位…':pending?'正在加入…':'加入房間'}</button>
          ${btn('以觀眾身分加入','spectate-invite','invite-spectate wide',status==='open'&&!pending&&!resuming?'':'disabled')}
        </form>`:''}
      ${btn(canReturn?'回到原本的房間':'回到大廳','cancel-invite','text-button invite-back',pending||resuming&&status==='open'?'disabled':'')}
    </section></div>`;
}

export function catalogMarkup(filter='all') {
  return `<section class="catalog-page page-enter"><div class="page-heading"><h1>經典迷你遊戲</h1><p>挑一款暖身，或先看看每款遊戲的操作。</p></div>
    <div class="filters" aria-label="遊戲分類">${[['all','全部'],...Object.entries(categories).map(([k,c])=>[k,c.name])].map(([k,l])=>btn(l,'filter-catalog',filter===k?'selected-filter':'secondary',`data-id="${k}" aria-pressed="${filter===k}"`)).join('')}</div>
    <div class="game-cards">${Object.values(catalog).filter(g=>filter==='all'||filter===g.category).map(g=>`<article class="panel game-card" style="--accent:${categories[g.category].color}"><span class="category-icon">${g.icon}</span><span class="card-meta">${categories[g.category].name} · 約 ${g.seconds} 秒</span><h2>${g.name}</h2><p>${g.description}</p><div class="inline-actions">${btn('玩法與操作','game-guide','secondary',`data-id="${g.id}"`)}${btn('練習','practice','primary',`data-id="${g.id}"`)}</div></article>`).join('')}</div></section>`;
}

export function home(p,code,status,canResume) {
  return `<div class="arcade-menu">
    <section class="arcade-intro">
      <div class="arcade-logotype"><h1 aria-label="CHAOS PARTY">CHAOS<br><em>PARTY<span>.</span></em></h1><p>混亂派對</p></div>
      <p class="arcade-tagline">2～16 人同場搶星 · 7 輪決勝</p>
      <p class="connection-line"><i class="${status}"></i><span id="connection-text">${statusText(status)}</span></p>
      <div class="arena-panel arcade-entry">
        <div class="entry-profile">
          <button class="profile-trigger" data-action="home-profile" aria-label="更換頭像與代表色" title="更換頭像與代表色">${initials(p)}<span aria-hidden="true">✎</span></button>
          <label for="nickname">玩家暱稱<input id="nickname" name="nickname" autocomplete="nickname" placeholder="輸入你的暱稱" maxlength="36" value="${esc(p.name)}"></label>
        </div>
        ${canResume?btn('回到目前房間','room','primary wide'):btn('建立房間','create','primary wide create-main')}
        <div class="join-block">
            <label class="field-label" for="join-code">朋友的房間代碼</label>
            <form data-form="join" class="join-inline"><input id="join-code" name="code" aria-label="六位房間代碼" inputmode="numeric" pattern="[0-9]{6}" placeholder="輸入房間代碼" maxlength="6" value="${esc(code)}" required><button class="button join-button">加入</button></form>
            <button class="text-button spectate" data-action="spectate">以觀眾身分加入</button>
        </div>
        <div class="arcade-entry-actions">${btn('和 AI 試玩','practice','secondary',`data-id="arena-stars"`)}${btn('經典迷你遊戲','catalog','text-button')}</div>
      </div>
    </section>
    <section class="arcade-modes" aria-label="競技場試玩">
       ${Object.values(arenaModes).map(mode=>`<button type="button" class="arena-mode-tile" data-action="practice" data-id="${mode.id}" aria-label="試玩${mode.name}"><span aria-hidden="true">${mode.icon}</span><strong>${mode.name}</strong></button>`).join('')}
    </section>
    </div>
  `;
}

export function gameGuide(id,selected) {
  const {goal,steps,example:[question,a,b,correct,answer]}=guideFor(id);
  return `<div class="guide-grid">
    <div class="guide-steps"><p class="guide-goal"><strong>贏法</strong> ${esc(goal)}</p>
      <ol>${steps.map(step=>`<li>${esc(step)}</li>`).join('')}</ol></div>
    <div class="guide-demo"><h3>先試一題</h3><p>${esc(question)}</p>
      <div class="guide-choices">${[a,b].map((label,i)=>btn(esc(label),'guide-try',selected===i?'demo-choice picked':'demo-choice',`data-id="${id}" data-index="${i}" data-key="guide-${i}" aria-pressed="${selected===i}"`)).join('')}</div>
      <p class="demo-response ${selected===correct?'demo-correct':''}" role="status">${selected===undefined?'點一下選項，就會看到解答。':`${selected===correct?'✓ 答對了。':'再想想。'} ${esc(answer)}`}</p></div>
  </div>`;
}

export function statusText(status) {
  return {open:'即時伺服器已連線',connecting:'正在連線至伺服器…',offline:'伺服器連線中斷，正嘗試重連'}[status]??'等待連線';
}

const opt=(value,title,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${title}</option>`;
const opts=(values,current)=>values.map(([value,title])=>opt(value,title,current)).join('');
const select=(key,title,values,settings)=>`<label>${title}<select name="${key}">${opts(values,settings[key])}</select></label>`;

export function settingsForm(s) {
  const preset=[3,5,7,9,10,15,20];
  return `<form class="rules-form" data-form="rules">
    <div class="form-grid">
    ${select('mode','對戰方式',[['arena','即時共享競技場'],['classic','經典迷你遊戲']],s)}
    <div data-arena-set ${s.mode==='arena'?'':'hidden'}>${select('arenaSet','競技場賽制',[['stars','搶星大賽'],['mixed','混合競技場']],s)}</div>
    ${select('max','最大玩家人數',Array.from({length:15},(_,i)=>[i+2,`${i+2} 人`]),s)}
    <label>比賽回合<select name="rounds">${opts([...preset.map(n=>[n,`${n} 輪`]),['custom','自訂']],preset.includes(s.rounds)?s.rounds:'custom')}</select></label>
    <label class="custom-rounds" ${preset.includes(s.rounds)?'hidden':''}>自訂回合數<input name="customRounds" value="${s.rounds}" type="number" min="3" max="50"></label>
    <div data-classic-field ${s.mode==='arena'?'hidden':''}>${select('category','遊戲類型',[['all','全部類型'],...Object.entries(categories).map(([key,val])=>[key,val.name])],s)}</div>
    <div data-mode-selection ${s.mode==='arena'&&s.arenaSet==='stars'?'hidden':''}>${select('selection','遊戲選擇',[['random','隨機'],['manual','房主手動'],['vote','玩家投票']],s)}</div>
    ${select('difficulty','遊戲難度',[['easy','簡單'],['normal','普通'],['hard','困難']],s)}
    ${select('multiplier','積分倍率',[['fixed','固定'],['rising','後兩輪 1.5×／2×']],s)}
    ${select('pace','遊戲節奏',[['fast','快速'],['standard','標準'],['relaxed','悠閒']],s)}
    </div>
    <div class="form-switches">${[['chaos','混亂事件'],['items','道具系統'],['ai','AI 玩家']].map(([k,l])=>`<label><input type="checkbox" name="${k}" ${s[k]?'checked':''}> ${l}</label>`).join('')}</div>
    <button class="button primary wide">儲存房間規則</button>
  </form>`;
}

export function personalSettings(prefs) {
  return `<div class="personal-settings"><label class="volume">音量 <output id="volume-value">${prefs.volume}%</output><input type="range" name="volume" min="0" max="100" value="${prefs.volume}"></label>
  ${[['mute','靜音'],['music','背景音樂'],['sfx','遊戲音效'],['reduced','減少動畫'],['colorblind','色盲友善模式'],['autoArenaItem','競技場自動使用道具']].map(([key,title])=>`<label class="toggle-pref"><span>${title}</span><input type="checkbox" role="switch" name="${key}" ${prefs[key]?'checked':''}></label>`).join('')}
  <div class="inline-actions">${btn('切換全螢幕','fullscreen')}${btn('玩法說明','help')}</div></div>`;
}
