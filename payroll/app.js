import { diagnose, won, allVerified, withholdingCard, reserveCard, reserveCopy, dateKo } from './calc.mjs';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// UTM: 주소창에서 읽고 기본 캠페인은 trend_0101. 개인정보는 주소에 싣지 않는다.
const q = new URLSearchParams(location.search);
const topicReserve = q.get('topic') === 'reserve';
const utm = {
  utm_source: q.get('utm_source') || 'direct',
  utm_medium: q.get('utm_medium') || 'none',
  utm_campaign: q.get('utm_campaign') || (topicReserve ? 'trend_1223' : 'trend_0101'),
};

const STATIC_CFG = {
  payTest: false,
  providers: [],
  bookingUrl: '',
  daponUrl: 'https://dapon.co.kr/?utm_source=payroll_check&utm_medium=referral&utm_campaign=trend_0101',
  planId: 'exec_rule_review_test',
  leadEndpoint: 'https://script.google.com/macros/s/AKfycbxsInk81t_-05XXE_EU6Noov2-Bhu5xL1cE7k0zwdkxBQkB7IjAwkg59xiFBxf20Vhj/exec',
  staticMode: true,
};

async function loadConfig() {
  try {
    const r = await fetch('./api/config');
    if (!r.ok) return { ...STATIC_CFG };
    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return { ...STATIC_CFG };
    const d = await r.json();
    return { ...STATIC_CFG, leadEndpoint: '', ...d, staticMode: false };
  } catch {
    return { ...STATIC_CFG };
  }
}

const SIGNAL_LABEL = { green: '초록', yellow: '노랑', red: '빨강', gray: '확인 중' };
const CELL_TITLE = { minwage: '2027년 인건비 증가 (최저임금 영향분)', severance: '적립 상태', execRule: '임원 보수·퇴직 규정' };

const [legal, cfg, site, withholding, bill] = await Promise.all([
  fetch('./config/legal.json').then((r) => r.json()),
  fetch('./config/diagnosis.json').then((r) => r.json()),
  loadConfig(),
  fetch('./config/withholding.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
  fetch('./config/bill.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
]);

const track = (name) => {
  if (site.staticMode) return;
  fetch('./api/event', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, utm }), keepalive: true,
  }).catch(() => {});
};

// 개정안(의안 2224028)은 status === 'pending' 이고, ?topic=reserve 유입이거나 show_on_default !== false 일 때만 노출
const billPending = bill?.status === 'pending';
const reserveEntry = billPending && (topicReserve || utm.utm_campaign === 'trend_1223');
const showBill = billPending && (reserveEntry || bill?.show_on_default !== false);
const billLink = () => {
  const a = el('a', '', `의안번호 ${bill.bill_no}`);
  a.href = bill.url; a.target = '_blank'; a.rel = 'noopener';
  return a;
};
if (showBill) {
  $('#faq-bill').hidden = false;
  $('#bill-basis').append(`개정안(현행법 아님, 국회 심사 전): ${bill.title} · `, billLink(), ` · ${bill.source} · 확인일 ${bill.checked_at}`);
  $('#bill-basis').hidden = false;
}
if (reserveEntry) {
  document.title = '퇴직급여 사외적립, 우리 회사는 몇 년부터? | 스트럭쳐디자인';
  $('#hero-eyebrow').textContent = '직원 10~99명 법인 대표를 위한 점검';
  $('#hero-title').replaceChildren('퇴직급여 사외적립,', el('br'), '우리 회사는 몇 년부터?');
  $('#hero-sub').textContent = '6문항으로 적용 예정 연도와 1년치 금액을 봅니다. 가입 없음';
  $('#start-btn').textContent = '우리 회사 연도 확인하기';
  $('#hero-fine').textContent = `개정안 기준 · 국회 심사 전 · 확인일 ${bill.checked_at}`;
  $('#why-title').textContent = '회사 규모에 따라 시작 연도가 다릅니다';
  $('#why-sub').textContent = '개정안에 적힌 적용 예정일입니다. 국회 심사 전이며 바뀔 수 있습니다.';
  $('#why-cards').replaceChildren(...bill.phases.map((p, i) => {
    const upper = bill.phases[i - 1]?.min;
    const size = !upper ? `${p.min}명 이상` : p.min > 1 ? `${p.min}~${upper - 1}명` : `${upper}명 미만`;
    const card = el('article', 'card');
    card.append(el('h3', '', `${p.from.slice(0, 4)}년`), el('p', '', `상시근로자 ${size} · ${dateKo(p.from)}부터`));
    return card;
  }));
}

