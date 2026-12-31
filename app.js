import { badgeUrl } from './js/scroll-cover.mjs';

import { catalog, loadBanner } from './js/data.mjs';

const $ = selector => document.querySelector(selector);
const main = $('main');
const missingArt = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><path fill="#ddd6c9" d="M0 0h80v80H0z"/><path fill="none" stroke="#82725e" stroke-width="3" d="M20 24h40v32H20zM20 50l13-13 10 10 6-6 11 11"/><circle fill="#82725e" cx="49" cy="33" r="4"/></svg>'
);
main.addEventListener('error', ({target: img}) => {
  if (!(img instanceof HTMLImageElement) || !img.closest('.art, .thumb') || img.src === missingArt) return;
  const original = img.src.replace(/=s\d+$/, '');
  img.src = original !== img.src ? original : missingArt;
}, true);
const query = $('#query');
const root = document.documentElement;
let en = root.lang === 'en';
try { en = localStorage.getItem('lang') === 'en'; } catch {}
const tr = (zh, english) => en ? english : zh;
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const cache = new Map();
function get(id) {
  if (!cache.has(id)) cache.set(id, loadBanner(id).catch(error => {
    cache.delete(id);
    throw error;
  }));
  return cache.get(id);
}
const labels = () => ({
  OK: tr('正常','Healthy'), AT_RISK: tr('有風險','At risk'),
  CRITICAL: tr('危險','Critical'), DEAD: tr('已消失','Gone')
});
const dot = (key, text) => '<span class="state ' + key + '">' + text + '</span>';
function status(b) {
  if (b.publication === 'review') return dot('review', tr('審核中','In review'));
  const { AT_RISK, CRITICAL, DEAD } = b.counts;
  if (AT_RISK + CRITICAL + DEAD) return dot('AT_RISK', tr('部分異常','At risk'));
  if (b.unknown === b.count) return dot('unknown', tr('尚無健康資料','No health data'));
  if (b.unknown) return dot('unknown', tr('資料未齊','Incomplete'));
  return dot('OK', labels().OK);
}

function startCovers(banners) {
  for (const cover of main.querySelectorAll('scroll-cover')) {
    cover.start(banners.find(b => b.id === cover.dataset.banner), {
      play: tr('繼續捲動','Resume scrolling'), pause: tr('暫停捲動','Pause scrolling')
    });
  }
}

function preview(b, detail = false) {
  if (b.scroll) return `<scroll-cover class="art" data-banner="${b.id}">${detail ? '<button type="button"></button>' : ''}</scroll-cover>`;
  if (b.cover) return `<div class="art${b.fullCover ? ' full' : ''}"><img src="${escape(b.cover)}" alt="">
    ${b.illustration ? '<small>'+tr('古畫示意圖','Illustration')+'</small>' : ''}</div>`;
  const badges = [...b.missions].sort((a,z) => a.displayOrder-z.displayOrder).slice(0,b.columns);
  return '<div class="art badges">' + badges.map(m => m.picture
    ? '<img alt="" src="'+escape(badgeUrl(m.picture, 128))+'">' : '<span></span>').join('') + '</div>';
}
function metadata(b, detail = false) {
  const count = b.count.toLocaleString('en-US');
  const rows = Math.ceil(b.count / b.columns);
  return [escape(b.region?.[tr('zh','en')] ?? b.region?.zh ?? ''),
    count + tr(' 個任務',' missions'),
    detail && tr('每排 '+b.columns+' 個，共 '+rows+' 排',rows+' × '+b.columns)]
    .filter(Boolean).join('　·　');
}
function matches(b,m,q) {
  if (/^\d+$/.test(q)) return m.number != null && Number(q) === m.number;
  const normalize = value => value.replaceAll('臺','台').replace(/[・\s]/g,'');
  if (m.location && normalize(m.location).includes(normalize(q))) return true;
  return [m.name,b.name,...Object.values(b.region ?? {})].some(s=>s.toLowerCase().includes(q)) ||
    !!m.steps?.some(step=>step.portal?.toLowerCase().includes(q));
}
function gallery(banners) {
  const q = query.value.trim().toLowerCase();
  main.innerHTML = banners.map(b => {
    if (b.error) return '<p>'+escape(b.name)+' · '+tr('資料載入失敗','Unavailable')+'</p>';
    const hits = q ? b.missions.filter(m=>matches(b,m,q) || m.questions?.some(item=>[item.portal,item.question].some(s=>s?.toLowerCase().includes(q)))) : b.missions;
    if (!hits.length) return '';
    const target = q && hits.length === 1 ? '/mission/'+encodeURIComponent(hits[0].id) : '';
    return `<a class="work" href="#/banner/${b.id}${target}">${preview(b)}
      <div class="caption"><h2>${escape(b.name)}</h2>${status(b)}</div>
      <div class="meta">${metadata(b)}</div></a>`;
  }).join('') || '<p>'+tr('沒有符合的作品','No results')+'</p>';
  startCovers(banners);
}

