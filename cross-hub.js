// cross-hub.js — 스트럭쳐디자인 통합 자가진단 센터 교차 추천 위젯
// 각 개별 진단기(dist-ghpages)에서 catalog.json을 동적으로 읽어 현재 도구를 제외한 최대 4개 카드를 표시한다.
// (public/ 원본은 건드리지 않으므로 개별 레포의 격리 테스트와 충돌하지 않는다.)

const FALLBACK_CATALOG = {
  hubTitle: "법인 구조·세무 자가진단 센터",
  tools: [
    {
      id: "succession-dividend",
      status: "live",
      category: "succession",
      categoryLabel: "승계·지분",
      title: "가업승계·배당 골든타임 자가진단",
      duration: "약 3분 · 15문항",
      summary: "이익잉여금 배당·가업승계 준비도·상속 유언 준비를 신호등 3칸으로 한 번에 점검합니다.",
      url: "https://lucaskim72-cmyk.github.io/structure-diagnosis/succession/"
    },
    {
      id: "shareholder-loan",
      status: "live",
      category: "tax-risk",
      categoryLabel: "자금·세무",
      title: "우리 회사 가수금, 결산 전에 정리해야 할까?",
      duration: "약 2분 · 6입력",
      summary: "가수금과 은행 대출이 함께 있을 때 이자·부채비율·우선 확인 사항을 3칸으로 비교합니다.",
      url: "https://lucaskim72-cmyk.github.io/shareholder-loan-check/"
    },
    {
      id: "treasury-share",
      status: "soon",
      category: "equity",
      categoryLabel: "주식·자본",
      title: "우리 회사 자기주식, 정기주총 전에 무엇을 정해야 할까?",
      duration: "약 2분 · 6문항",
      summary: "자기주식 취득 경위와 활용 계획에 따라 소각 검토·보유처분계획 준비 갈래를 점검합니다.",
      url: ""
    },
    {
      id: "payroll-check",
      status: "live",
      category: "payroll",
      categoryLabel: "급여·인건비",
      title: "2027 연초 인건비·원천징수 1분 점검",
      duration: "약 1분 · 6문항",
      summary: "2027 최저임금·4대보험 변화, 1월 원천징수 실무 순서, 임원 보수 규정을 1분 만에 점검합니다.",
      url: "https://lucaskim72-cmyk.github.io/structure-diagnosis/payroll/"
    },
    {
      id: "tax-invoice-evidence",
      status: "soon",
      category: "tax-risk",
      categoryLabel: "자금·세무",
      title: "우리 회사 세금계산서, 실제 거래와 맞을까?",
      duration: "약 2분 · 6문항",
      summary: "계약서·결과물·대금 이체 등 실제 거래 증빙 구비 상태와 보완 순서를 점검합니다.",
      url: ""
    }
  ]
};

const SAFE_PARAMS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "src"];

function resolveToolUrl(rawUrl, hubUrl) {
  if (!rawUrl) return "";
  try {
    const base = new URL(hubUrl, window.location.href);
    const target = new URL(rawUrl, base);
    const cur = new URLSearchParams(window.location.search);
    for (const k of SAFE_PARAMS) {
      const v = cur.get(k);
      if (v && !target.searchParams.has(k)) {
        target.searchParams.set(k, v.slice(0, 80));
      }
    }
    return target.toString();
  } catch {
    return rawUrl;
  }
}

