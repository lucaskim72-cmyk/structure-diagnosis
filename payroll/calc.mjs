// 진단 계산 — 브라우저와 서버(리드 신호등 재계산)에서 공통 실행.
// 법령 숫자는 legal.json, 구간·기준은 diagnosis.json, 원천징수 일정은 withholding.json 에서 받는다.
const ok = (x) => x && x.verified === true && typeof x.value === 'number';
const SIGNAL_KO = { green: '초록', yellow: '노랑', red: '빨강', gray: '확인 중' };

export function legalReady(legal) {
  return ['min_wage_hourly_2026', 'min_wage_hourly_2027', 'monthly_hours', 'employer_social_rate']
    .every((k) => ok(legal?.[k]));
}

export function allVerified(legal) {
  return Object.entries(legal || {})
    .filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object')
    .every(([, v]) => v.verified === true) && !!legal.checked_at;
}

export function diagnose(a, legal, cfg) {
  const wage = cfg.wage_bands[a.wage].rep;
  const years = cfg.tenure_bands[a.tenure].rep;
  const annualPayroll = a.employees * wage * 12;

  // 칸 1 · 2027년 최저임금 영향분
  let minwage;
  if (!legalReady(legal)) {
    minwage = { signal: 'gray', amount: null, note: '기준 수치 확인 중 (최저임금 고시 미확인)' };
  } else {
    const diff = legal.min_wage_hourly_2027.value - legal.min_wage_hourly_2026.value;
    const amount = Math.round(a.nearMin * diff * legal.monthly_hours.value * 12 * (1 + legal.employer_social_rate.value + 1 / 12));
    const ratio = annualPayroll ? amount / annualPayroll : 0;
    const t = cfg.minwage_ratio_thresholds;
    minwage = {
      signal: ratio >= t.red ? 'red' : ratio >= t.yellow ? 'yellow' : 'green',
      amount, ratio, note: '2027년 최저임금 영향분만 · 사업주 4대보험·퇴직급여 증가분 포함(어림)',
    };
  }
  minwage.todo = cfg.todo.minwage[minwage.signal];

  // 칸 2 · 적립 상태 (30일분 평균임금 ≈ 월급 어림)
  const estimate = Math.round(a.employees * wage * years);
  const sevSignal = { none: 'red', db: 'yellow', dc: 'green', mixed: 'yellow', unknown: 'yellow' }[a.pension];
  const sevNote = {
    none: '적립 장치 없음 · 추계액이 한꺼번에 나갈 수 있음',
    db: 'DB형 · 최소적립비율 대비 적립액 확인 필요',
    dc: 'DC형 · 매년 부담금 납입 여부만 확인',
    mixed: 'DB·DC 혼합 · 유형별 적립 상태 확인 필요',
    unknown: '가입 형태 확인 필요',
  }[a.pension];
  const severance = { signal: sevSignal, amount: estimate, note: `추계액(어림, 상여·수당 제외) · ${sevNote}`, todo: cfg.todo.severance[sevSignal] };

  // 칸 3 · 임원 보수·퇴직 규정 (금액 계산 안 함 — 상담 영역)
  const exSignal = { recent: 'green', old: 'yellow', none: 'red' }[a.execRule];
  const execRule = {
    signal: exSignal, amount: null,
    note: { recent: '최근 3년 안에 정비됨', old: '정비 시점이 오래됐거나 모름', none: '지급 규정 없음' }[a.execRule],
    todo: cfg.todo.execRule[exSignal],
  };

  const cells = { minwage, severance, execRule };
  const anyRisk = Object.values(cells).some((c) => c.signal === 'red' || c.signal === 'yellow');
  return { cells, signals: [minwage.signal, severance.signal, execRule.signal], anyRisk, trial: !allVerified(legal) };
}

export function resultSummary(diag) {
  const s = diag?.signals || [];
  return `최저임금 ${SIGNAL_KO[s[0]] || '-'} / 적립 ${SIGNAL_KO[s[1]] || '-'} / 임원규정 ${SIGNAL_KO[s[2]] || '-'}`;
}

