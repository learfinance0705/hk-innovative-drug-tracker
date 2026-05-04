const DATA_PATH = "./dist/hk_innovative_drug_calendar_2026.json";
const EMBEDDED_DATA_KEY = "HK_INNOVATIVE_DRUG_CALENDAR_2026";
const HK_TIME_ZONE = "Asia/Hong_Kong";
const DAY_MS = 24 * 60 * 60 * 1000;
const BROAD_PRECISIONS = new Set(["year", "half", "quarter", "month", "month_range", "mid_year", "month_period", "multi_period"]);
const COMPANY_BOARD_PRIORITY = ["康方生物", "亚盛医药", "康诺亚", "基石药业"];

const state = {
  data: null,
  now: new Date(),
  filters: {
    search: "",
    company: "all",
    priority: "all",
    status: "active",
    horizon: "all",
  },
};

const elements = {
  appTitle: document.getElementById("app-title"),
  documentMeta: document.getElementById("document-meta"),
  liveClock: document.getElementById("live-clock"),
  nextFocus: document.getElementById("next-focus"),
  metricGrid: document.getElementById("metric-grid"),
  searchInput: document.getElementById("search-input"),
  companyFilter: document.getElementById("company-filter"),
  priorityFilter: document.getElementById("priority-filter"),
  statusFilter: document.getElementById("status-filter"),
  horizonFilter: document.getElementById("horizon-filter"),
  resetFilters: document.getElementById("reset-filters"),
  resultCount: document.getElementById("result-count"),
  timelineList: document.getElementById("timeline-list"),
  companyBoard: document.getElementById("company-board"),
  conferencePanel: document.getElementById("conference-panel"),
  priorityPanel: document.getElementById("priority-panel"),
  conferenceList: document.getElementById("conference-list"),
  priorityList: document.getElementById("priority-list"),
  themeGrid: document.getElementById("theme-grid"),
  riskList: document.getElementById("risk-list"),
  loadError: document.getElementById("load-error"),
};

