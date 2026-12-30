const PASS_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'src'];

const $ = (id) => document.getElementById(id);

function readParams() {
  return new URLSearchParams(location.search);
}

function appendPassThrough(rawUrl, sp) {
  if (!rawUrl) return '';
  try {
    const u = new URL(rawUrl, location.href);
    for (const k of PASS_KEYS) {
      const v = sp.get(k);
      if (v && !u.searchParams.has(k)) u.searchParams.set(k, v);
    }
    return rawUrl.startsWith('./') || rawUrl.startsWith('/') ? u.pathname + u.search + u.hash : u.toString();
  } catch {
    return rawUrl;
  }
}

function updateQuery(cat, q) {
  const sp = readParams();
  if (cat && cat !== 'all') sp.set('cat', cat);
  else sp.delete('cat');
  if (q) sp.set('q', q);
  else sp.delete('q');
  const qs = sp.toString();
  history.replaceState(null, '', qs ? `${location.pathname}?${qs}` : location.pathname);
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const state = {
  catalog: null,
  cat: 'all',
  q: '',
};

function renderTabs() {
  const tabsEl = $('catTabs');
  tabsEl.replaceChildren();
  const tools = state.catalog.tools || [];
  for (const cat of state.catalog.categories || []) {
    const count = cat.id === 'all' ? tools.length : tools.filter((t) => t.category === cat.id).length;
    const btn = el('button', `tab${state.cat === cat.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.role = 'tab';
    btn.setAttribute('aria-selected', String(state.cat === cat.id));
    btn.append(document.createTextNode(cat.label), el('span', 'cnt', String(count)));
    btn.addEventListener('click', () => {
      state.cat = cat.id;
      updateQuery(state.cat, state.q);
      renderTabs();
      renderCards();
    });
    tabsEl.append(btn);
  }
}

function renderCards() {
  const sp = readParams();
  const grid = $('cardGrid');
  grid.replaceChildren();
  const q = state.q.trim().toLowerCase();
  const tools = (state.catalog.tools || []).filter((t) => {
    if (state.cat !== 'all' && t.category !== state.cat) return false;
    if (!q) return true;
    const hay = [t.title, t.summary, t.categoryLabel, t.target, ...(t.tags || [])].join(' ').toLowerCase();
    return hay.includes(q);
  });

  const liveCount = tools.filter((t) => t.status === 'live').length;
  $('resultMeta').textContent = `표시 ${tools.length}개 · 바로 진단 가능 ${liveCount}개`;
  $('emptyState').hidden = tools.length > 0;

  for (const t of tools) {
    const isLive = t.status === 'live' && Boolean(t.url);
    const card = el('article', `card ${isLive ? 'live' : 'soon'}`);

    const top = el('div', 'card-top');
    top.append(
      el('span', 'cat-pill', t.categoryLabel || t.category),
      el('span', `status-badge ${isLive ? 'live' : 'soon'}`, isLive ? '바로 가능' : '검수 중 · 곧 공개')
    );

    const h2 = el('h2', '', t.title);
    const desc = el('p', 'desc', t.summary);
    const info = el('div', 'info', `${t.duration || ''} · ${t.target || ''}`);

    const tags = el('div', 'tags');
    for (const tag of (t.tags || []).slice(0, 5)) {
      tags.append(el('span', '', `#${tag}`));
    }

    let action;
    if (isLive) {
      action = el('a', 'btn dark', '진단 시작하기 →');
      action.href = appendPassThrough(t.url, sp);
      if (/^https?:\/\//.test(t.url)) {
        action.target = '_blank';
        action.rel = 'noopener';
      }
    } else {
      action = el('span', 'btn disabled', '공개 준비 중');
    }

    card.append(top, h2, desc, info, tags, action);
    grid.append(card);
  }
}

async function init() {
  const sp = readParams();
  const res = await fetch('./catalog.json');
  state.catalog = await res.json();

  if (state.catalog.title) $('hubTitle').textContent = state.catalog.title;
  if (state.catalog.subtitle) $('hubSubtitle').textContent = state.catalog.subtitle;
  if (state.catalog.consultUrl) $('hubConsultBtn').href = state.catalog.consultUrl;

  const validCats = new Set((state.catalog.categories || []).map((c) => c.id));
  const reqCat = sp.get('cat') || 'all';
  state.cat = validCats.has(reqCat) ? reqCat : 'all';
  state.q = sp.get('q') || '';
  $('searchInput').value = state.q;

  $('searchInput').addEventListener('input', (ev) => {
    state.q = ev.target.value;
    updateQuery(state.cat, state.q);
    renderCards();
  });

  renderTabs();
  renderCards();
}

init().catch((err) => {
  console.error(err);
  $('emptyState').hidden = false;
  $('emptyState').textContent = '진단 목록을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';
});