// ── 회사용 원천징수·연말정산 실무 순서 카드 (비점수 · signals/trial 미반영) ──
export function withholdingCard(a, withholding) {
  if (!withholding || !Array.isArray(withholding.items) || !withholding.items.length) return null;
  const items = withholding.items.map((item) => ({
    id: item.id,
    step: item.step,
    date: item.verified === true && item.date_text ? item.date_text : '국세청 원문 확인 필요',
    verified: item.verified === true && Boolean(item.date_text),
    action: item.action,
    source: item.source,
    url: item.url || 'https://www.hometax.go.kr/',
  }));
  const hints = [];
  if (Number(a?.employees) <= 20) {
    hints.push('상시 20명 이하 법인은 원천세 반기별 납부(1월·7월 10일) 승인 대상인지 세무 대리인과 함께 확인하세요 (소득세법 제128조·시행령 제186조).');
  }
  if (Number(a?.nearMin) > 0) {
    hints.push(`최저임금 근처 직원 ${a.nearMin}명의 2027년 1월분 급여표와 4대보험·원천징수 반영을 1월 급여일 전에 점검하세요.`);
  }
  if (a?.execRule !== 'recent') {
    hints.push('대표·가족 임원 보수 한도와 관련 규정은 연초 정기주총 전에 급여표와 함께 확인하는 편이 안전합니다.');
  }
  return {
    checkedAt: withholding.checked_at || '확인 필요',
    items,
    hints,
  };
}

// ── 사외적립 카드 (개정안 기준) ──
// 신호등(signals)에 넣지 않는다: 통과 전 법안으로 위험 판정을 하지 않는다.
export function reserveCard(a, bill, cfg) {
  const p = bill?.status === 'pending' ? bill.phases?.find((x) => a.employees >= x.min) : null;
  if (!p) return null; // 화면은 "확인 필요"
  const annual = a.employees * cfg.wage_bands[a.wage].rep; // 연 임금총액 ÷ 12 = 월급 1개월분
  const nearEdge = bill.phases.some((x) => x.min > 1
    && a.employees >= x.min - bill.edge_margin && a.employees < x.min + bill.edge_margin);
  return { year: Number(p.from.slice(0, 4)), from: p.from, annual, monthly: Math.round(annual / 12), nearEdge, todo: cfg.todo.reserve[a.pension] };
}

export function dateKo(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

const PAY_WHEN_LEAVE = '퇴직할 때 주던 돈을 해마다 회사 밖에 쌓게 되는 규모입니다.';
const DB_REFERENCE = 'DB형은 계산 방식이 달라 규모 참고용입니다. 이미 쌓은 적립금은 빼지 않았습니다.';
const RESERVE_WHY = {
  none: PAY_WHEN_LEAVE,
  unknown: PAY_WHEN_LEAVE,
  dc: '이미 내고 있는 부담금과 비교해 보실 금액입니다. 추가로 드는 돈이라는 뜻이 아닙니다.',
  db: DB_REFERENCE,
  mixed: DB_REFERENCE,
};

// 카드 문구. accrued = 기존 추계액(칸 2)
export function reserveCopy(card, a, accrued) {
  return {
    when: `개정안대로면 우리 회사는 ${dateKo(card.from)}부터 대상입니다.`,
    amount: `한 해 ${won(card.annual)}`,
    monthly: `한 달로 나누면 ${won(card.monthly)}`,
    why: RESERVE_WHY[a.pension],
    accrued: a.pension === 'none'
      ? `적용일 전 근무분은 따로 남습니다. 지금 기준 ${won(accrued)}이며, 개정안에서는 직원이 퇴직할 때 지급합니다.` : null,
    edge: card.nearEdge ? '직원 수가 기준선 근처입니다. 상시근로자 수 계산에 따라 연도가 달라질 수 있습니다.' : null,
    todo: `지금 준비할 일: ${card.todo}`,
  };
}

export function won(n) {
  if (n === null || n === undefined) return '확인 필요';
  if (n >= 1e8) return `약 ${(n / 1e8).toFixed(1)}억 원`;
  return `약 ${Math.round(n / 1e4).toLocaleString('ko-KR')}만 원`;
}