async function loadJSON(path) {
  if (window[EMBEDDED_DATA_KEY]) {
    return window[EMBEDDED_DATA_KEY];
  }

  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path}: ${response.status}`);
  }
  return response.json();
}

function getEmbeddedData() {
  return window[EMBEDDED_DATA_KEY] || null;
}

async function init() {
  try {
    state.data = await loadJSON(DATA_PATH);
    hydrateHeader();
    hydrateCompanyFilter();
    bindEvents();
    render();
    setInterval(() => {
      state.now = new Date();
      render();
    }, 60 * 1000);
  } catch (error) {
    console.error(error);
    const embeddedData = getEmbeddedData();
    if (embeddedData) {
      state.data = embeddedData;
      hydrateHeader();
      hydrateCompanyFilter();
      bindEvents();
      render();
      return;
    }
    elements.documentMeta.textContent = "数据加载失败：无法读取结构化日历数据。";
    elements.loadError.textContent =
      "请确认 assets/hk_calendar_data.js 存在；或从项目根目录运行 python3 -m http.server 8000 后访问 http://127.0.0.1:8000。";
    elements.loadError.hidden = false;
  }
}

function bindEvents() {
  elements.searchInput.addEventListener("input", (event) => {
    state.filters.search = event.target.value.trim().toLowerCase();
    render();
  });

  elements.companyFilter.addEventListener("change", (event) => {
    state.filters.company = event.target.value;
    render();
  });

  elements.priorityFilter.addEventListener("change", (event) => {
    state.filters.priority = event.target.value;
    render();
  });

  elements.statusFilter.addEventListener("click", (event) => {
    const button = event.target.closest("[data-status]");
    if (!button) {
      return;
    }
    state.filters.status = button.dataset.status;
    syncSegmentedControls();
    render();
  });

  elements.horizonFilter.addEventListener("click", (event) => {
    const button = event.target.closest("[data-horizon]");
    if (!button) {
      return;
    }
    state.filters.horizon = button.dataset.horizon;
    syncSegmentedControls();
    render();
  });

  elements.resetFilters.addEventListener("click", () => {
    state.filters = {
      search: "",
      company: "all",
      priority: "all",
      status: "active",
      horizon: "all",
    };
    elements.searchInput.value = "";
    elements.companyFilter.value = "all";
    elements.priorityFilter.value = "all";
    syncSegmentedControls();
    render();
  });

  window.addEventListener("resize", syncPriorityPanelHeight);
}

function hydrateHeader() {
  const { metadata } = state.data;
  elements.appTitle.textContent = "港股创新药 2026 关键时点跟踪台";
  elements.documentMeta.textContent = `文档更新日期 ${metadata.updated_at}，覆盖 ${metadata.coverage_companies} 家公司。`;
}

function hydrateCompanyFilter() {
  const companies = getCompanyOptions();
  elements.companyFilter.innerHTML = [
    '<option value="all">全部公司</option>',
    ...companies.map((company) => `<option value="${escapeAttribute(company.name)}">${escapeHtml(company.label)}</option>`),
  ].join("");
}

function syncSegmentedControls() {
  elements.statusFilter.querySelectorAll("[data-status]").forEach((button) => {
    button.classList.toggle("active", button.dataset.status === state.filters.status);
  });
  elements.horizonFilter.querySelectorAll("[data-horizon]").forEach((button) => {
    button.classList.toggle("active", button.dataset.horizon === state.filters.horizon);
  });
}

function render() {
  if (!state.data) {
    return;
  }
  syncSegmentedControls();
  renderClock();
  renderMetrics();
  renderTimeline();
  renderCompanyBoard();
  renderConferences();
  renderPriorityOverview();
  renderThemes();
  renderRisks();
  requestAnimationFrame(syncPriorityPanelHeight);
}

function getCompanyEvents() {
  return state.data.companies.flatMap((company) =>
    company.events.map((event) => ({
      ...event,
      ticker: event.ticker || company.ticker,
      companyThesis: company.thesis,
      companySection: company.section,
    }))
  );
}

function getCompanyOptions() {
  const byName = new Map();
  getCompanyEvents().forEach((event) => {
    if (!byName.has(event.company)) {
      byName.set(event.company, {
        name: event.company,
        label: event.ticker ? `${event.company} (${event.ticker})` : event.company,
      });
    }
  });
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

function getPriorityEvents() {
  return [...state.data.priority_overview.highest, ...state.data.priority_overview.high];
}

function renderClock() {
  elements.liveClock.textContent = formatDateTime(state.now, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

  const next = getCompanyEvents()
    .filter((event) => getEventStatus(event).key !== "completed")
    .sort(compareEventsForFocus)[0];

  if (!next) {
    elements.nextFocus.innerHTML = "<strong>暂无后续节点</strong><span>所有已录入事项均已结束</span>";
    return;
  }

  const status = getEventStatus(next);
  elements.nextFocus.innerHTML = `
    <strong>${escapeHtml(next.company)} · ${escapeHtml(next.time_label)}</strong>
    <span>${escapeHtml(status.detail)}｜${escapeHtml(next.event)}</span>
  `;
}

function renderMetrics() {
  const events = getCompanyEvents();
  const activeEvents = events.filter((event) => getEventStatus(event).key !== "completed");
  const completedEvents = events.filter((event) => getEventStatus(event).key === "completed");
  const upcoming30 = events.filter((event) => isRollingWindowHit(event, 30) && getEventStatus(event).key !== "completed");
  const fiveStarActive = activeEvents.filter((event) => event.importance_score >= 5);
  const exactUpcoming = activeEvents.filter((event) => !isBroadEvent(event)).sort(compareEventsForFocus)[0];

  const cards = [
    { label: "跟踪公司", value: state.data.metadata.coverage_companies, note: "港股创新药样本" },
    { label: "公司事件", value: events.length, note: "来自逐公司表格" },
    { label: "30日内窗口", value: upcoming30.length, note: "按香港时间滚动" },
    { label: "五星未完成", value: fiveStarActive.length, note: "最高优先级催化剂" },
    { label: "已过节点", value: completedEvents.length, note: "随日期自动更新" },
    {
      label: "下一精确节点",
      value: exactUpcoming ? shortDateLabel(exactUpcoming) : "无",
      note: exactUpcoming ? exactUpcoming.company : "等待新增",
      compact: true,
    },
  ];

  elements.metricGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="metric-card ${card.compact ? "metric-card-compact" : ""}">
          <span>${escapeHtml(card.label)}</span>
          <strong>${escapeHtml(String(card.value))}</strong>
          <small>${escapeHtml(card.note)}</small>
        </article>
      `
    )
    .join("");
}

