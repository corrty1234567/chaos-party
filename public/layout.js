import { avatars,colors,categories,catalog } from './catalog.js';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export const icon=(value,cls='')=>`<span class="icon ${cls}" aria-hidden="true">${value}</span>`;
export const btn=(label,action,cls='secondary',extra='')=>`<button class="button ${cls}" type="button" data-action="${action}" ${extra}>${label}</button>`;
export const initials=(p,size='')=>`<span class="avatar ${size}" style="--player:${esc(p.color)}">${esc(p.avatar)}</span>`;
export const name=(p)=>`<span class="person-name">${esc(p?.name)}</span>`;

export function profileForm(p,edit=false) {
  return `<section class="panel identity">
    <div class="section-head">${icon('♙','icon-purple')}<div><h2>${edit?'編輯角色':'你的角色'}</h2><p>選一個代表你的派對身分</p></div></div>
    <label class="field-label" for="nickname">玩家暱稱</label>
    <input id="nickname" name="nickname" autocomplete="nickname" placeholder="輸入你的暱稱" maxlength="36" value="${esc(p.name)}">
    <span class="field-label">選擇頭像</span>
    <div class="avatar-options" aria-label="選擇頭像">${avatars.map((a,i)=>`<button type="button" class="avatar-option ${a===p.avatar?'chosen':''}" data-action="avatar" data-index="${i}" aria-pressed="${a===p.avatar}">${a}</button>`).join('')}</div>
    <span class="field-label">代表色</span>
    <div class="swatches" aria-label="代表色">${colors.map((color,i)=>`<button type="button" class="swatch ${color===p.color?'chosen':''}" style="--color:${color}" data-action="color" data-index="${i}" aria-label="${['紫','粉','黃綠','藍','綠','橘','靛','紅'][i]}色" aria-pressed="${color===p.color}"></button>`).join('')}</div>
    ${edit?btn('儲存角色','save-profile','primary wide'):''}
  </section>`;
}

export function catalogMarkup(filter='all',all=false) {
  if (!all) {
    return `<section class="catalog-section" id="mini-games"><div class="catalog-heading"><div><span class="eyebrow"><i></i> 迷你遊戲圖鑑</span><h2>每一局，都是新的混亂<span>.</span></h2></div>${btn('查看全部 24 款','catalog','secondary')}</div>
    <div class="category-cards">${Object.entries(categories).map(([key,c])=>`<button class="category-card" style="--accent:${c.color}" data-action="filter-catalog" data-id="${key}"><span class="category-icon">${c.icon}</span><strong>${c.name}</strong><small>${Object.values(catalog).filter(g=>g.category===key).length} 款遊戲</small></button>`).join('')}</div></section>`;
  }
  return `<section class="catalog-page page-enter"><div class="page-heading"><span class="eyebrow"><i></i> 遊戲圖鑑</span><h1>迷你遊戲</h1><p>挑一款暖身，或先看看每款遊戲的操作。</p></div>
    <div class="filters" aria-label="遊戲分類">${[['all','全部'],...Object.entries(categories).map(([k,c])=>[k,c.name])].map(([k,l])=>btn(l,'filter-catalog',filter===k?'selected-filter':'secondary',`data-id="${k}" aria-pressed="${filter===k}"`)).join('')}</div>
    <div class="game-cards">${Object.values(catalog).filter(g=>filter==='all'||filter===g.category).map(g=>`<article class="panel game-card" style="--accent:${categories[g.category].color}"><span class="category-icon">${g.icon}</span><span class="card-meta">${categories[g.category].name} · 約 ${g.seconds} 秒</span><h2>${g.name}</h2><p>${g.description}</p><div class="inline-actions">${btn('玩法與操作','game-guide','secondary',`data-id="${g.id}"`)}${btn('練習','practice','primary',`data-id="${g.id}"`)}</div></article>`).join('')}</div></section>`;
}

