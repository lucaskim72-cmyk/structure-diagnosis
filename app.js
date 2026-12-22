import { diagnose, allVerified, formatLawRefs } from './calc.mjs';

const $ = (id) => document.getElementById(id);

function readUtm(defaultCampaign = 'trend_1221') {
  const sp = new URLSearchParams(location.search);
  return {
    utm_source: sp.get('utm_source') || '',
    utm_medium: sp.get('utm_medium') || '',
    utm_campaign: sp.get('utm_campaign') || defaultCampaign,
    utm_content: sp.get('utm_content') || '',
  };
}

async function postJson(url, body) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

const STATIC_CFG = {
  consultUrl: 'https://forms.gle/KujbTks8AMexGHqx5',
  daponUrl: 'https://dapon.co.kr/?utm_source=succession_dividend&utm_medium=referral&utm_campaign=yt_structure',
  payTest: false,
  providers: [],
  utmCampaignDefault: 'yt_structure',
  staticMode: true,
};

async function loadConfig() {
  try {
    const r = await fetch('./api/config');
    if (!r.ok) return { ...STATIC_CFG };
    const ct = r.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return { ...STATIC_CFG };
    const d = await r.json();
    return { ...STATIC_CFG, ...d, staticMode: false };
  } catch {
    return { ...STATIC_CFG };
  }
}

const [cfg, legal, diagCfg] = await Promise.all([
  loadConfig(),
  fetch('./config/legal.json').then((r) => r.json()),
  fetch('./config/diagnosis.json').then((r) => r.json()),
]);

const utm = readUtm(cfg.utmCampaignDefault || 'trend_1221');
const sendEvent = (name) => {
  if (cfg.staticMode) return;
  postJson('./api/event', { name, utm, page: location.pathname }).catch(() => {});
};

// 시험판 배너 제어
if (allVerified(legal)) {
  $('trialBand').hidden = true;
}

// 상담 및 보조 링크 설정
$('consultBtn').href = cfg.consultUrl || 'https://forms.gle/KujbTks8AMexGHqx5';
$('daponFooterLink').href = cfg.daponUrl;
$('daponReportLink').href = cfg.daponUrl;

// 법령 근거 섹션 렌더링
function renderLegalSection() {
  const verified = allVerified(legal);
  $('legalMeta').textContent = verified
    ? `최종 현행 법령 확인일: ${legal.checked_at} (법제처 국가법령정보센터 기준)`
    : '최종 확인일: 확인 필요 (현행 법령 원문 대조 전 · 공개 배포 금지)';
  const list = $('legalList');
  list.replaceChildren();
  for (const item of Object.values(legal.items || {})) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = item.url || 'https://www.law.go.kr';
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = item.law;
    const tag = el(
      'span',
      item.verified ? 'tag-verified' : 'tag-unverified',
      item.verified ? '[원문 확인]' : '[확인 필요]'
    );
    const desc = el('div', 'fine', `확인 항목: ${item.check_target}`);
    li.append(a, tag, desc);
    list.append(li);
  }
}
renderLegalSection();

// 15문항 진행 상태
const answers = {};
let cur = 0;
let startedEventSent = false;
let lastResult = null;
let autoTimer = null;