function renderTimeline() {
  const events = getFilteredEvents();
  elements.resultCount.textContent = `${events.length} 个匹配节点`;

  if (!events.length) {
    elements.timelineList.innerHTML = `
      <article class="empty-state">
        <strong>没有匹配的催化剂</strong>
        <span>调整公司、重要性、日期范围或搜索词后再看。</span>
      </article>
    `;
    return;
  }

  elements.timelineList.innerHTML = events.map(renderEventCard).join("");
}

function renderEventCard(event) {
  const status = getEventStatus(event);
  const tile = renderDateTile(event);
  const ticker = event.ticker ? `<span>${escapeHtml(event.ticker)}</span>` : "";
  const stars = renderStars(event.importance_score);

  return `
    <article class="event-card status-${escapeClass(status.key)} priority-${event.importance_score || 0}">
      ${tile}
      <div class="event-main">
        <div class="event-line">
          <strong>${escapeHtml(event.company)}</strong>
          ${ticker}
          <span>${escapeHtml(event.companySection || event.source || "")}</span>
        </div>
        <h3>${escapeHtml(event.event)}</h3>
        <div class="event-meta">
          <span>${escapeHtml(event.time_label)}</span>
          <span>${escapeHtml(formatNormalizedRange(event))}</span>
        </div>
      </div>
      <div class="event-side">
        <span class="status-badge ${escapeClass(status.key)}">${escapeHtml(status.label)}</span>
        <span class="countdown">${escapeHtml(status.detail)}</span>
        <span class="stars" aria-label="${event.importance_score} 星">${stars}</span>
      </div>
    </article>
  `;
}

function renderDateTile(event) {
  const start = parseDate(event.start);
  if (!start || isBroadEvent(event)) {
    return `
      <div class="date-tile period-tile">
        <strong>${escapeHtml(compactPeriodLabel(event.time_label))}</strong>
        <span>${escapeHtml(periodCaption(event))}</span>
      </div>
    `;
  }

  return `
    <div class="date-tile">
      <span>${datePart(start, "month", "2-digit")}月</span>
      <strong>${datePart(start, "day", "2-digit")}</strong>
      <span>${formatDateTime(start, { weekday: "short" })}</span>
    </div>
  `;
}