// 기준일·근거 표기
$$('[data-checked-at]').forEach((n) => { n.textContent = legal.checked_at || '확인 필요'; });
$$('[data-legal]').forEach((n) => {
  const x = legal[n.dataset.legal];
  n.textContent = x ? `${x.source}${x.verified ? '' : ' (조문 확인 필요)'}` : '확인 필요';
});
const basis = $('#basis-list');
for (const [k, v] of Object.entries(legal)) {
  if (k.startsWith('_') || !v || typeof v !== 'object') continue;
  const val = v.value ?? v.text ?? null;
  basis.append(el('li', '', `${v.source} — ${val === null ? '확인 필요' : val}${v.verified ? '' : ' · 미확인'}`));
}
const whBasis = $('#withholding-basis-list');
if (withholding?.items?.length) {
  for (const item of withholding.items) {
    const dateLabel = item.verified && item.date_text ? item.date_text : '국세청 원문 확인 필요';
    whBasis.append(el('li', '', `${item.step}: ${dateLabel} · 출처: ${item.source}`));
  }
}
if (!allVerified(legal)) $('#trial-band').hidden = false;

// 선택지 구간 채우기
for (const [name, bands] of [['wage', cfg.wage_bands], ['tenure', cfg.tenure_bands]]) {
  const box = $(`.choices[data-name="${name}"]`);
  for (const [v, b] of Object.entries(bands)) { const btn = el('button', '', b.label); btn.type = 'button'; btn.dataset.v = v; box.append(btn); }
}

// 링크
const booking = $('#booking-btn');
if (site.bookingUrl) {
  const u = new URL(site.bookingUrl);
  Object.entries(utm).forEach(([k, v]) => u.searchParams.set(k, v));
  booking.href = u.toString();
  booking.target = '_blank';
} else {
  booking.href = '#s5';
}
if (reserveEntry) booking.textContent = '우리 회사 퇴직급여 준비 30분 점검 신청';
booking.addEventListener('click', (e) => {
  track('cta_booking_click');
  if (!site.bookingUrl) { e.preventDefault(); openGate(true); } // 예약 주소가 없으면 페이지 안에서 신청
});
const dapon = new URL(site.daponUrl);
dapon.searchParams.set('utm_campaign', utm.utm_campaign);
$('#dapon-link').href = dapon.toString();
$('#dapon-link').addEventListener('click', () => track('cta_dapon_click'));

track('diag_view');

// ── 진단 단계 ──
const answers = {};
let step = 1;
let started = false;
const show = (id) => { const s = $(id); s.hidden = false; s.scrollIntoView({ behavior: 'smooth' }); };

function render() {
  $$('.q').forEach((f) => { f.hidden = Number(f.dataset.step) !== step; });
  $('#step-no').textContent = step;
  $('#bar').style.width = `${(step / 6) * 100}%`;
  $('#back-btn').disabled = step === 1;
  $('#next-btn').textContent = step === 6 ? '결과 보기' : '다음';
}

function validStep() {
  const form = $('#diag-form');
  const setErr = (k, m) => { const e = $(`[data-err="${k}"]`); if (e) e.textContent = m; };
  if (step === 1) {
    const n = Number(form.employees.value);
    if (!Number.isInteger(n) || n < 1 || n > 300) { setErr('employees', '1~300 사이 정수로 넣어 주세요'); return false; }
    setErr('employees', ''); answers.employees = n;
  } else if (step === 4) {
    const n = Number(form.nearMin.value);
    if (!Number.isInteger(n) || n < 0 || n > answers.employees) { setErr('nearMin', `0~${answers.employees} 사이 정수로 넣어 주세요 (직원 수 이하)`); return false; }
    setErr('nearMin', ''); answers.nearMin = n;
  } else {
    const name = ['', '', 'wage', 'tenure', '', 'pension', 'execRule'][step];
    if (!answers[name]) return false;
  }
  return true;
}

function startDiag() {
  show('#s3'); render();
  $('#sticky-btn').textContent = '1분 점검';
}
$('#start-btn').addEventListener('click', startDiag);
$('#sticky-btn').addEventListener('click', () => ($('#s4').hidden ? startDiag() : booking.click()));

