// 「가업승계·배당 골든타임 자가진단」 구간 판정 엔진 (브라우저 · Node 테스트 공용)
// 원칙: 세액·절세액 원화 금액을 계산하거나 단정하지 않는다. 오직 구간 판정(초록/노랑/빨강)과 실행 순서 안내만 수행한다.

export function allVerified(legal) {
  if (!legal || !legal.checked_at || !legal.items) return false;
  const entries = Object.values(legal.items);
  return entries.length > 0 && entries.every((item) => item && item.verified === true);
}

export function formatLawRefs(lawKeys, legal) {
  const items = legal?.items || {};
  return (lawKeys || [])
    .map((k) => {
      const it = items[k];
      if (!it) return `${k} (확인 필요)`;
      const tag = it.verified && legal.checked_at ? `확인일 ${legal.checked_at}` : '원문 확인 필요';
      return `${it.law} [${tag}]`;
    })
    .join(' · ');
}

function summarizeAxis(ids, byId) {
  const counts = { ok: 0, warn: 0, bad: 0 };
  for (const id of ids) {
    const st = byId[id]?.status;
    if (st && counts[st] !== undefined) counts[st] += 1;
  }
  return counts;
}

function judgeSuccession(byId, cellCfg) {
  const counts = summarizeAxis(cellCfg.questions, byId);
  const hardBlocked = (cellCfg.hard_blockers || []).some((id) => byId[id]?.status === 'bad');
  let signal = 'green';
  if (hardBlocked || counts.bad >= 2) signal = 'red';
  else if (counts.bad === 1 || counts.warn >= 2) signal = 'yellow';
  const why =
    signal === 'red'
      ? `핵심 요건 막힘 또는 시급 항목 ${counts.bad}건이 있어 경로 재설계가 필요합니다.`
      : signal === 'yellow'
        ? `기간·서류 확인이 필요한 항목이 ${counts.warn + counts.bad}건 있습니다.`
        : `주요 요건 ${counts.ok}건이 양호 구간입니다.`;
  return { signal, counts, why, todo: cellCfg.todo[signal] };
}

function judgeDividend(answers, byId, cellCfg) {
  const counts = summarizeAxis(cellCfg.questions, byId);
  const highRetained = ['20to50', 'over50'].includes(answers.retained);
  const midOrHighRetained = ['5to20', '20to50', 'over50'].includes(answers.retained);
  const noDividend = answers.div_hist === 'none';
  const soleOwner = answers.fam_share === 'sole';

  let signal = 'green';
  if ((highRetained && noDividend) || counts.bad >= 2) signal = 'red';
  else if (counts.bad === 1 || counts.warn >= 2 || (midOrHighRetained && soleOwner)) signal = 'yellow';

  const why =
    signal === 'red'
      ? '미처분이익잉여금 누적·무배당 또는 사업무관자산 비중이 높아 연말 전 배당·자산 정리가 시급합니다.'
      : signal === 'yellow'
        ? '잉여금·배당 이력 또는 주주 구성에서 연말 결산 전 확인해야 할 구간이 있습니다.'
        : '정기 배당과 자산 관리가 비교적 균형 있게 유지되는 구간입니다.';
  return { signal, counts, why, todo: cellCfg.todo[signal] };
}

function judgeInheritance(answers, byId, cellCfg) {
  const counts = summarizeAxis(cellCfg.questions, byId);
  const senior = ['60to70', 'over70'].includes(answers.age);
  const noHeir = answers.heir === 'undecided';
  const neverValued = answers.value === 'never';
  const soleOwner = answers.fam_share === 'sole';
  const shareBad = byId.share?.status === 'bad';

  let signal = 'yellow';
  if ((senior && noHeir) || (neverValued && soleOwner) || (senior && shareBad)) {
    signal = 'red';
  } else if (
    answers.value === 'recent' &&
    answers.heir === 'ready' &&
    answers.fam_share === 'family' &&
    answers.share === 'over40' &&
    !['55to60', 'over70'].includes(answers.age)
  ) {
    signal = 'green';
  }

  const why =
    signal === 'red'
      ? '주식가치 평가·후계자 확정·가족 지분 분산 중 핵심 준비가 비어 있어 상속·유언 리스크가 큽니다.'
      : signal === 'yellow'
        ? '주식 재평가, 가족 주주 구성 또는 연령대별 실행 일정을 점검해야 하는 구간입니다.'
        : '주식 평가·후계자·가족 지분 기반이 정리되어 실행 문서화에 들어갈 수 있는 구간입니다.';
  return { signal, counts, why, todo: cellCfg.todo[signal] };
}