function renderCompanyBoard() {
  const filtered = getFilteredEvents();
  const grouped = new Map();

  filtered.forEach((event) => {
    if (!grouped.has(event.company)) {
      grouped.set(event.company, []);
    }
    grouped.get(event.company).push(event);
  });

  const groups = [...grouped.entries()]
    .map(([company, events]) => ({
      company,
      events: events.sort(compareEventsForFocus),
      next: events.sort(compareEventsForFocus)[0],
    }))
    .sort(compareCompanyGroups);

  if (!groups.length) {
    elements.companyBoard.innerHTML = `<article class="empty-state"><strong>公司面板为空</strong><span>当前筛选没有公司事件。</span></article>`;
    return;
  }

  elements.companyBoard.innerHTML = groups
    .map(({ company, events, next }) => {
      const visible = events.slice(0, 5);
      const ticker = next.ticker ? ` (${next.ticker})` : "";
      return `
        <article class="company-card">
          <div class="company-card-head">
            <div>
              <h3>${escapeHtml(company)}${escapeHtml(ticker)}</h3>
              <span>${events.length} 个匹配节点</span>
            </div>
            <span class="status-badge ${escapeClass(getEventStatus(next).key)}">${escapeHtml(getEventStatus(next).label)}</span>
          </div>
          <div class="company-event-list">
            ${visible
              .map((event) => {
                const status = getEventStatus(event);
                return `
                  <div class="company-event-row">
                    <time>${escapeHtml(event.time_label)}</time>
                    <span>${escapeHtml(event.event)}</span>
                    <strong>${escapeHtml(status.detail)}</strong>
                  </div>
                `;
              })
              .join("")}
          </div>
          ${events.length > visible.length ? `<p class="more-note">另有 ${events.length - visible.length} 个节点在当前筛选内</p>` : ""}
        </article>
      `;
    })
    .join("");
}

function renderConferences() {
  const events = [...state.data.market_calendar].sort(compareEventsForFocus);
  elements.conferenceList.innerHTML = events
    .map((event) => {
      const status = getEventStatus(event);
      return `
        <article class="conference-card">
          <div class="conference-date">
            <strong>${escapeHtml(event.time_label)}</strong>
            <span>${escapeHtml(status.detail)}</span>
          </div>
          <div>
            <h3>${escapeHtml(event.name)}</h3>
            <p>${escapeHtml(event.focus)}</p>
          </div>
          <span class="status-badge ${escapeClass(status.key)}">${escapeHtml(status.label)}</span>
        </article>
      `;
    })
    .join("");
}

function renderPriorityOverview() {
  const events = getPriorityEvents().sort(compareEventsForFocus);
  elements.priorityList.innerHTML = events
    .map((event) => {
      const status = getEventStatus(event);
      return `
        <article class="priority-row priority-${event.importance_score}">
          <span class="priority-mark">${escapeHtml(event.priority_label)}</span>
          <strong>${escapeHtml(event.time_label)}</strong>
          <span>${escapeHtml(event.company)}</span>
          <p>${escapeHtml(event.event)}</p>
          <span class="status-badge ${escapeClass(status.key)}">${escapeHtml(status.label)}</span>
        </article>
      `;
    })
    .join("");
}

function syncPriorityPanelHeight() {
  if (!elements.conferencePanel || !elements.priorityPanel) {
    return;
  }

  if (window.matchMedia("(max-width: 1180px)").matches) {
    elements.priorityPanel.style.height = "";
    elements.priorityList.style.maxHeight = "";
    return;
  }

  elements.priorityPanel.style.height = "";
  elements.priorityList.style.maxHeight = "";

  const targetHeight = Math.round(elements.conferencePanel.getBoundingClientRect().height);
  if (targetHeight <= 0) {
    return;
  }

  elements.priorityPanel.style.height = `${targetHeight}px`;
}

function compareCompanyGroups(a, b) {
  const priorityA = companyBoardPriorityRank(a.company);
  const priorityB = companyBoardPriorityRank(b.company);
  if (priorityA !== priorityB) {
    return priorityA - priorityB;
  }
  return compareEventsForFocus(a.next, b.next);
}

function companyBoardPriorityRank(company) {
  const index = COMPANY_BOARD_PRIORITY.indexOf(company);
  return index === -1 ? Number.POSITIVE_INFINITY : index;
}

function renderThemes() {
  elements.themeGrid.innerHTML = state.data.themes
    .map(
      (theme) => `
        <article class="theme-card">
          <h3>${escapeHtml(theme.title)}</h3>
          <p>${escapeHtml(theme.core_catalyst)}</p>
          <div class="pill-row">
            ${theme.watchlist.map((item) => `<span class="pill">${escapeHtml(item)}</span>`).join("")}
          </div>
        </article>
      `
    )
    .join("");
}