function resolveHubUrl(hubUrl) {
  if (!hubUrl) return "";
  try {
    const target = new URL(hubUrl, window.location.href);
    const cur = new URLSearchParams(window.location.search);
    for (const k of SAFE_PARAMS) {
      const v = cur.get(k);
      if (v && !target.searchParams.has(k)) {
        target.searchParams.set(k, v.slice(0, 80));
      }
    }
    return target.toString();
  } catch {
    return hubUrl;
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function injectStyles() {
  if (document.getElementById("cross-hub-style")) return;
  const style = document.createElement("style");
  style.id = "cross-hub-style";
  style.textContent = `
    .hub-nav-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 0 0 16px;
    }
    .hub-back-pill,
    .hub-home-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 7px 14px;
      border-radius: 999px;
      font-size: 0.84rem;
      font-weight: 700;
      text-decoration: none;
      letter-spacing: -0.01em;
      transition: background 0.15s ease, transform 0.15s ease, border-color 0.15s ease;
    }
    .hub-back-pill {
      border: 1.5px solid #C5A365;
      background: rgba(197, 163, 101, 0.14);
      color: #F5ECDA;
    }
    .hub-back-pill:hover,
    .hub-back-pill:focus-visible {
      background: rgba(197, 163, 101, 0.28);
      color: #FFFFFF;
      transform: translateY(-1px);
      outline: none;
    }
    .hub-home-pill {
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.88);
    }
    .hub-home-pill:hover,
    .hub-home-pill:focus-visible {
      border-color: rgba(245, 236, 218, 0.65);
      background: rgba(255, 255, 255, 0.14);
      color: #FFFFFF;
      transform: translateY(-1px);
      outline: none;
    }
    .cross-hub-box {
      background: #FFFFFF;
      border: 1.5px solid #DDE3EE;
      border-top: 4px solid #C5A365;
      border-radius: 16px;
      padding: 22px 18px;
      box-shadow: 0 8px 22px rgba(23, 33, 54, 0.05);
      text-align: left;
    }
    .cross-hub-head {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 16px;
    }
    .cross-hub-eyebrow {
      display: block;
      font-size: 0.75rem;
      font-weight: 800;
      letter-spacing: 0.06em;
      color: #9A7A3A;
      margin-bottom: 4px;
    }
    .cross-hub-head h2 {
      margin: 0;
      font-size: 1.2rem;
      color: #172136;
      line-height: 1.35;
    }
    .cross-hub-sub {
      margin: 4px 0 0;
      font-size: 0.88rem;
      color: #5A6475;
    }
    .cross-hub-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 12px;
    }
    @media (min-width: 600px) {
      .cross-hub-grid {
        grid-template-columns: repeat(2, 1fr);
      }
      .cross-hub-box {
        padding: 26px 24px;
      }
    }
    .cross-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 15px 15px 14px;
      border-radius: 12px;
      border: 1px solid #DDE3EE;
      background: #FAFBFD;
      text-decoration: none;
      color: #1B2333;
      transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
    }
    a.cross-card {
      background: #FFFFFF;
      border-color: #CBD5E1;
    }
    a.cross-card:hover,
    a.cross-card:focus-visible {
      border-color: #C5A365;
      box-shadow: 0 8px 18px rgba(23, 33, 54, 0.08);
      transform: translateY(-2px);
      outline: none;
    }
    .cross-card.soon {
      opacity: 0.72;
      background: #F4F6FA;
      border-style: dashed;
      cursor: default;
    }
    .cross-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .cross-cat {
      font-size: 0.72rem;
      font-weight: 700;
      color: #172136;
      background: #F5ECDA;
      padding: 2px 8px;
      border-radius: 6px;
    }
    .cross-badge {
      font-size: 0.7rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .cross-badge.live {
      background: #E6F4EC;
      color: #1E7E4C;
    }
    .cross-badge.soon {
      background: #E8EDF4;
      color: #5A6475;
    }
    .cross-card-title {
      margin: 0;
      font-size: 0.98rem;
      font-weight: 800;
      line-height: 1.38;
      color: #172136;
    }
    .cross-card-desc {
      margin: 0;
      font-size: 0.83rem;
      line-height: 1.5;
      color: #5A6475;
      flex: 1;
    }
    .cross-card-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 6px;
      border-top: 1px solid #EDF1F7;
      font-size: 0.78rem;
      color: #4A5568;
      font-weight: 600;
    }
    .cross-card-cta {
      color: #172136;
      font-weight: 800;
      white-space: nowrap;
    }
    .cross-hub-footer {
      margin-top: 16px;
      display: flex;
      justify-content: flex-end;
    }
    .cross-hub-all-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 10px 16px;
      border-radius: 10px;
      background: #172136;
      color: #FFFFFF;
      font-size: 0.88rem;
      font-weight: 700;
      text-decoration: none;
      transition: background 0.14s ease;
    }
    .cross-hub-all-btn:hover,
    .cross-hub-all-btn:focus-visible {
      background: #243554;
      outline: none;
    }
    @media print {
      .hub-back-pill,
      .cross-hub-section {
        display: none !important;
      }
    }
  `;
  document.head.appendChild(style);
}

function renderWidget(section, catalog, currentTool, hubUrl) {
  const tools = Array.isArray(catalog?.tools) ? catalog.tools : FALLBACK_CATALOG.tools;
  const totalCount = tools.length || 5;

  // Update top pill count label if present
  const pill = document.querySelector(".hub-back-pill");
  if (pill) {
    pill.textContent = `← 전체 자가진단 센터 보기 (${totalCount}종)`;
  }

  const candidates = tools
    .filter((t) => t && t.id && t.id !== currentTool)
    .sort((a, b) => {
      const sa = a.status === "live" ? 0 : 1;
      const sb = b.status === "live" ? 0 : 1;
      return sa - sb;
    })
    .slice(0, 4);

  section.innerHTML = "";
  const box = el("div", "cross-hub-box");

  const head = el("div", "cross-hub-head");
  const headText = el("div");
  headText.appendChild(el("span", "cross-hub-eyebrow", "STRUCTURE DESIGN · 자가진단 센터"));
  headText.appendChild(el("h2", "", "다른 영역도 함께 점검해 보세요"));
  headText.appendChild(el("p", "cross-hub-sub", "재무제표 숫자 부담 없이 1~3분 만에 우리 회사의 다른 리스크도 확인할 수 있습니다."));
  head.appendChild(headText);
  box.appendChild(head);

  const grid = el("div", "cross-hub-grid");
  for (const t of candidates) {
    const isLive = t.status === "live" && Boolean(t.url);
    const card = isLive ? el("a", "cross-card live") : el("div", "cross-card soon");
    if (isLive) {
      card.href = resolveToolUrl(t.url, hubUrl);
    } else {
      card.setAttribute("aria-disabled", "true");
    }

    const top = el("div", "cross-card-top");
    top.appendChild(el("span", "cross-cat", t.categoryLabel || "진단"));
    top.appendChild(el("span", `cross-badge ${isLive ? "live" : "soon"}`, isLive ? "진단 가능" : "오픈 준비 중"));
    card.appendChild(top);

    card.appendChild(el("h3", "cross-card-title", t.title || ""));
    card.appendChild(el("p", "cross-card-desc", t.summary || ""));

    const foot = el("div", "cross-card-foot");
    foot.appendChild(el("span", "", t.duration || ""));
    foot.appendChild(el("span", "cross-card-cta", isLive ? "바로 점검하기 →" : "순차 공개 예정"));
    card.appendChild(foot);

    grid.appendChild(card);
  }
  box.appendChild(grid);

  const footer = el("div", "cross-hub-footer");
  const allBtn = el("a", "cross-hub-all-btn", "전체 자가진단 센터 보기 →");
  allBtn.href = resolveHubUrl(hubUrl) || hubUrl;
  footer.appendChild(allBtn);
  box.appendChild(footer);

  section.appendChild(box);
  section.hidden = false;
}

async function initCrossHub() {
  injectStyles();
  const section = document.getElementById("crossHubSection");
  if (!section) return;

  const currentTool = section.dataset.currentTool || "";
  const catalogUrl = section.dataset.catalogUrl || "./catalog.json";
  const hubUrl = section.dataset.hubUrl || "../";

  let catalog = FALLBACK_CATALOG;
  try {
    const res = await fetch(catalogUrl, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.tools) && data.tools.length > 0) {
        catalog = data;
      }
    }
  } catch {
    // 네트워크/CORS 오류 시 내장 카탈로그 폴백 사용
  }

  renderWidget(section, catalog, currentTool, hubUrl);
}

initCrossHub();