let keyword = '', filter = '', sort = '', direction = 1;
function provenance(item) {
  const fields = {question:tr('題目來源','Question source'), answer:tr('答案來源','Answer source'), hint:tr('提示來源','Hint source')};
  const labels = {excel:tr('作者提供','Provided by the author'), wiki:'Fandom', player:tr('玩家提供','Player submission')};
  const parts = Object.entries(fields).flatMap(([field,label]) => {
    const sources = item.sources?.[field];
    if (!item[field] || !sources?.length) return [];
    const names = sources.map(source => {
      if (source === 'wiki' && item.wikiSource?.startsWith('https://')) {
        return `<a href="${escape(item.wikiSource)}" target="_blank" rel="noopener">Fandom ↗</a>`;
      }
      const agent = source === 'player' && item.credits?.[field];
      return escape(labels[source] ?? source) + (agent ? ' (@'+escape(agent)+')' : '');
    });
    return [`<dt>${label}</dt><dd>${names.join(tr('、', ', '))}</dd>`];
  });
  return parts.length ? '<dl class="meta provenance">'+parts.join('')+'</dl>' : '';
}

function feedbackLink(b, m, item) {
  const form = b.feedbackForm;
  if (!form?.url) return '';
  let url;
  try { url = new URL(form.url); } catch { return ''; }
  if (url.protocol !== 'https:') return '';
  const values = { banner:b.name, mission:m.id, id:item.id, portal:item.portal,
    step:String(item.step), type:item.answer ? '修正既有答案' : '提供新答案' };
  for (const [key,param] of Object.entries(form.fields ?? {})) {
    if (param && Object.hasOwn(values,key) && values[key]) url.searchParams.set(param,values[key]);
  }
  const label = item.answer ? tr('回報更正','Suggest correction') : tr('提供答案','Submit answer');
  return `<a class="feedback" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
}

function showGuide(b, target) {
  const search = tr('搜尋編號、地點、Portal 或題目','Search missions, places, portals or questions');
  const byId = new Map(b.missions.map(m => [m.id, m]));
  const hasAnswer = item => typeof item.answer === 'string' && item.answer.length > 0;
  const answered = b.guide.filter(hasAnswer).length;
  $('#guide').innerHTML = `<input id="guide-search" type="search" placeholder="${search}" aria-label="${search}">
    <p class="meta">${tr('問答點來源','Locations from')} · <a href="${escape(b.links.bannergress)}" target="_blank" rel="noopener">Bannergress ↗</a>　
    ${tr('已收錄答案 '+answered+' / '+b.guide.length,answered+' / '+b.guide.length+' answers available')}</p>
    <div id="questions"></div>`;
  function update() {
    const q = $('#guide-search').value.trim().toLowerCase();
    const visible = b.guide.filter(item => {
      const m = byId.get(item.missionId);
      return matches(b,m,q) || [item.portal,item.question].some(s=>s?.toLowerCase().includes(q));
    });
    $('#questions').innerHTML = visible.map(item => {
      const m = byId.get(item.missionId);
      const number = item.displayStep ?? item.step;
      const step = tr('第 '+number+' 步','Step '+number);
      const answer = hasAnswer(item);
      const heading = [m.name,m.location,step].filter(Boolean).map(escape).join(' · ');
      const actions = `<a href="#/banner/${b.id}/mission/${m.id}">${tr('查看任務','View mission')}</a>${feedbackLink(b,m,item)}`;
      const reveal = answer ? `<details>
        <summary><span class="show-label">${tr('顯示答案','Show answer')}</span>
          <span class="hide-label">${tr('收合答案','Hide answer')}</span></summary>
        <div class="result"><span class="answer">${escape(item.answer)}</span>
          <button class="copy">${tr('複製答案','Copy answer')}</button></div>
        ${item.hint ? '<p>'+escape(item.hint)+'</p>' : ''}
        ${item.note ? '<p>'+escape(item.note)+'</p>' : ''}
      </details>` : '';
      return `<article class="qa-point" id="qa-${item.id}">
        <small>${heading}</small>
        ${item.portal ? '<h3>'+escape(item.portal)+'</h3>' : ''}
        ${item.question ? '<p>'+escape(item.question)+'</p>' : ''}
        ${!answer && item.hint ? '<p>'+escape(item.hint)+'</p>' : ''}
        ${!answer && item.note ? '<p>'+escape(item.note)+'</p>' : ''}
        ${provenance(item)}
        <div class="qa-actions">${actions}</div>
        ${reveal}
      </article>`;
    }).join('') || '<p>'+tr('沒有符合的題目','No matches')+'</p>';
    $('#questions').querySelectorAll(':scope > *').forEach((el,i) => {
      const button = el.querySelector('.copy');
      if (button) button.onclick = async () => {
        try {
          await navigator.clipboard.writeText(visible[i].answer);
          button.textContent = tr('已複製','Copied');
        } catch {
          button.textContent = tr('請長按答案複製','Select the answer to copy');
        }
      };
    });
  }
  $('#guide-search').oninput = update;
  update();
  const row = target && document.getElementById('qa-'+target);
  if (row) {
    row.classList.add('target');
    row.scrollIntoView({block:'center'});
  }
}

function objective(key) {
  return {
    hack: 'Hack',
    captureOrUpgrade: tr('佔領或升級','Capture or upgrade'),
    enterPassphrase: tr('問答','Passphrase'),
    installMod: tr('安裝 Mod','Install mod'),
    createLink: tr('建立 Link','Create link'),
    createField: tr('建立 Field','Create field'),
    viewWaypoint: tr('查看地點','View waypoint')
  }[key] ?? key;
}

function operationSummary(m, base) {
  const counts = new Map();
  for (const step of m.steps ?? []) {
    counts.set(step.objective, (counts.get(step.objective) ?? 0) + 1);
  }
  const parts = [];
  const question = m.questions?.[0];
  function append(key, count) {
    if (!count) return;
    const text = escape(objective(key)) + ' × ' + count;
    parts.push(key === 'enterPassphrase' && question
      ? `<a class="qa-entry" href="${base}/passphrases/${question.id}">${text}</a>`
      : '<span>' + text + '</span>');
  }
  append('hack', counts.get('hack'));
  for (const [key, count] of counts) {
    if (key !== 'hack' && key !== 'enterPassphrase') append(key, count);
  }
  append('enterPassphrase', counts.get('enterPassphrase') ?? m.questions?.length);
  return parts.join(' · ');
}

function healthText(m) {
  if (!m.status) return tr('尚無健康資料','No health data');
  if (m.status === 'DEAD') return labels().DEAD;
  if (m.missing == null || !m.total) return tr('比例未提供','Ratio unavailable');
  return tr('消失 ','Missing ') + m.missing + ' / ' + m.total + ' · ' + Math.round(m.missing / m.total * 100) + '%';
}

function stepPanel(m, base) {
  const steps = (m.steps ?? []).map(({portal, objective: key, originalStep}) => {
    const action = escape(objective(key));
    const qa = key === 'enterPassphrase' && m.questions?.find(item => item.step === originalStep);
    return `<li><span>${escape(portal || tr('名稱未提供','Name unavailable'))}</span>
      ${qa ? `<a href="${base}/passphrases/${qa.id}">${action} ↗</a>` : `<span>${action}</span>`}</li>`;
  });
  return `<div class="steps"><div class="meta">${tr('操作順序','Steps')} · ${steps.length}
    <span>${healthText(m)}</span></div><ol>${steps.join('')}</ol></div>`;
}

function report(b, page, target) {
  const guide = page === 'passphrases' && b.guide.length;
  const base = '#/banner/' + b.id;
  const keys = Object.keys(labels());
  const available = b.unknown < b.count;
  const places = b.missions.some(m => m.location);
  const links = Object.entries(b.links || {}).filter(([,url])=>/^https?:\/\//i.test(url))
    .map(([key,url])=>`<a href="${escape(url)}" target="_blank" rel="noopener">${escape(key[0].toUpperCase()+key.slice(1))} ↗</a>`).join('');
  const stats = keys.map(k=>`<button data-filter="${k}"><strong>${b.counts[k]}</strong>${dot(k,labels()[k])}</button>`).join('');
  const options = keys.map(k=>`<option value="${k}">${labels()[k]}</option>`).join('');
  const columns = {pos:'#',status:tr('狀態','Status'),missing:tr('消失 Portal','Missing portals'),
    total:tr('總 Waypoints','Waypoints'),pct:tr('消失比例','Missing %')};
  const heading = k=>`<th><button data-sort="${k}">${columns[k]}</button></th>`;
  const search = tr('搜尋任務、編號、地區或 Portal','Search missions, numbers, regions or portals');
  const all = tr('全部狀態','All statuses');
  main.innerHTML = `${preview(b,true)}<h1>${escape(b.name)}</h1>
    <div class="meta">${metadata(b,true)}</div>
    ${links ? '<nav>'+links+'</nav>' : ''}
    <nav class="tab">
      <a href="${base}" aria-current="${!guide}">${tr('任務列表','Missions')}</a>
      ${b.guide.length ? `<a href="${base}/passphrases" aria-current="${!!guide}">${tr('問答攻略','Passphrases')}</a>` : ''}
    </nav>
    ${guide ? '<div id="guide"></div>' : `
    ${available ? '<section>'+stats+'</section>' : '<p>'+status(b)+(b.publication==='review'?'　'+tr('尚無健康資料','No health data'):'')+'</p>'}
    <div class="tools"><input id="search" type="search" aria-label="${search}" placeholder="${search}">
    ${available ? '<select aria-label="'+all+'"><option value="">'+all+'</option>'+options+'</select>' : ''}</div>
    <p class="meta" id="count" role="status"></p>
    <table><thead><tr>${available ? heading('pos') : ''}<th>${tr('徽章','Badge')}</th><th>${tr('任務名稱','Mission name')}</th>
    ${places ? '<th>'+tr('地點','Location')+'</th>' : ''}
    ${available ? ['status','missing','total','pct'].map(heading).join('') : ''}</tr></thead><tbody></tbody></table>`}
    <footer>${b.locationSource?.startsWith('https://') ? `<p>${tr('地點來源','Locations from')} · <a href="${escape(b.locationSource)}" target="_blank" rel="noopener">Ingress Wiki ↗</a></p>` : ''}
    ${b.generatedAt ? tr('最後更新','Last updated')+' · '+escape(new Date(b.generatedAt).toLocaleString(tr('zh-TW','en-GB'),{dateStyle:'medium',timeStyle:'short'})) : ''}
    ${(b.source==='legacy'||(b.source==='health' && b.generatedAt)) ? '　'+tr('資料來源','Source')+' · <a href="https://intel.ingress.com/intel" target="_blank" rel="noopener">Ingress Intel Map ↗</a><p>'+tr('僅供參考，實際狀況以遊戲內為準','For reference only. Check in-game for current conditions.')+'</p>' : ''}</footer>`;
  startCovers([b]);
  if (guide) return showGuide(b, target);
  const select = $('select');
  function change(value) { filter=value; select.value=value; render(); }
  if (select) {
    select.value=filter;
    select.onchange=()=>change(select.value);
  }
  const lookup = new Map(b.missions.map(m => [m.id, m]));
  $('tbody').onclick = event => {
    if (event.target.closest('a')) return;
    const row = event.target.closest('tr[data-id]');
    const button = row?.querySelector('.expand');
    if (!button) return;
    const open = button.getAttribute('aria-expanded') === 'true';
    button.setAttribute('aria-expanded', String(!open));
    if (open) {
      row.nextElementSibling.remove();
      return;
    }
    const panel = document.createElement('tr');
    panel.className = 'step-row';
    const cell = panel.insertCell();
    cell.colSpan = row.cells.length;
    cell.innerHTML = stepPanel(lookup.get(row.dataset.id), base);
    row.after(panel);
  };
  $('#search').value=keyword;
  $('#search').oninput=e=>{ keyword=e.target.value; render(); };
  main.querySelectorAll('[data-filter]').forEach(el=>el.onclick=()=>change(filter===el.dataset.filter?'':el.dataset.filter));
  main.querySelectorAll('[data-sort]').forEach(el=>el.onclick=()=>{
    direction=sort===el.dataset.sort ? -direction : 1;
    sort=el.dataset.sort;
    render();
  });
  function render() {
    const q=keyword.trim().toLowerCase();
    const rows=b.missions.filter(m=>(!filter || filter===m.status) && matches(b,m,q));
    const value=m=>sort==='status' ? keys.indexOf(m.status) :
      sort==='pct' ? (m.total ? m.missing/m.total : 0) : m[sort] ?? m.displayOrder;
    if (sort) rows.sort((a,z)=>direction*(value(a)-value(z)));
    main.querySelectorAll('[data-sort]').forEach(el=>{
      el.textContent=columns[el.dataset.sort]+(sort===el.dataset.sort?(direction===1?' ↑':' ↓'):'');
    });
    main.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',filter===el.dataset.filter));
    $('#count').textContent=tr('符合 '+rows.length+' 筆，共 '+b.count+' 筆',rows.length+' of '+b.count+' missions');
    $('tbody').innerHTML=rows.map(m=>{
      const known=m.status && m.status!=='DEAD';
      const pct=known && m.total && m.missing!=null ? Math.round(m.missing/m.total*100)+'%' : '—';
      const badge=m.picture ? `<img loading="lazy" width="42" height="42" alt="" src="${escape(badgeUrl(m.picture, 96))}">` : '';
      const title = escape(m.name);
      const expandable = m.steps?.length > 0;
      const warning = m.status && m.status !== 'OK' && m.status !== 'DEAD';
      return `<tr id="m-${m.id}" data-id="${m.id}">${available?'<td class="pos">'+(m.number??'—')+'</td>':''}
        <td class="thumb">${badge}</td><td class="name">
        ${expandable ? `<button class="expand" aria-expanded="false">${title}</button>` : title}
        ${m.location ? '<div class="mobile-place meta">'+escape(m.location)+'</div>' : ''}
        <div class="ops">${operationSummary(m,base)}</div>
        ${warning ? '<div class="warning">'+healthText(m)+'</div>' : ''}</td>
        ${places ? '<td class="place">'+escape(m.location ?? '')+'</td>' : ''}
        ${available?`<td class="health">${dot(m.status,labels()[m.status]??tr('未知','Unknown'))}</td>
        <td class="metric">${known?m.missing??'—':'—'}</td><td class="metric">${known?m.total??'—':'—'}</td><td class="metric">${pct}</td>`:''}</tr>`;
    }).join('');
  }
  render();
}

let revision=0;
async function draw(navigate=false) {
  const current=++revision;
  const [, , id, page, mission]=location.hash.split('/');
  const dark=root.dataset.theme==='dark';
  root.lang=tr('zh-TW','en');
  document.body.classList.toggle('detail',!!id);
  $('#back').hidden=!id;
  $('#back').ariaLabel=tr('返回作品集','Back to gallery');
  $('#find').hidden=!!id;
  $('#find').ariaLabel=tr('搜尋','Search');
  $('#lang').textContent=tr('EN','繁中');
  $('#theme').ariaLabel=dark?tr('淺色模式','Light mode'):tr('深色模式','Dark mode');
  query.placeholder=tr('搜尋作品、任務或地區','Search works, missions or regions');
  query.ariaLabel=query.placeholder;
  query.hidden=!!id || $('#find').ariaExpanded!=='true';
  if (navigate) {
    keyword=filter=sort='';
    main.replaceChildren();
    window.scrollTo(0,0);
  }
  try {
    if (id) {
      const banner=await get(id);
      if (current!==revision) return;
      document.title=banner.name;
      report(banner,page,mission);
      if (page==='mission' && mission && navigate) {
        const row=document.getElementById('m-'+mission);
        row?.scrollIntoView({block:'center'});
        row?.classList.add('target');
      }
    } else {
      const entries=await catalog();
      const banners=await Promise.all(entries.map(entry=>get(entry.id).catch(()=>({...entry,error:true}))));
      if (current!==revision) return;
      document.title='Ingress · Banner';
      query.oninput=()=>gallery(banners);
      gallery(banners);
    }
  } catch (error) {
    if (current===revision) main.textContent=tr('無法載入作品，請確認網址或重新整理。','Unable to load. Check the URL or refresh.');
    console.error(error);
  }
}
function save(key,value) {
  try { localStorage.setItem(key,value); } catch {}
}
$('#find').onclick=()=>{
  query.hidden=!query.hidden;
  $('#find').ariaExpanded=String(!query.hidden);
  if (query.hidden) { query.value=''; query.oninput?.(); }
  else query.focus();
};
$('#lang').onclick=()=>{ en=!en; save('lang',tr('zh','en')); draw(); };
$('#theme').onclick=()=>{
  root.dataset.theme=root.dataset.theme==='dark'?'light':'dark';
  save('theme',root.dataset.theme);
  $('#theme').ariaLabel=root.dataset.theme==='dark'?tr('淺色模式','Light mode'):tr('深色模式','Dark mode');
};
window.addEventListener('hashchange',()=>draw(true));
draw(true);