function renderRisks() {
  elements.riskList.innerHTML = state.data.risks
    .map(
      (risk) => `
        <article class="risk-item">
          <strong>${escapeHtml(risk.name)}</strong>
          <span>${escapeHtml(risk.description)}</span>
        </article>
      `
    )
    .join("");
}

function getFilteredEvents() {
  return getCompanyEvents().filter(passesFilters).sort(compareEventsForFocus);
}

function passesFilters(event) {
  const { search, company, priority, status, horizon } = state.filters;
  const eventStatus = getEventStatus(event);

  if (company !== "all" && event.company !== company) {
    return false;
  }

  if (priority !== "all" && event.importance_score < Number(priority)) {
    return false;
  }

  if (status === "active" && eventStatus.key === "completed") {
    return false;
  }
  if (status === "upcoming" && eventStatus.key !== "upcoming") {
    return false;
  }
  if (status === "window" && !["today", "current", "window"].includes(eventStatus.key)) {
    return false;
  }
  if (status === "completed" && eventStatus.key !== "completed") {
    return false;
  }

  if (!passesHorizon(event, horizon)) {
    return false;
  }

  if (search) {
    const haystack = [event.company, event.ticker, event.time_label, event.event, event.companyThesis, event.importance, event.source]
      .join(" ")
      .toLowerCase();
    if (!haystack.includes(search)) {
      return false;
    }
  }

  return true;
}

function passesHorizon(event, horizon) {
  if (horizon === "all") {
    return true;
  }

  if (horizon === "q2") {
    return overlapsWindow(event, parseDate("2026-04-01T00:00:00+08:00"), parseDate("2026-06-30T23:59:59+08:00"));
  }
  if (horizon === "q3") {
    return overlapsWindow(event, parseDate("2026-07-01T00:00:00+08:00"), parseDate("2026-09-30T23:59:59+08:00"));
  }
  if (horizon === "q4") {
    return overlapsWindow(event, parseDate("2026-10-01T00:00:00+08:00"), parseDate("2026-12-31T23:59:59+08:00"));
  }

  const days = Number(horizon);
  if (!Number.isFinite(days)) {
    return true;
  }
  return isRollingWindowHit(event, days);
}

function overlapsWindow(event, start, end) {
  const eventStart = parseDate(event.start);
  const eventEnd = parseDate(event.end) || eventStart;
  if (!eventStart || !eventEnd) {
    return false;
  }
  return eventStart <= end && eventEnd >= start;
}

function isRollingWindowHit(event, days) {
  const start = parseDate(event.start);
  const end = parseDate(event.end) || start;
  if (!start || !end) {
    return false;
  }
  const windowEnd = addDays(state.now, days);

  if (event.precision === "year") {
    return end >= state.now && end <= windowEnd;
  }

  if (["half", "quarter", "multi_period"].includes(event.precision)) {
    return end >= state.now && end <= windowEnd;
  }

  return start <= windowEnd && end >= state.now;
}

function getEventStatus(event) {
  const start = parseDate(event.start);
  const end = parseDate(event.end) || start;
  if (!start || !end) {
    return { key: "unknown", label: "待确认", detail: "日期待确认" };
  }

  if (state.now > end) {
    const days = Math.max(0, Math.floor((state.now - end) / DAY_MS));
    return {
      key: "completed",
      label: "已过",
      detail: days === 0 ? "今日结束" : `已过 ${days} 天`,
    };
  }

  if (state.now < start) {
    const days = Math.max(0, Math.ceil((start - state.now) / DAY_MS));
    return {
      key: "upcoming",
      label: days === 0 ? "今日" : `D-${days}`,
      detail: days === 0 ? "今日开始" : `${days} 天后`,
    };
  }

  if (isBroadEvent(event)) {
    const daysLeft = Math.max(0, Math.ceil((end - state.now) / DAY_MS));
    return {
      key: "window",
      label: "窗口期",
      detail: daysLeft === 0 ? "窗口今日结束" : `距窗口结束 ${daysLeft} 天`,
    };
  }

  if (sameHKDay(state.now, start)) {
    return { key: "today", label: "今日", detail: "今日发生" };
  }

  const daysLeft = Math.max(0, Math.ceil((end - state.now) / DAY_MS));
  return {
    key: "current",
    label: "进行中",
    detail: daysLeft === 0 ? "今日结束" : `进行中，剩 ${daysLeft} 天`,
  };
}