$$('.choices').forEach((box) => box.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-v]');
  if (!b) return;
  answers[box.dataset.name] = b.dataset.v;
  box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  next();
}));
$('#diag-form').addEventListener('submit', (e) => { e.preventDefault(); next(); });
$('#next-btn').addEventListener('click', next);
$('#back-btn').addEventListener('click', () => { if (step > 1) { step -= 1; render(); } });

function next() {
  if (!validStep()) return;
  if (!started) { started = true; track('diag_start'); }
  if (step < 6) { step += 1; render(); return; }
  showResult();
}

// ── 결과: 회사용 원천징수·연말정산 실무 순서 카드 (비점수) ──
function renderWithholding() {
  const host = $('#withholding-top');
  host.replaceChildren();
  const card = withholdingCard(answers, withholding);
  if (!card) return;
  const box = el('article', 'cell withholding');
  const title = el('h3', '', '2027 연초 회사 원천징수·연말정산 실무 순서');
  title.append(el('span', 'badge neutral', '실무 순서'));
  box.append(title);
  box.append(el('p', 'why', '점수(신호등)에는 반영되지 않으며, 1~3월 회사가 챙길 순서를 출처와 함께 정리했습니다.'));
  const list = el('ol', 'wh-list');
  for (const item of card.items) {
    const li = el('li', 'wh-item');
    const head = el('div', 'wh-head');
    head.append(el('strong', '', item.step), el('span', item.verified ? 'wh-date ok-date' : 'wh-date pending-date', item.date));
    li.append(head, el('p', 'wh-action', item.action));
    const src = el('p', 'fine wh-src', '출처: ');
    const link = el('a', '', item.source);
    link.href = item.url; link.target = '_blank'; link.rel = 'noopener';
    src.append(link);
    li.append(src);
    list.append(li);
  }
  box.append(list);
  if (card.hints.length) {
    const hintsBox = el('div', 'wh-hints');
    hintsBox.append(el('p', 'todo', '입력하신 회사 기준 맞춤 확인'));
    const ul = el('ul');
    for (const h of card.hints) ul.append(el('li', '', h));
    hintsBox.append(ul);
    box.append(hintsBox);
  }
  box.append(el('p', 'fine', `확인일 ${card.checkedAt} · 국세청 원문 확인 전 일정은 '국세청 원문 확인 필요'로 표기합니다.`));
  host.append(box);
}

// ── 결과: 사외적립 카드 (개정안 · showBill 일 때만) ──
function renderReserve() {
  $('#reserve-top').replaceChildren();
  $('#reserve-bottom').replaceChildren();
  if (!showBill) return;
  const box = el('article', 'cell reserve');
  const title = el('h3', '', '퇴직급여 사외적립 준비');
  title.append(el('span', 'badge', '개정안'));
  box.append(title);
  const card = reserveCard(answers, bill, cfg);
  if (!card) {
    box.append(el('p', 'when', '확인 필요'), el('p', 'why', '개정안 내용을 다시 확인하고 있어 연도와 금액을 표시하지 않습니다.'));
  } else {
    const t = reserveCopy(card, answers, result.cells.severance.amount);
    box.append(el('p', 'when', t.when), el('p', 'amt', t.amount), el('p', 'why', `${t.monthly} · ${t.why}`));
    if (t.accrued) box.append(el('p', 'why', t.accrued));
    if (t.edge) box.append(el('p', 'why', t.edge));
    box.append(el('p', 'todo', t.todo));
    const notice = el('p', 'notice', '개정안 기준, 국회 심사 전이며 바뀔 수 있습니다. 금액은 어림값입니다. ');
    notice.append(billLink(), ` · 확인일 ${bill.checked_at}`);
    const more = el('details');
    more.append(el('summary', '', '금액은 어떻게 계산했나요?'),
      el('p', '', '직원 수 × 월급 구간 대표값입니다. 현행 근로자퇴직급여 보장법 제20조제1항의 "연간 임금총액의 12분의 1 이상"을 빌려 어림했습니다. 상여·수당은 빠져 있고, 1년 미만이거나 주 15시간 미만인 직원도 포함돼 실제와 다를 수 있습니다.'));
    box.append(notice, more);
  }
  $(reserveEntry ? '#reserve-top' : '#reserve-bottom').append(box);
}