function openQuiz() {
  $('quizSection').hidden = false;
  $('resultSection').hidden = true;
  renderQuestion();
  $('quizSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderQuestion() {
  const qs = diagCfg.questions;
  const q = qs[cur];
  $('qCount').textContent = `${cur + 1} / ${qs.length}`;
  $('qCat').textContent = q.cat;
  $('qBar').style.width = `${Math.round(((cur + 1) / qs.length) * 100)}%`;
  $('qTitle').textContent = q.title;
  $('qHelp').textContent = q.help;
  $('qLaw').textContent = `근거: ${formatLawRefs(q.lawKeys, legal)}`;

  const box = $('qOpts');
  box.replaceChildren();
  for (const opt of q.options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = opt.label;
    if (answers[q.id] === opt.key) btn.classList.add('on');
    btn.addEventListener('click', () => {
      if (!startedEventSent) {
        startedEventSent = true;
        sendEvent('diag_start');
      }
      answers[q.id] = opt.key;
      renderQuestion();
      clearTimeout(autoTimer);
      if (cur < qs.length - 1) {
        autoTimer = setTimeout(() => {
          cur += 1;
          renderQuestion();
        }, 220);
      }
    });
    box.append(btn);
  }

  $('prevBtn').hidden = cur === 0;
  $('nextBtn').disabled = !answers[q.id];
  $('nextBtn').textContent = cur === qs.length - 1 ? '신호등 결과 보기' : '다음';
}

function renderResult() {
  lastResult = diagnose(answers, legal, diagCfg);
  const cellsBox = $('signalCells');
  cellsBox.replaceChildren();

  for (const cell of [lastResult.cells.succession, lastResult.cells.dividend, lastResult.cells.inheritance]) {
    const card = el('article', `cell ${cell.signal}`);
    const top = el('div', 'cell-top');
    top.append(el('h3', '', cell.title), el('span', 'cell-sig', diagCfg.signal_labels[cell.signal]));
    const sub = el('p', 'cell-sub', cell.subtitle);
    const why = el('p', 'cell-why', cell.why);
    const todo = el('p', 'cell-todo', `오너가 연말에 확인할 일: ${cell.todo}`);
    card.append(top, sub, why, todo);
    cellsBox.append(card);
  }

  $('cntOk').textContent = String(lastResult.counts.ok);
  $('cntWarn').textContent = String(lastResult.counts.warn);
  $('cntBad').textContent = String(lastResult.counts.bad);

  // 위험/확인 구간 1칸 이상이면 상담 CTA가 최상단
  const actions = $('resultActions');
  if (lastResult.anyRisk) {
    actions.prepend($('consultBtn'));
  }

  $('quizSection').hidden = true;
  $('resultSection').hidden = false;
  $('gateBox').hidden = true;
  $('detailReport').hidden = true;

  // 모바일 하단 고정 바를 상담 예약 버튼으로 전환
  $('stickyBtn').textContent = '30분 무료 점검 예약';
  $('stickyBtn').dataset.mode = 'consult';

  sendEvent('diag_complete');
  if (cfg.staticMode) {
    $('openGateBtn').hidden = true;
    unlockDetailReport('static');
  }
  $('resultSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderItemList(containerId, items, emptyText) {
  const box = $(containerId);
  box.replaceChildren();
  if (!items.length) {
    box.append(el('p', 'fine', emptyText));
    return;
  }
  const pillMap = { ok: ['pill-ok', '충족'], warn: ['pill-warn', '확인·시간 필요'], bad: ['pill-bad', '시급'] };
  for (const it of items) {
    const card = el('article', 'item-card');
    const h4 = document.createElement('h4');
    const [pCls, pTxt] = pillMap[it.status];
    h4.append(el('span', `pill ${pCls}`, pTxt), document.createTextNode(it.title));
    const ansP = document.createElement('p');
    const b = document.createElement('strong');
    b.textContent = '내 답변: ';
    ansP.append(b, document.createTextNode(it.answerLabel));
    const msgP = el('p', '', it.msg);
    const basis = el('div', 'basis', `근거: ${it.lawText}`);
    card.append(h4, ansP, msgP, basis);
    box.append(card);
  }
}

function unlockDetailReport(mode) {
  if (!lastResult) return;
  $('leadModeMsg').textContent =
    mode === 'static'
      ? '항목별 상세 리포트와 우선 검토 경로를 바로 확인하실 수 있습니다. 재무제표 기반 맞춤 검토가 필요하시면 위 "30분 무료 점검 받기"를 신청해 주세요.'
      : mode === 'sheet'
      ? '리포트 신청이 접수되었습니다. 아래 항목별 상세 리포트를 바로 확인하실 수 있습니다.'
      : '로컬 미리보기 모드로 저장되었습니다(LEAD_ENDPOINT 미연결 · 공개 배포 전). 아래 상세 리포트를 확인하실 수 있습니다.';
  renderItemList('listBad', lastResult.items.filter((x) => x.status === 'bad'), '해당 없음 — 지금 당장 막히는 항목이 없습니다.');
  renderItemList('listWarn', lastResult.items.filter((x) => x.status === 'warn'), '해당 없음');
  renderItemList('listOk', lastResult.items.filter((x) => x.status === 'ok'), '해당 없음');

  const pathBox = $('listPaths');
  pathBox.replaceChildren();
  for (const p of lastResult.paths) {
    const div = el('div', 'path-card');
    div.append(el('b', '', p.title), el('p', '', p.body), el('div', 'fine', `관련 조문: ${p.lawText}`));
    pathBox.append(div);
  }

  $('gateBox').hidden = true;
  $('detailReport').hidden = false;
  $('detailReport').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// 버튼 바인딩
$('startBtn').addEventListener('click', openQuiz);
$('stickyBtn').addEventListener('click', () => {
  if ($('stickyBtn').dataset.mode === 'consult') {
    sendEvent('cta_booking_click');
    window.open($('consultBtn').href, '_blank', 'noopener');
  } else {
    openQuiz();
  }
});

$('prevBtn').addEventListener('click', () => {
  clearTimeout(autoTimer);
  if (cur > 0) {
    cur -= 1;
    renderQuestion();
  }
});

$('nextBtn').addEventListener('click', () => {
  clearTimeout(autoTimer);
  const qs = diagCfg.questions;
  if (!answers[qs[cur].id]) return;
  if (cur < qs.length - 1) {
    cur += 1;
    renderQuestion();
  } else {
    renderResult();
  }
});

$('openGateBtn').addEventListener('click', () => {
  $('gateBox').hidden = false;
  $('gateBox').scrollIntoView({ behavior: 'smooth', block: 'start' });
  $('fEmail').focus();
});

$('consultBtn').addEventListener('click', () => sendEvent('cta_booking_click'));
$('daponFooterLink').addEventListener('click', () => sendEvent('cta_dapon_click'));
$('daponReportLink').addEventListener('click', () => sendEvent('cta_dapon_click'));
$('printBtn').addEventListener('click', () => window.print());
$('restartBtn').addEventListener('click', () => {
  for (const k of Object.keys(answers)) delete answers[k];
  cur = 0;
  lastResult = null;
  $('stickyBtn').textContent = '3분 무료 자가진단 시작';
  delete $('stickyBtn').dataset.mode;
  openQuiz();
});

$('leadForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  $('leadErr').textContent = '';
  const email = $('fEmail').value.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    $('leadErr').textContent = '올바른 이메일 주소를 입력해 주세요.';
    return;
  }
  if (!$('fAgreePrivacy').checked) {
    $('leadErr').textContent = '[필수] 개인정보 수집·이용에 동의해 주셔야 상세 리포트를 신청하실 수 있습니다.';
    return;
  }
  if (!lastResult) return;

  $('leadSubmitBtn').disabled = true;
  $('leadSubmitBtn').textContent = '처리 중…';
  try {
    const res = await postJson('/api/lead', {
      website: $('fWebsite').value,
      email,
      name: $('fName').value.trim(),
      company: $('fCompany').value.trim(),
      phone: $('fPhone').value.trim(),
      agree_privacy: $('fAgreePrivacy').checked,
      agree_marketing: $('fAgreeMarketing').checked,
      answers,
      signals: lastResult.signals,
      counts: lastResult.counts,
      utm,
      page: location.pathname,
    });
    if (!res.ok) {
      $('leadErr').textContent = res.status === 429 ? '잠시 후 다시 시도해 주세요(요청 횟수 제한).' : '입력값을 다시 확인해 주세요.';
      return;
    }
    unlockDetailReport(res.data.mode || 'local_preview');
  } finally {
    $('leadSubmitBtn').disabled = false;
    $('leadSubmitBtn').textContent = '상세 리포트 보기 및 신청';
  }
});

// ── 시험 결제 블록 (PAY_TEST=on 일 때만 노출) ──
function loadTossSdk() {
  return new Promise((resolve, reject) => {
    if (window.TossPayments) return resolve(window.TossPayments);
    const s = document.createElement('script');
    s.src = 'https://js.tosspayments.com/v2/standard';
    s.onload = () => resolve(window.TossPayments);
    s.onerror = () => reject(new Error('toss sdk load failed'));
    document.head.append(s);
  });
}

if (cfg.payTest && Array.isArray(cfg.providers) && cfg.providers.length) {
  $('payTestBox').hidden = false;
  const labels = {
    mock: '모의 결제 시험 (외부 키 없음)',
    toss: '토스페이먼츠 테스트 결제',
    stripe: 'Stripe 테스트 결제',
    polar: 'Polar 샌드박스 결제',
  };
  const btns = $('payButtons');
  for (const provider of cfg.providers) {
    const b = el('button', 'btn ghost', labels[provider] || `${provider} 테스트`);
    b.type = 'button';
    b.addEventListener('click', async () => {
      sendEvent('pay_test_click');
      $('payStatus').textContent = '서버에서 시험 주문 생성 중…';
      const co = await postJson('/api/checkout', { provider, planId: cfg.planId });
      if (!co.ok) {
        $('payStatus').textContent = `주문 생성 실패: ${co.data.error || co.status}`;
        return;
      }
      const d = co.data;
      if (d.kind === 'mock') {
        const done = await postJson('/api/pay/mock/complete', { orderId: d.orderId });
        const st = await postJson('/api/pay/status', { orderId: d.orderId });
        $('payStatus').textContent = done.ok
          ? `모의 결제 완료 · 서버 확인 상태: ${st.data.status} (${st.data.amount} ${st.data.currency})`
          : '모의 결제 처리 실패';
      } else if (d.kind === 'redirect' && d.url) {
        location.href = d.url;
      } else if (d.kind === 'toss') {
        try {
          const TossPayments = await loadTossSdk();
          const tp = TossPayments(d.clientKey);
          const payment = tp.payment({ customerKey: `guest_${d.orderId}` });
          await payment.requestPayment({
            method: 'CARD',
            amount: { currency: 'KRW', value: d.amount },
            orderId: d.orderId,
            orderName: d.orderName,
            successUrl: d.successUrl,
            failUrl: d.failUrl,
          });
        } catch (err) {
          $('payStatus').textContent = `토스 테스트 결제창 오류: ${err.message}`;
        }
      }
    });
    btns.append(b);
  }
}

// 초기 진입 이벤트
sendEvent('diag_view');