function buildPaths(answers, byId, legal) {
  const out = [];
  const hardFail = ['size', 'biz', 'years', 'share'].some((id) => byId[id]?.status === 'bad');
  const noHeir = answers.heir === 'undecided';
  const giftVerified = Boolean(legal?.items?.gift_special_rate?.verified && legal?.checked_at);
  const deductVerified = Boolean(legal?.items?.inherit_deduction_limit?.verified && legal?.checked_at);

  // 2027-07-01 가업승계 대폭 개정(법률 제22150호) 전·후 시점 비교
  const amendCard = {
    id: 'amendment_202707_window',
    title: '2027년 7월 1일 가업승계 대폭 개정 전·후 시점 비교 (6월 30일 마감 주의)',
    body: '2026년 12월 22일 공포된 법률 제22150호에 따라 2027년 6월 30일까지는 종전 기준(계속 경영 10년 이상·사후관리 5년), 2027년 7월 1일부터는 강화 기준(계속 경영 20년 이상·경영연수×20억 최대 1,000억·사후관리 기본 10년 이상, 20~30년 미만은 부족 기간 추가 연장·심사위원회 심사 도입)이 적용됩니다.',
    lawKeys: ['inherit_deduction_limit', 'inherit_post_mgmt', 'gift_special_rate'],
  };
  if (answers.years === '10to20') {
    out.unshift(amendCard);
  } else if (!hardFail) {
    out.push(amendCard);
  }

  // 신규 교차 경로 1: 배당 선행 vs 승계 선행 순서 점검
  if (['5to20', '20to50', 'over50'].includes(answers.retained) || answers.div_hist === 'none') {
    out.push({
      id: 'dividend_vs_succession',
      title: '배당 선행 vs 승계 선행 순서 점검',
      body: '쌓인 미처분이익잉여금을 배당으로 먼저 정리할지(배당소득세·건보료 영향 vs 주식가치 조정), 가업승계 증여 특례를 먼저 활용할지는 재무제표·보유 현금·주식 평가액을 함께 대조해 실행 순서를 정해야 합니다.',
      lawKeys: ['commercial_dividend_limit', 'income_dividend_tax', 'stock_valuation_basis'],
    });
  }

  // 신규 교차 경로 2: 가족 지분·유언·정관 사전 정비
  if (['sole', 'gen3', 'unknown'].includes(answers.fam_share) || ['60to70', 'over70'].includes(answers.age)) {
    out.push({
      id: 'family_will_governance',
      title: '가족 지분·유언·정관 사전 정비',
      body: '1인 주주 집중이나 3세대 지분 보유 상태에서는 배당 분산·차등배당 세무 리스크·유언 방식 및 유류분 분쟁 가능성을 정관·주주명부와 함께 사전 점검하는 것이 안전합니다.',
      lawKeys: ['will_inheritance_basis', 'income_dividend_tax'],
    });
  }

  if (noHeir) {
    out.push({
      id: 'liquidation_or_sale',
      title: '청산·매각 경로 비교',
      body: '후계자가 미정이거나 승계 의향이 불확실하다면 청산 시 의제배당과 매각 시 양도소득 구조를 비교하고, 사전에 이익잉여금 인출 순서를 설계해야 합니다.',
      lawKeys: ['income_dividend_tax', 'commercial_dividend_limit'],
    });
  }

  if (hardFail) {
    out.push({
      id: 'general_restructure',
      title: '일반 증여·상속 + 지배구조 재편',
      body: '회사·지분 핵심 요건에서 막히는 구간이 있어 특례만으로는 적용이 어렵습니다. 분산 증여, 지분 구조 정비, 배당 정책을 결합한 일반 승계 경로를 함께 비교해야 합니다.',
      lawKeys: ['inherit_deduction_limit', 'inherit_share_hold_req'],
    });
  }

  if (!hardFail && !noHeir) {
    if (['60to70', 'over70'].includes(answers.age)) {
      const rateNote = giftVerified
        ? `현행 조특법 제30조의6 기준(${legal.checked_at} 확인)에 따라`
        : '현행 조특법 제30조의6 공제액·세율 구간은 법령 원문 확인 필요 상태이며, 확인 후';
      out.push({
        id: 'gift_special',
        title: '가업승계 증여세 과세특례 (생전 승계 검토)',
        body: `생전 주식 이전 특례를 검토할 수 있는 연령 구간입니다. ${rateNote} 사후관리(대표이사 재직·지분 유지)와 상속 합산 구조를 함께 비교해 실행 시점을 정하세요.`,
        lawKeys: ['gift_special_rate'],
      });
    } else {
      out.push({
        id: 'build_requirements',
        title: '요건 쌓기 단계 — 사전 준비 일정 설계',
        body: '생전 증여 특례 연령 도래 전까지 후계자 종사기간, 지분 계속 보유기간, 사업무관자산 정리, 배당 정책을 미리 맞춰 두는 구간입니다.',
        lawKeys: ['gift_special_rate', 'inherit_share_hold_req'],
      });
    }

    if (byId.job?.status !== 'ok') {
      out.push({
        id: 'post_mgmt_alt',
        title: '고용 유지 사후관리 대안 비교',
        body: '승계 후 정규직 인원·총급여 유지가 부담된다면 사후관리 구조가 다른 증여세 과세특례나 중소기업 상속세 납부유예 요건(세부 비율은 현행 법령 확인 필요)을 함께 비교하세요.',
        lawKeys: ['inherit_post_mgmt', 'gift_special_rate'],
      });
    } else {
      const limitNote = deductVerified
        ? `경영기간별 공제 한도(${legal.checked_at} 확인)`
        : '경영기간별 공제 한도(현행 법령 원문 확인 필요)';
      out.push({
        id: 'inherit_deduction',
        title: '가업상속공제 경로 (상속 시점 대비)',
        body: `회사·지분·고용 요건이 비교적 안정 구간입니다. ${limitNote}와 상속 개시 시점의 후계자 요건(종사·취임)을 결산마다 점검하세요.`,
        lawKeys: ['inherit_deduction_limit', 'inherit_post_mgmt'],
      });
    }
  }

  if (byId.asset?.status !== 'ok') {
    out.push({
      id: 'unrelated_assets',
      title: '사업무관자산 정리 (공통 선행 과제)',
      body: '가지급금·임대 부동산·과다 보유 현금은 공제 대상에서 제외되고 주식 평가액은 높일 수 있습니다. 배당·보수·자산 구조 조정과 묶어 다년간 정리 계획을 세워야 합니다.',
      lawKeys: ['inherit_unrelated_asset', 'stock_valuation_basis'],
    });
  }

  return out;
}