let result;
function showResult() {
  result = diagnose(answers, legal, cfg);
  const cells = $('#cells');
  cells.replaceChildren();
  for (const [k, c] of Object.entries(result.cells)) {
    const box = el('article', `cell ${c.signal}`);
    box.append(el('h3', '', CELL_TITLE[k]));
    box.append(el('p', 'sig', SIGNAL_LABEL[c.signal]));
    if (k !== 'execRule') box.append(el('p', 'amt', won(c.amount)));
    box.append(el('p', 'why', c.note));
    box.append(el('p', 'todo', `1월에 확인할 일: ${c.todo}`));
    cells.append(box);
  }
  renderWithholding();
  renderReserve();
  $('#exec-note').hidden = answers.execRule !== 'none';
  // 빨강·노랑이 있거나 사외적립 유입이면 상담 버튼을 위로
  const consultFirst = result.anyRisk || reserveEntry;
  const actions = $('.actions');
  $(consultFirst ? '#cta-top' : '#cta-bottom').append(actions);
  actions.prepend(consultFirst ? booking : $('#report-btn'));
  show('#s4');
  $('#sticky-btn').textContent = '30분 무료 점검 신청';
  track('diag_complete');
  if (site.payTest) setupPayTest();
}

$('#report-btn').addEventListener('click', () => openGate(false));

// ── 이메일 게이트 ──
const leadForm = $('#lead-form');
let submitted = null; // null | 'checklist' | 'consult'
const setInputs = (disabled) => leadForm.querySelectorAll('input').forEach((i) => { i.disabled = disabled; });

function syncConsult() {
  const on = leadForm.wants_consult.checked;
  $('#phone-label').textContent = on ? '연락처 (필수)' : '연락처 (선택)';
  $('#lead-submit').textContent = on ? '30분 점검 신청하고 체크리스트 보기' : '체크리스트 보기';
}
leadForm.wants_consult.addEventListener('change', syncConsult);

function openGate(consult) {
  if (consult && submitted !== 'consult') {
    if (submitted) { // 체크리스트만 받은 뒤 점검을 추가로 신청하는 경우 폼을 다시 연다
      setInputs(false); $('#lead-submit').disabled = false; $('#lead-ok').hidden = true;
    }
    leadForm.wants_consult.checked = true;
    syncConsult();
  }
  show('#s5');
  setTimeout(() => { if (!leadForm.email.disabled) leadForm.email.focus({ preventScroll: true }); }, 300);
}

function showChecklist() {
  const items = reserveEntry && Array.isArray(cfg.checklist_reserve) ? cfg.checklist_reserve : cfg.checklist;
  $('#checklist-title').textContent = reserveEntry ? '퇴직급여 사외적립 준비 체크리스트' : '2027 연초 인건비·원천징수 실무 체크리스트';
  $('#checklist-note').textContent = reserveEntry
    ? '개정안 관련 내용은 국회 심사 전이며 바뀔 수 있습니다.'
    : '세부 일괄제공 기한은 국세청 홈택스 원문 공지를 함께 확인하세요.';
  $('#checklist-items').replaceChildren(...items.map((t) => el('li', '', t)));
  $('#checklist').hidden = false;
}

leadForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const err = $('#lead-err');
  err.textContent = '';
  if (!result) { err.textContent = '먼저 점검을 끝내 주세요'; return; }
  if (!f.agree_privacy.checked) { err.textContent = '필수 동의에 체크해 주세요'; return; }
  if (!f.email.checkValidity() || !f.email.value) { err.textContent = '이메일 형식을 확인해 주세요'; return; }
  const consult = f.wants_consult.checked;
  if (consult && !f.phone.value.trim()) { err.textContent = '30분 점검을 신청하시려면 연락처를 넣어 주세요'; f.phone.focus(); return; }
  const btn = $('#lead-submit');
  btn.disabled = true;
  const sigLabels = { green: '초록', yellow: '노랑', red: '빨강', gray: '확인중' };
  const resultSummary = `최저임금 ${sigLabels[result.cells.minwage.signal] || result.cells.minwage.signal} / 적립 ${sigLabels[result.cells.severance.signal] || result.cells.severance.signal} / 임원규정 ${sigLabels[result.cells.execRule.signal] || result.cells.execRule.signal}`;
  try {
    let r;
    let okBody = true;
    if (site.staticMode) {
      r = await fetch(site.leadEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          type: 'lead',
          submission_id: crypto.randomUUID(),
          tool_id: 'payroll-check',
          tool_name: '2027 연초 인건비·원천징수 1분 점검',
          category: '급여·인건비',
          email: f.email.value.trim(),
          name: f.name.value.trim(),
          company: f.company.value.trim(),
          phone: f.phone.value.trim(),
          website: f.website.value,
          agree_privacy: true,
          agree_marketing: f.agree_marketing.checked,
          wants_consult: consult,
          answers,
          signals: result.signals,
          result_summary: resultSummary,
          ...utm,
          page: location.href.split('?')[0],
        }),
        redirect: 'follow',
      });
      const data = await r.json().catch(() => null);
      okBody = Boolean(data && data.ok === true);
      if (data && data.reason === 'too_many') r = { ok: false, status: 429 };
    } else {
      r = await fetch('./api/lead', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: f.email.value, name: f.name.value, company: f.company.value, phone: f.phone.value, website: f.website.value,
          agree_privacy: f.agree_privacy.checked, agree_marketing: f.agree_marketing.checked, wants_consult: consult,
          answers, signals: result.signals, utm, page: location.pathname,
        }),
      });
    }
    if (r.ok && okBody) {
      submitted = consult ? 'consult' : 'checklist';
      const ok = $('#lead-ok');
      ok.textContent = consult
        ? '30분 점검 신청이 접수됐습니다. 남겨 주신 연락처로 연락드립니다. 체크리스트는 아래에서 바로 확인하세요. (빠른 문의: 010-4316-9780, 010-2314-6064 / lucaskim72@gmail.com)'
        : '접수됐습니다. 체크리스트를 아래에서 바로 확인하세요. (문의: 010-4316-9780, 010-2314-6064 / lucaskim72@gmail.com)';
      ok.hidden = false;
      setInputs(true);
      showChecklist();
    }
    else if (r.status === 429) err.textContent = '오늘은 신청 횟수를 넘었습니다. 내일 다시 시도해 주세요';
    else err.textContent = '입력값을 확인해 주세요. (빠른 문의: 010-4316-9780, 010-2314-6064 / lucaskim72@gmail.com)';
  } catch { err.textContent = '잠시 후 다시 시도해 주세요. (빠른 문의: 010-4316-9780, 010-2314-6064 / lucaskim72@gmail.com)'; }
  finally { btn.disabled = submitted !== null && f.email.disabled; }
});

// ── 시험 결제 (PAY_TEST=on 일 때만) ──
const PROVIDER_LABEL = { mock: '모의 결제', toss: '토스페이먼츠 (테스트)', stripe: 'Stripe (테스트)', polar: 'Polar (샌드박스)', payple: '페이플 (테스트 · 스텁)' };
function setupPayTest() {
  const box = $('#pay-buttons');
  if (box.childElementCount) return;
  $('#paytest').hidden = false;
  for (const p of site.providers) {
    const b = el('button', 'btn ghost', PROVIDER_LABEL[p] || p);
    b.type = 'button';
    b.addEventListener('click', () => startPay(p));
    box.append(b);
  }
}

async function startPay(provider) {
  const msg = $('#pay-msg');
  track('pay_test_click');
  const r = await fetch('/api/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, planId: site.planId }),
  });
  const d = await r.json();
  if (!r.ok) { msg.textContent = `시작 실패: ${d.error}`; return; }
  if (d.kind === 'mock') {
    const c = await fetch('/api/pay/mock/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: d.orderId }) });
    const s = await (await fetch('/api/pay/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId: d.orderId }) })).json();
    msg.textContent = c.ok && s.status === 'paid' ? `모의 결제 완료 (서버 확인 · ${s.amount.toLocaleString('ko-KR')} ${s.currency})` : '모의 결제 실패';
  } else if (d.kind === 'toss') {
    await loadScript('https://js.tosspayments.com/v2/standard');
    const tp = window.TossPayments(d.clientKey);
    const payment = tp.payment({ customerKey: window.TossPayments.ANONYMOUS });
    await payment.requestPayment({
      method: 'CARD', amount: { currency: 'KRW', value: d.amount }, orderId: d.orderId, orderName: d.orderName,
      successUrl: d.successUrl, failUrl: d.failUrl,
    });
  } else if (d.kind === 'redirect') {
    location.href = d.url;
  } else {
    msg.textContent = d.note || '아직 연결되지 않은 결제사입니다';
  }
}

function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
}