function compareEventsForFocus(a, b) {
  const statusA = getEventStatus(a);
  const statusB = getEventStatus(b);
  const rankA = statusRank(statusA.key);
  const rankB = statusRank(statusB.key);
  if (rankA !== rankB) {
    return rankA - rankB;
  }
  const dateA = sortDateForEvent(a);
  const dateB = sortDateForEvent(b);
  if (dateA && dateB && dateA.getTime() !== dateB.getTime()) {
    return dateA - dateB;
  }
  return (b.importance_score || 0) - (a.importance_score || 0);
}

function statusRank(key) {
  return {
    today: 0,
    current: 1,
    upcoming: 2,
    window: 3,
    unknown: 4,
    completed: 5,
  }[key] ?? 6;
}

function sortDateForEvent(event) {
  const start = parseDate(event.start);
  const end = parseDate(event.end) || start;
  const status = getEventStatus(event);
  if (!start) {
    return null;
  }
  if (status.key === "window" && isBroadEvent(event)) {
    return end;
  }
  return start;
}

function isBroadEvent(event) {
  return BROAD_PRECISIONS.has(event.precision);
}

function parseDate(value) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

function formatDateTime(date, options) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: HK_TIME_ZONE,
    ...options,
  }).format(date);
}

function formatNormalizedRange(event) {
  const start = parseDate(event.start);
  const end = parseDate(event.end);
  if (!start || !end) {
    return "日期待确认";
  }
  const startText = formatDateTime(start, { year: "numeric", month: "2-digit", day: "2-digit" });
  const endText = formatDateTime(end, { year: "numeric", month: "2-digit", day: "2-digit" });
  if (startText === endText) {
    if (event.precision === "datetime") {
      return `${startText} ${formatDateTime(start, { hour: "2-digit", minute: "2-digit" })}`;
    }
    return startText;
  }
  return `${startText} - ${endText}`;
}

function shortDateLabel(event) {
  const start = parseDate(event.start);
  if (!start) {
    return event.time_label;
  }
  if (isBroadEvent(event)) {
    return compactPeriodLabel(event.time_label);
  }
  return formatDateTime(start, { month: "2-digit", day: "2-digit" });
}

function compactPeriodLabel(label) {
  return label.replace(/\s*\(.+?\)/g, "").replace("2026年", "").replace("2026 ", "").replace("2026", "").trim() || label;
}

function periodCaption(event) {
  const precisionMap = {
    year: "全年",
    half: "半年度",
    quarter: "季度",
    month: "月份",
    month_range: "月份区间",
    mid_year: "年中窗口",
    month_period: "月内窗口",
    multi_period: "跨期窗口",
  };
  return precisionMap[event.precision] || "窗口";
}

function sameHKDay(a, b) {
  return formatDateTime(a, { year: "numeric", month: "2-digit", day: "2-digit" }) === formatDateTime(b, { year: "numeric", month: "2-digit", day: "2-digit" });
}

function datePart(date, type, valueFormat) {
  const formatter = new Intl.DateTimeFormat("zh-CN", {
    timeZone: HK_TIME_ZONE,
    [type]: valueFormat,
  });
  const part = formatter.formatToParts(date).find((item) => item.type === type);
  return part ? part.value : formatter.format(date);
}

function renderStars(score) {
  const full = Math.max(0, Math.min(5, Number(score) || 0));
  const empty = 5 - full;
  return `${"★".repeat(full)}${"☆".repeat(empty)}`;
}

function escapeClass(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, "_");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}

init();