export function home(p,code,status,canResume) {
  return `<div class="page-enter">
    <section class="hero">
      <div class="hero-art" aria-hidden="true"><img src="/party-hero.webp" alt="" fetchpriority="high"></div>
      <div class="hero-copy">
        <span class="hero-kicker"><i></i> 即時多人連線派對</span>
        <h1 aria-label="CHAOS PARTY"><span>CHAOS</span><em>PARTY<span>.</span></em></h1>
        <p class="hero-sub">混<span>亂</span>派<span>對</span></p>
        <p class="hero-lead">測試手速、猜透朋友、賭上運氣。<br>揪上朋友，一起把房間玩到失控。</p>
        <div class="hero-facts"><span>${icon('♙')} 2–16 人連線</span><span>${icon('▦')} 24 款迷你遊戲</span><span>${icon('✦')} 免註冊遊玩</span></div>
      </div>
    </section>
    <div class="entry-grid">
      ${profileForm(p)}
      <section class="launch" aria-label="開始遊戲">
        <div class="section-head launch-head">${icon('ϟ','icon-lime')}<div><h2>開始派對</h2><p>開一間房，或加入朋友的混亂現場。</p></div></div>
        ${canResume?btn('回到目前房間','room','primary wide'):''}
        <div class="launch-grid">
          <article class="launch-card create-card"><span class="launch-icon" aria-hidden="true">✚</span><h3>建立房間</h3><p>自己當房主，邀請好友進場。</p>${btn('建立房間','create','primary wide')}</article>
          <article class="launch-card join-card"><span class="launch-icon" aria-hidden="true">⌑</span><h3>加入房間</h3><p>輸入朋友分享的六位代碼。</p>
            <form data-form="join" class="join-inline"><input name="code" aria-label="六位房間代碼" inputmode="numeric" pattern="[0-9]{6}" placeholder="輸入房間代碼" maxlength="6" value="${esc(code)}" required><button class="button join-button">加入</button></form>
            <button class="text-button spectate" data-action="spectate">以觀眾身分加入</button>
          </article>
        </div>
        <button class="practice-strip" data-action="practice"><span class="launch-icon" aria-hidden="true">♜</span><span><strong>單人練習</strong><small>和 AI 電腦玩家暖身</small></span><span class="practice-cta">開始練習</span></button>
        <p class="connection-line"><i class="${status}"></i><span id="connection-text">${statusText(status)}</span></p>
      </section>
    </div>
    ${catalogMarkup()}
  </div>`;
}

export function statusText(status) {
  return {open:'即時伺服器已連線',connecting:'正在連線至伺服器…',offline:'伺服器連線中斷，正嘗試重連'}[status]??'等待連線';
}

const opt=(value,title,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${title}</option>`;
const opts=(values,current)=>values.map(([value,title])=>opt(value,title,current)).join('');
const select=(key,title,values,settings)=>`<label>${title}<select name="${key}">${opts(values,settings[key])}</select></label>`;

export function settingsForm(s) {
  const preset=[3,5,10,15,20];
  return `<form class="rules-form" data-form="rules">
    <div class="form-grid">
    ${select('max','最大玩家人數',Array.from({length:15},(_,i)=>[i+2,`${i+2} 人`]),s)}
    <label>比賽回合<select name="rounds">${opts([...preset.map(n=>[n,`${n} 輪`]),['custom','自訂']],preset.includes(s.rounds)?s.rounds:'custom')}</select></label>
    <label class="custom-rounds" ${preset.includes(s.rounds)?'hidden':''}>自訂回合數<input name="customRounds" value="${s.rounds}" type="number" min="3" max="50"></label>
    ${select('category','遊戲類型',[['all','全部類型'],...Object.entries(categories).map(([key,val])=>[key,val.name])],s)}
    ${select('selection','遊戲選擇',[['random','隨機'],['manual','房主手動'],['vote','玩家投票']],s)}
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
  ${[['mute','靜音'],['music','背景音樂'],['reduced','減少動畫'],['colorblind','色盲友善模式']].map(([key,title])=>`<label class="toggle-pref"><span>${title}</span><input type="checkbox" role="switch" name="${key}" ${prefs[key]?'checked':''}></label>`).join('')}
  <div class="inline-actions">${btn('切換全螢幕','fullscreen')}${btn('玩法說明','help')}</div></div>`;
}