export function diagnose(answers, legal, cfg) {
  const items = [];
  const byId = {};
  const counts = { ok: 0, warn: 0, bad: 0 };

  for (const q of cfg.questions) {
    const key = answers[q.id];
    const opt = q.options.find((o) => o.key === key);
    if (!opt) throw new Error(`invalid answer for ${q.id}`);
    const row = {
      id: q.id,
      cat: q.cat,
      axis: q.axis,
      title: q.title,
      answerKey: opt.key,
      answerLabel: opt.label,
      status: opt.status,
      msg: opt.msg,
      lawKeys: q.lawKeys,
      lawText: formatLawRefs(q.lawKeys, legal),
    };
    items.push(row);
    byId[q.id] = row;
    counts[opt.status] += 1;
  }

  const succession = {
    key: 'succession',
    title: cfg.cells.succession.title,
    subtitle: cfg.cells.succession.subtitle,
    ...judgeSuccession(byId, cfg.cells.succession),
  };
  const dividend = {
    key: 'dividend',
    title: cfg.cells.dividend.title,
    subtitle: cfg.cells.dividend.subtitle,
    ...judgeDividend(answers, byId, cfg.cells.dividend),
  };
  const inheritance = {
    key: 'inheritance',
    title: cfg.cells.inheritance.title,
    subtitle: cfg.cells.inheritance.subtitle,
    ...judgeInheritance(answers, byId, cfg.cells.inheritance),
  };

  const signals = [succession.signal, dividend.signal, inheritance.signal];
  const anyRisk = signals.some((s) => s === 'red' || s === 'yellow');
  const paths = buildPaths(answers, byId, legal).map((p) => ({
    ...p,
    lawText: formatLawRefs(p.lawKeys, legal),
  }));

  return {
    trial: !allVerified(legal),
    checkedAt: legal?.checked_at || null,
    counts,
    items,
    cells: { succession, dividend, inheritance },
    signals,
    anyRisk,
    paths,
  };
}
