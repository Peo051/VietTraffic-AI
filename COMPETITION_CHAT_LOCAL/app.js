"use strict";

/* ==========================================================================
   NeuroLex Production Frontend — Modular Vanilla ES2022 Architecture
   Layers:
     1. State Store (auth, conversations, active, runtime, theme, ui, requests)
     2. Centralized API Client (timeout, abort, error normalization, same-origin)
     3. Validation & Security Guards (citations, controlled L2, M9 local retrieval)
     4. Safe DOM & Markdown Renderers (zero innerHTML)
     5. Shared UI Components (Toast, ConfirmDialog, EvidenceDrawer, Cards)
     6. Development-Only Fixture Transport (?fixture=1, disabled by default)
     7. Event Bindings & Bootstrap
   ========================================================================== */

const element = (id) => document.getElementById(id);
const urlParams = new URLSearchParams(location.search);

const NULL_FIELDS = ["sanction", "license_points", "license_point_rule_id", "legal_basis", "provenance"];
const SHA256_RE = /^[0-9a-f]{64}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const THEME_STORAGE_KEY = "neurolex_theme";

/* --------------------------------------------------------------------------
   1. Client-Side State Store
   -------------------------------------------------------------------------- */

const threads = [];
let active = null;
let operatingMode = urlParams.get("mode") === "m6" ? "m6" : "rc1";
const apiV1 = urlParams.get("api") === "v1";
const fixtureMode = urlParams.get("fixture") === "1";

const store = {
  auth: {
    authenticated: false,
    username: "",
    sessionExpired: false,
    loginPending: false,
  },
  conversations: {
    loading: false,
    listRequestSeq: 0,
    detailRequestSeq: 0,
  },
  runtime: {
    ready: "pending",
    label: "Đang kết nối",
    readinessChecks: null,
  },
  theme: "light",
  ui: {
    evidenceOpen: false,
    evidenceCitations: [],
    m6DomainsCatalog: [],
  },
};

// Collapse conversation history on small viewports by default and on resize
const mobileMq = matchMedia("(max-width: 767px)");
if (mobileMq.matches && element("conversation-list")) {
  element("conversation-list").open = false;
}
mobileMq.addEventListener("change", (event) => {
  const details = element("conversation-list");
  if (details) details.open = !event.matches;
});

/* --------------------------------------------------------------------------
   Theme Manager (Light / Dark Mode with client preference persistence)
   -------------------------------------------------------------------------- */

function resolveInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme, persist = false) {
  const next = theme === "dark" ? "dark" : "light";
  store.theme = next;
  document.documentElement.setAttribute("data-theme", next);
  const btn = element("theme-toggle");
  const label = element("theme-toggle-label");
  if (btn) {
    btn.setAttribute("aria-pressed", String(next === "dark"));
    btn.setAttribute("aria-label", next === "dark" ? "Chuyển sang giao diện sáng" : "Chuyển sang giao diện tối");
  }
  if (label) {
    label.textContent = next === "dark" ? "Giao diện sáng" : "Giao diện tối";
  }
  if (persist) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Non-fatal if storage is unavailable.
    }
  }
}

/* --------------------------------------------------------------------------
   Shared UI Feedback: Toast & ConfirmDialog
   -------------------------------------------------------------------------- */

function showToast(message) {
  const region = element("nl-toast-region");
  if (!region || !message) return;
  const toast = document.createElement("div");
  toast.className = "nl-toast";
  toast.textContent = message;
  region.append(toast);
  setTimeout(() => {
    toast.remove();
  }, 3200);
}

let activeConfirmResolver = null;
let lastFocusedBeforeModal = null;

function openConfirmDialog({ title, description, confirmLabel = "Xác nhận" }) {
  const overlay = element("nl-confirm-overlay");
  if (!overlay) return Promise.resolve(true);
  lastFocusedBeforeModal = document.activeElement;
  element("nl-confirm-title").textContent = title;
  element("nl-confirm-desc").textContent = description;
  element("nl-confirm-ok").textContent = confirmLabel;
  overlay.hidden = false;
  element("nl-confirm-cancel").focus();
  return new Promise((resolve) => {
    activeConfirmResolver = resolve;
  });
}

function closeConfirmDialog(accepted) {
  const overlay = element("nl-confirm-overlay");
  if (overlay) overlay.hidden = true;
  const resolver = activeConfirmResolver;
  activeConfirmResolver = null;
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
    lastFocusedBeforeModal.focus();
  }
  lastFocusedBeforeModal = null;
  if (resolver) resolver(Boolean(accepted));
}

function connection(label, state) {
  store.runtime.label = label;
  store.runtime.ready = state;
  const badge = element("connection");
  if (!badge) return;
  badge.textContent = label;
  badge.dataset.ready = state;
}

/* --------------------------------------------------------------------------
   2. Centralized API Client
   -------------------------------------------------------------------------- */

const ApiClient = {
  async request(path, options = {}) {
    const timeoutMs = options.timeoutMs || 8000;
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new DOMException("Timeout", "TimeoutError")), timeoutMs);
    if (options.signal) {
      if (options.signal.aborted) {
        clearTimeout(timer);
        controller.abort(options.signal.reason);
      } else {
        options.signal.addEventListener("abort", () => controller.abort(options.signal.reason), { once: true });
      }
    }
    try {
      const response = await fetch(path, {
        method: options.method || "GET",
        body: options.body,
        credentials: "same-origin",
        headers,
        signal: controller.signal,
      });
      let data = null;
      const contentType = response.headers.get("content-type") || "";
      if (response.status !== 204 && contentType.includes("application/json")) {
        try {
          data = await response.json();
        } catch {
          data = null;
        }
      }
      return {
        ok: response.ok,
        status: response.status,
        data,
        errorCode: data?.error?.code || null,
        errorMessage: data?.error?.message || null,
      };
    } catch (error) {
      const isTimeout = error?.name === "TimeoutError" || controller.signal.reason?.name === "TimeoutError";
      const isAbort = error?.name === "AbortError" && !isTimeout;
      return {
        ok: false,
        status: 0,
        data: null,
        errorCode: isTimeout ? "TIMEOUT" : (isAbort ? "ABORTED" : "NETWORK_ERROR"),
        errorMessage: isTimeout
          ? "Yêu cầu hết thời gian chờ. Bạn có thể gửi lại cùng tin nhắn."
          : "Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.",
      };
    } finally {
      clearTimeout(timer);
    }
  },
};

/* --------------------------------------------------------------------------
   3. Security & Contract Validators (Preserved from Codex Contract)
   -------------------------------------------------------------------------- */

function hasFiveNull(payload) {
  return Boolean(payload && typeof payload === "object" && NULL_FIELDS.every((field) => payload[field] === null));
}

function validateVerifiedCitations(citations) {
  if (!Array.isArray(citations) || citations.length === 0) return false;
  for (const citation of citations) {
    if (!citation || typeof citation !== "object") return false;
    if (typeof citation.document_id !== "string" || !citation.document_id || citation.document_id.startsWith("TOY_")) {
      return false;
    }
    if (
      typeof citation.provision_id !== "string" || !citation.provision_id
      || typeof citation.version_id !== "string" || !citation.version_id
      || typeof citation.document_number !== "string" || !citation.document_number
      || typeof citation.article !== "string" || !citation.article
      || typeof citation.clause !== "string" || !citation.clause
      || (citation.point !== null && (typeof citation.point !== "string" || !citation.point))
      || typeof citation.applicable_date !== "string" || !ISO_DATE_RE.test(citation.applicable_date)
      || typeof citation.evidence_sha256 !== "string" || !SHA256_RE.test(citation.evidence_sha256)
      || !Number.isInteger(citation.page_start) || !Number.isInteger(citation.page_end)
      || citation.page_start < 1 || citation.page_end < citation.page_start
      || typeof citation.source_url !== "string"
    ) {
      return false;
    }
    if (citation.excerpt !== undefined && (typeof citation.excerpt !== "string" || !citation.excerpt.trim())) {
      return false;
    }
    let parsed;
    try {
      parsed = new URL(citation.source_url);
    } catch {
      return false;
    }
    if (
      parsed.protocol !== "https:" || !parsed.hostname || parsed.hostname === "example.invalid"
      || parsed.username || parsed.password || parsed.port
    ) {
      return false;
    }
  }
  return true;
}

function validateControlledExplanation(result) {
  if (
    !result || typeof result !== "object"
    || result.action !== "CONTROLLED_EXPLANATION"
    || (
      result.response_mode !== "TEST_ONLY_CONTROLLED_PROTOTYPE_OUTPUT"
      && result.response_mode !== "TEST_FIXTURE_NOT_OPERATING_APPROVAL"
      && result.response_mode !== "CONTROLLED_PROTOTYPE_OUTPUT"
    )
    || (result.claim_id !== "D2-RC05-01" && result.claim_id !== "D2-RC06-01")
    || !hasFiveNull(result)
    || !Array.isArray(result.citations) || result.citations.length !== 0
    || typeof result.message !== "string" || !result.message.trim()
    || result.exact_explanation !== result.message
    || typeof result.prototype_warning !== "string" || !result.prototype_warning.trim()
    || typeof result.event_date !== "string" || !ISO_DATE_RE.test(result.event_date)
    || result.supported_event_interval !== "01/01/2025 – 30/06/2026"
  ) {
    return false;
  }
  const cit = result.prototype_citation;
  if (
    !cit || typeof cit !== "object"
    || cit.classification !== "RESEARCH_PROTOTYPE_CITATION"
    || cit.document_id !== "LAW_36_2024"
    || cit.document_number !== "36/2024/QH15"
    || cit.provision_id !== "LAW_36_2024_ART_11_CL_4_PT_B"
    || cit.version_id !== "LAW_36_2024_ART_11_CL_4_PT_B_COMP_2025_REV1"
    || cit.applicable_date !== result.event_date
    || typeof cit.display_label !== "string" || !cit.display_label.trim()
    || typeof cit.source_span !== "string" || !cit.source_span.trim()
    || !Number.isInteger(cit.page_start) || !Number.isInteger(cit.page_end)
    || cit.page_start !== 11 || cit.page_end !== 12
    || typeof cit.source_sha256 !== "string" || !SHA256_RE.test(cit.source_sha256)
    || typeof cit.evidence_sha256 !== "string" || !SHA256_RE.test(cit.evidence_sha256)
    || typeof cit.source_url !== "string"
  ) {
    return false;
  }
  try {
    const parsed = new URL(cit.source_url);
    return parsed.protocol === "https:" && parsed.hostname !== "example.invalid" && !parsed.username && !parsed.password && !parsed.port;
  } catch {
    return false;
  }
}

function validateLocalRetrievalResult(payload) {
  const result = payload?.result;
  if (
    payload?.mode !== "LOCAL_RETRIEVAL_TEST_ONLY"
    || !result || typeof result !== "object"
    || result.status !== "OK"
    || !["P2", "P4"].includes(result.profile_id)
    || result.snapshot_id !== "m7-trafficlaw-corpus-v1"
    || typeof result.manifest_sha256 !== "string" || !SHA256_RE.test(result.manifest_sha256)
    || result.temporal_filter_applied !== false
    || !Array.isArray(result.candidates) || result.candidates.length > 120
  ) {
    throw new TypeError("Unexpected local retrieval response");
  }
  const seen = new Set();
  const candidates = result.candidates.map((candidate) => {
    if (
      !candidate || typeof candidate !== "object"
      || typeof candidate.vid !== "string" || !candidate.vid.trim()
      || candidate.vid.length > 256 || /[\u0000-\u0020\u007f]/.test(candidate.vid)
      || seen.has(candidate.vid)
      || typeof candidate.rrf_score !== "number" || !Number.isFinite(candidate.rrf_score)
      || candidate.rrf_score < 0
    ) {
      throw new TypeError("Unexpected local retrieval candidate");
    }
    seen.add(candidate.vid);
    return { vid: candidate.vid, rrfScore: candidate.rrf_score };
  });
  return {
    profileId: result.profile_id,
    snapshotId: result.snapshot_id,
    manifestSha256: result.manifest_sha256,
    candidates,
  };
}

/* --------------------------------------------------------------------------
   4. Safe DOM & Markdown Renderers (Zero innerHTML)
   -------------------------------------------------------------------------- */

function appendInlineFormattedText(parent, line) {
  // Strictly parses **bold** and `code` into safe DOM nodes; HTML tags remain literal text.
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match;
  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parent.append(document.createTextNode(line.slice(lastIndex, match.index)));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      const strong = document.createElement("strong");
      strong.textContent = token.slice(2, -2);
      parent.append(strong);
    } else if (token.startsWith("`") && token.endsWith("`")) {
      const code = document.createElement("code");
      code.textContent = token.slice(1, -1);
      parent.append(code);
    }
    lastIndex = tokenRe.lastIndex;
  }
  if (lastIndex < line.length) {
    parent.append(document.createTextNode(line.slice(lastIndex)));
  }
}

function renderSafeAssistantBody(text) {
  const container = document.createElement("div");
  container.className = "nl-msg-body";
  const lines = String(text || "").split("\n");
  let activeList = null;

  const flushList = () => {
    if (activeList) {
      container.append(activeList);
      activeList = null;
    }
  };

  for (const rawLine of lines) {
    const bulletMatch = rawLine.match(/^\s*[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (!activeList || activeList.tagName !== "UL") {
        flushList();
        activeList = document.createElement("ul");
      }
      const li = document.createElement("li");
      appendInlineFormattedText(li, bulletMatch[1]);
      activeList.append(li);
      continue;
    }
    flushList();
    if (!rawLine.trim()) continue;
    const p = document.createElement("p");
    appendInlineFormattedText(p, rawLine);
    container.append(p);
  }
  flushList();

  if (!container.childNodes.length) {
    const p = document.createElement("p");
    p.textContent = String(text || "");
    container.append(p);
  }
  return container;
}

/* --------------------------------------------------------------------------
   5. Shared AI & Evidence UI Components
   -------------------------------------------------------------------------- */

function openEvidenceDrawer(citations) {
  store.ui.evidenceCitations = Array.isArray(citations) ? citations : [];
  store.ui.evidenceOpen = true;
  renderEvidenceDrawer();
  const closeBtn = element("evidence-close");
  if (closeBtn) closeBtn.focus();
}

function closeEvidenceDrawer() {
  store.ui.evidenceOpen = false;
  renderEvidenceDrawer();
  const toggleBtn = element("evidence-toggle");
  if (toggleBtn && !toggleBtn.hidden) toggleBtn.focus();
}

function renderEvidenceDrawer() {
  const drawer = element("evidence-drawer");
  const body = element("evidence-drawer-body");
  const toggle = element("evidence-toggle");
  const badge = element("evidence-count-badge");
  if (!drawer || !body) return;

  const threadCitations = collectActiveThreadCitations();
  const displayList = store.ui.evidenceCitations.length > 0 ? store.ui.evidenceCitations : threadCitations;

  if (toggle && badge) {
    badge.textContent = String(threadCitations.length);
    toggle.hidden = threadCitations.length === 0;
    toggle.setAttribute("aria-expanded", String(store.ui.evidenceOpen));
  }

  drawer.hidden = !store.ui.evidenceOpen;
  if (!store.ui.evidenceOpen) return;

  body.replaceChildren();
  if (!displayList.length) {
    const empty = document.createElement("p");
    empty.className = "nl-empty-state";
    empty.textContent = "Chưa có căn cứ pháp lý nào được máy chủ cung cấp cho hội thoại này.";
    body.append(empty);
    return;
  }

  for (const cit of displayList) {
    const card = document.createElement("article");
    card.className = "nl-evidence-item";

    const title = document.createElement("h3");
    title.className = "nl-evidence-item-title";
    if (cit.display_label) {
      title.textContent = cit.display_label;
    } else {
      const point = cit.point ? `, điểm ${cit.point}` : "";
      title.textContent = `${cit.document_number} · Điều ${cit.article}, khoản ${cit.clause}${point}`;
    }
    card.append(title);

    const dl = document.createElement("dl");
    dl.className = "nl-evidence-dl";
    const addRow = (k, v) => {
      if (!v) return;
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = String(v);
      dl.append(dt, dd);
    };
    addRow("Mã văn bản", cit.document_id);
    addRow("Số hiệu", cit.document_number);
    addRow("Điều khoản", cit.article ? `Điều ${cit.article}${cit.clause ? `, khoản ${cit.clause}` : ""}${cit.point ? `, điểm ${cit.point}` : ""}` : cit.source_span);
    addRow("Ngày áp dụng", cit.applicable_date);
    if (Number.isInteger(cit.page_start)) {
      const pages = cit.page_end && cit.page_end !== cit.page_start
        ? `Trang ${cit.page_start}–${cit.page_end}`
        : `Trang ${cit.page_start}`;
      addRow("Trang nguồn", pages);
    }
    addRow("Trạng thái nguồn", cit.classification || (cit.evidence_sha256 ? "Có mã băm kiểm chứng (SHA-256)" : "Do máy chủ cung cấp"));
    if (cit.evidence_sha256) addRow("SHA-256", cit.evidence_sha256.slice(0, 16) + "…");
    card.append(dl);

    if (typeof cit.excerpt === "string" && cit.excerpt.trim()) {
      const quote = document.createElement("blockquote");
      quote.className = "nl-evidence-quote";
      quote.textContent = cit.excerpt;
      card.append(quote);
    }

    if (typeof cit.source_url === "string") {
      try {
        const parsed = new URL(cit.source_url);
        if (parsed.protocol === "https:" && parsed.hostname && parsed.hostname !== "example.invalid") {
          const link = document.createElement("a");
          link.className = "nl-evidence-link";
          link.href = parsed.href;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = `Mở nguồn chính thức (${parsed.hostname})`;
          card.append(link);
        }
      } catch {
        // Ignore invalid URLs safely.
      }
    }
    body.append(card);
  }
}

function collectActiveThreadCitations() {
  if (!active || !Array.isArray(active.messages)) return [];
  const all = [];
  for (const msg of active.messages) {
    if (msg.kind === "answer" && Array.isArray(msg.citations)) {
      all.push(...msg.citations);
    } else if (msg.kind === "controlled" && msg.citation) {
      all.push(msg.citation);
    }
  }
  return all;
}

function buildVerifiedCitationList(citations) {
  const container = document.createElement("div");
  container.className = "citations";
  for (const citation of citations) {
    const card = document.createElement("article");
    card.className = "citation-card";
    const link = document.createElement("a");
    link.href = new URL(citation.source_url).href;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    const point = citation.point ? `, điểm ${citation.point}` : "";
    link.textContent = `${citation.document_number}, Điều ${citation.article}, khoản ${citation.clause}${point}`;
    const meta = document.createElement("p");
    const pages = citation.page_start === citation.page_end
      ? `Trang ${citation.page_start}` : `Trang ${citation.page_start}–${citation.page_end}`;
    meta.textContent = `Ngày áp dụng: ${citation.applicable_date} · ${pages}`;
    card.append(link, meta);
    if (typeof citation.excerpt === "string" && citation.excerpt.trim()) {
      const quote = document.createElement("blockquote");
      quote.textContent = citation.excerpt;
      card.append(quote);
    }
    container.append(card);
  }
  const inspectBtn = document.createElement("button");
  inspectBtn.type = "button";
  inspectBtn.className = "nl-open-evidence-btn";
  inspectBtn.textContent = `Xem chi tiết căn cứ (${citations.length})`;
  inspectBtn.addEventListener("click", () => openEvidenceDrawer(citations));
  container.append(inspectBtn);
  return container;
}

function buildControlledExplanationCard(message) {
  const card = document.createElement("article");
  card.className = "controlled-card";
  const badges = document.createElement("div");
  badges.className = "controlled-badges";
  if (message.responseMode === "TEST_ONLY_CONTROLLED_PROTOTYPE_OUTPUT" || message.responseMode === "TEST_FIXTURE_NOT_OPERATING_APPROVAL") {
    const testBadge = document.createElement("span");
    testBadge.className = "badge-chip test-only";
    testBadge.textContent = message.responseMode === "TEST_FIXTURE_NOT_OPERATING_APPROVAL"
      ? "TEST_FIXTURE_NOT_OPERATING_APPROVAL (TEST-ONLY)"
      : "TEST-ONLY L2 CONTROLLED PROTOTYPE OUTPUT";
    badges.append(testBadge);
  }
  const claimBadge = document.createElement("span");
  claimBadge.className = "badge-chip";
  claimBadge.textContent = `Claim: ${message.claimId}`;
  const clsBadge = document.createElement("span");
  clsBadge.className = "badge-chip";
  clsBadge.textContent = message.citation.classification;
  badges.append(claimBadge, clsBadge);

  const link = document.createElement("a");
  link.href = new URL(message.citation.source_url).href;
  link.rel = "noopener noreferrer";
  link.target = "_blank";
  link.textContent = message.citation.display_label;

  const meta = document.createElement("p");
  meta.className = "controlled-meta";
  meta.textContent = `${message.citation.source_span} · Ngày sự kiện: ${message.eventDate} · Phạm vi hỗ trợ: ${message.supportedInterval} · Phương tiện: Ô tô, mô tô`;

  const warn = document.createElement("p");
  warn.className = "controlled-warning";
  warn.textContent = message.prototypeWarning;

  const inspectBtn = document.createElement("button");
  inspectBtn.type = "button";
  inspectBtn.className = "nl-open-evidence-btn";
  inspectBtn.textContent = "Xem chi tiết căn cứ";
  inspectBtn.addEventListener("click", () => openEvidenceDrawer([message.citation]));

  card.append(badges, link, meta, warn, inspectBtn);
  return card;
}

// Preserved global test helper for smoke.py isolated synthetic citation verification
function buildSyntheticAnswerCard(payload) {
  if (payload?.action !== "ANSWER" || payload.citations?.length !== 1 || typeof payload.message !== "string") {
    throw new TypeError("Invalid synthetic answer");
  }
  const citation = payload.citations[0];
  const url = new URL(citation.source_url);
  if (url.origin !== "https://example.invalid" || url.username || url.password
      || !citation.document_id?.startsWith("TOY_")) {
    throw new TypeError("Invalid synthetic citation");
  }
  const card = document.createElement("article");
  const label = document.createElement("strong");
  label.textContent = "Phản hồi tổng hợp dùng để kiểm thử";
  const message = document.createElement("p");
  message.textContent = payload.message;
  const link = document.createElement("a");
  link.href = url.href;
  link.rel = "noopener noreferrer";
  const point = citation.point ? `, điểm ${citation.point}` : "";
  link.textContent = `${citation.document_number}, Điều ${citation.article}, khoản ${citation.clause}${point}`;
  const timing = document.createElement("p");
  timing.textContent = `Ngày áp dụng: ${citation.applicable_date}`;
  card.append(label, message, link, timing);
  return card;
}
window.buildSyntheticAnswerCard = buildSyntheticAnswerCard;

function buildM6AnalysisCard(payload) {
  const card = document.createElement("div");
  card.className = "m6-card";

  const badges = document.createElement("div");
  badges.className = "controlled-badges";
  const statusChip = document.createElement("span");
  statusChip.className = "badge-chip test-only";
  statusChip.textContent = payload.evaluation_status || "M6";
  badges.append(statusChip);
  for (const dom of (payload.matched_domains || [])) {
    const c = document.createElement("span");
    c.className = "badge-chip";
    c.textContent = `${dom.domain_id} · ${dom.name}`;
    badges.append(c);
  }
  card.append(badges);

  if (payload.invalidation_notice) {
    const inv = document.createElement("div");
    inv.className = "m6-invalidation";
    inv.textContent = `Cập nhật/hủy kết luận cũ: ${payload.invalidation_notice}`;
    card.append(inv);
  }

  const factEntries = Object.entries(payload.extracted_facts || {});
  if (factEntries.length > 0) {
    const ft = document.createElement("div");
    ft.className = "m6-section-title";
    ft.textContent = "Dữ kiện trích xuất & hiệu lực";
    const fg = document.createElement("div");
    fg.className = "m6-facts-grid";
    for (const [k, v] of factEntries) {
      const chip = document.createElement("span");
      chip.className = "m6-fact-chip";
      chip.textContent = `${k}: ${String(v)}`;
      fg.append(chip);
    }
    card.append(ft, fg);
  }

  const cits = payload.evidence_citations || [];
  if (cits.length > 0) {
    const ct = document.createElement("div");
    ct.className = "m6-section-title";
    ct.textContent = "Căn cứ văn bản pháp luật gắn trang nguồn";
    const clist = document.createElement("div");
    clist.className = "m6-citations";
    for (const c of cits.slice(0, 5)) {
      const ci = document.createElement("div");
      ci.className = "m6-cit-item";
      const pg = c.page_start ? (c.page_end && c.page_end !== c.page_start ? `tr. ${c.page_start}–${c.page_end}` : `tr. ${c.page_start}`) : "KB nguồn";
      ci.textContent = `${c.so_hieu || c.document_id} · ${c.article || ""}${c.clause_point ? ` (${c.clause_point})` : ""} [${pg}]`;
      clist.append(ci);
    }
    card.append(ct, clist);
  }
  return card;
}

/* --------------------------------------------------------------------------
   Main UI Render Loop
   -------------------------------------------------------------------------- */

function updateCharCounter(text) {
  const counter = element("char-count");
  if (!counter) return;
  const len = (text || "").length;
  counter.textContent = `${len.toLocaleString("vi-VN")} / 4.000`;
}

function render() {
  const form = element("composer");
  const draft = element("message");
  const list = element("messages");
  const sendBtn = element("send");
  const authBlocked = (apiV1 || fixtureMode) && !store.auth.authenticated;

  element("title").textContent = active ? active.title : "Hội thoại mới";
  element("welcome").hidden = authBlocked || !active || active.messages.length > 0 || Boolean(active.loadingHistory);
  if (element("messages-loading")) {
    element("messages-loading").hidden = !active || !active.loadingHistory;
  }
  element("working").hidden = !active || !active.sending;
  element("problem").hidden = !active || !active.error;
  element("problem").textContent = active ? active.error : "";
  element("retry").hidden = !active || !active.pending || !active.retryable;
  element("retry").disabled = Boolean(active?.sending);

  form.hidden = authBlocked || !active || Boolean(active.pending || active.closed);
  const composerPane = form.closest(".composer-pane");
  if (composerPane) composerPane.hidden = authBlocked;
  if (sendBtn) {
    sendBtn.disabled = Boolean(active?.sending) || !(active?.draft || "").trim();
  }

  if (apiV1 || fixtureMode) {
    element("auth-panel").hidden = store.auth.authenticated;
    element("chat-stage").hidden = !store.auth.authenticated;
    element("new-chat").hidden = !store.auth.authenticated;
    element("logout").hidden = !store.auth.authenticated;
    element("local-retrieval-toggle").hidden = !store.auth.authenticated || fixtureMode;
    if (element("session-expired-notice")) {
      element("session-expired-notice").hidden = !store.auth.sessionExpired;
    }
    if (element("user-card")) {
      element("user-card").hidden = !store.auth.authenticated || !store.auth.username;
      if (store.auth.username) {
        element("user-name").textContent = store.auth.username;
        element("user-avatar").textContent = store.auth.username.slice(0, 1).toUpperCase();
      }
    }
    if (!store.auth.authenticated) {
      element("local-retrieval-panel").hidden = true;
      element("local-retrieval-toggle").setAttribute("aria-expanded", "false");
      store.ui.evidenceOpen = false;
    }
  }

  if (active && draft.value !== active.draft) {
    draft.value = active.draft;
  }
  updateCharCounter(active ? active.draft : "");

  // Conversation list + count + loading/empty states
  if (element("thread-count")) {
    element("thread-count").textContent = String(threads.length);
  }
  if (element("threads-loading")) {
    element("threads-loading").hidden = !store.conversations.loading;
  }
  if (element("threads-empty")) {
    element("threads-empty").hidden = store.conversations.loading || threads.length > 0;
  }

  const nav = document.createDocumentFragment();
  for (const thread of threads) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = thread.title;
    button.title = thread.title;
    if (thread === active) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      active = thread;
      store.ui.evidenceCitations = [];
      store.ui.evidenceOpen = false;
      render();
      if ((apiV1 || fixtureMode) && thread.conversationId && !thread.loaded) {
        void loadApiConversation(thread);
      }
    });
    nav.append(button);
  }
  element("threads").replaceChildren(nav);

  // Messages list
  const messagesFrag = document.createDocumentFragment();
  for (const message of (active ? active.messages : [])) {
    const item = document.createElement("li");
    item.className = message.role;
    if (message.kind) item.dataset.kind = message.kind;

    const header = document.createElement("div");
    header.className = "nl-msg-header";
    const tag = document.createElement("span");
    tag.className = "speaker";
    tag.textContent = message.label;
    header.append(tag);
    if (message.timeLabel) {
      const time = document.createElement("span");
      time.className = "nl-msg-time";
      time.textContent = message.timeLabel;
      header.append(time);
    }
    item.append(header);

    if (message.role === "user") {
      // Strictly literal escaped text for user input
      const text = document.createElement("p");
      text.textContent = message.text;
      item.append(text);
    } else {
      item.append(renderSafeAssistantBody(message.text));
    }

    if (message.kind === "controlled" && message.citation) {
      item.append(buildControlledExplanationCard(message));
    } else if (message.kind === "m6" && message.m6Payload) {
      item.append(buildM6AnalysisCard(message.m6Payload));
    } else if (message.kind === "answer" && Array.isArray(message.citations) && message.citations.length > 0) {
      item.append(buildVerifiedCitationList(message.citations));
    }
    messagesFrag.append(item);
  }
  list.replaceChildren(messagesFrag);

  renderEvidenceDrawer();

  const timeline = element("timeline");
  if (timeline) timeline.scrollTop = timeline.scrollHeight;
}

function formatNowLabel(epochSeconds = null) {
  const date = epochSeconds ? new Date(epochSeconds * 1000) : new Date();
  return date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
}

function startChat() {
  active = {
    title: "Hội thoại mới",
    draft: "",
    messages: [],
    pending: null,
    sending: false,
    loadingHistory: false,
    retryable: false,
    closed: false,
    error: "",
    state: { session_id: null, event_id: null, state_revision: 0 },
    conversationId: null,
    loaded: true,
  };
  threads.unshift(active);
  store.ui.evidenceCitations = [];
  store.ui.evidenceOpen = false;
  render();
  if ((!apiV1 && !fixtureMode) || store.auth.authenticated) {
    element("message").focus();
  }
}

function issue(thread, message, retryable) {
  thread.error = message;
  thread.retryable = retryable;
  thread.closed = !retryable;
}

function handleSessionExpired(messageText = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.") {
  store.auth.authenticated = false;
  store.auth.username = "";
  store.auth.sessionExpired = true;
  connection("Cần đăng nhập", "no");
  const feedback = element("login-feedback");
  if (feedback) {
    feedback.textContent = messageText;
    feedback.hidden = false;
  }
  render();
  element("login-username")?.focus();
}

/* --------------------------------------------------------------------------
   M9 Local Retrieval Panel (Preserved 100% from Codex)
   -------------------------------------------------------------------------- */

function appendLocalRetrievalMetadata(container, label, value) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.textContent = value;
  container.append(term, description);
}

function renderLocalRetrievalResult(result) {
  const metadata = element("local-retrieval-meta");
  const candidates = element("local-retrieval-candidates");
  metadata.replaceChildren();
  candidates.replaceChildren();

  appendLocalRetrievalMetadata(metadata, "Hồ sơ do máy chủ chọn", result.profileId);
  appendLocalRetrievalMetadata(metadata, "Snapshot", result.snapshotId);
  appendLocalRetrievalMetadata(metadata, "SHA-256 manifest", result.manifestSha256);
  appendLocalRetrievalMetadata(metadata, "Lọc thời gian", "Không áp dụng");
  element("local-retrieval-count").textContent = `${result.candidates.length} ứng viên RRF`;

  for (const candidate of result.candidates) {
    const item = document.createElement("li");
    const vid = document.createElement("code");
    vid.textContent = candidate.vid;
    const score = document.createElement("span");
    score.textContent = `Điểm RRF: ${candidate.rrfScore.toPrecision(6)}`;
    item.append(vid, score);
    candidates.append(item);
  }
  element("local-retrieval-output").hidden = false;
}

function localRetrievalErrorMessage(status) {
  if (status === 400) return "Truy vấn hoặc ngày sự kiện chưa hợp lệ. Hãy kiểm tra hai trường rồi thử lại.";
  if (status === 401) return "Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.";
  if (status === 404) return "Endpoint chỉ có ở máy chủ local đã bật M9 retrieval và bind vào loopback.";
  if (status === 503) return "Runtime retrieval chưa sẵn sàng hoặc artifact local chưa được xác minh.";
  return "Không thể chạy phép truy xuất local. Hãy thử lại sau.";
}

function bindLocalRetrievalPanel() {
  const toggle = element("local-retrieval-toggle");
  const panel = element("local-retrieval-panel");
  const form = element("local-retrieval-form");
  const submit = element("local-retrieval-submit");
  const status = element("local-retrieval-status");
  const output = element("local-retrieval-output");

  toggle.addEventListener("click", () => {
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) element("local-retrieval-query").focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = element("local-retrieval-query").value.trim();
    const eventDate = element("local-retrieval-event-date").value;
    const parsedDate = new Date(`${eventDate}T00:00:00Z`);
    if (
      !query || query.length > 4000
      || !ISO_DATE_RE.test(eventDate)
      || Number(eventDate.slice(0, 4)) < 1
      || !Number.isFinite(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== eventDate
    ) {
      status.setAttribute("role", "alert");
      status.textContent = "Nhập truy vấn và ngày sự kiện hợp lệ trước khi gửi.";
      return;
    }

    form.setAttribute("aria-busy", "true");
    submit.disabled = true;
    status.setAttribute("role", "status");
    status.textContent = "Đang truy xuất trên runtime local…";
    output.hidden = true;

    const res = await ApiClient.request("/api/v1/local/retrieval", {
      method: "POST",
      body: JSON.stringify({ query, event_date: eventDate }),
      timeoutMs: 12000,
    });

    if (res.status === 0) {
      status.setAttribute("role", "alert");
      status.textContent = "Không kết nối được tới máy chủ local. Hãy kiểm tra máy chủ rồi thử lại.";
      form.removeAttribute("aria-busy");
      submit.disabled = false;
      return;
    }

    if (!res.ok) {
      status.setAttribute("role", "alert");
      status.textContent = localRetrievalErrorMessage(res.status);
      if (res.status === 401) {
        panel.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
        handleSessionExpired(status.textContent);
      }
      form.removeAttribute("aria-busy");
      submit.disabled = false;
      return;
    }

    try {
      const result = validateLocalRetrievalResult(res.data);
      renderLocalRetrievalResult(result);
      status.setAttribute("role", "status");
      status.textContent = `Hoàn tất: ${result.candidates.length} ứng viên RRF. Bộ lọc thời gian chưa chạy.`;
    } catch {
      status.setAttribute("role", "alert");
      status.textContent = "Phản hồi runtime không đúng hợp đồng local retrieval; kết quả bị ẩn.";
      output.hidden = true;
    } finally {
      form.removeAttribute("aria-busy");
      submit.disabled = false;
    }
  });
}

/* --------------------------------------------------------------------------
   6. Development-Only Fixture Mode (?fixture=1, strictly disabled by default)
   -------------------------------------------------------------------------- */

const fixtureStore = {
  conversations: [
    {
      id: "11111111-1111-4111-8111-111111111111",
      title: "Mẫu kiểm thử: Đèn vàng giao lộ",
      created_at: Math.floor(Date.now() / 1000) - 600,
      updated_at: Math.floor(Date.now() / 1000) - 300,
      messages: [
        { role: "user", message_id: "22222222-2222-4222-8222-222222222221", text: "Tôi đi ô tô tới vạch khi đèn chuyển vàng.", created_at: Math.floor(Date.now() / 1000) - 500 },
      ],
    },
  ],
};

async function handleFixtureChat(thread) {
  await new Promise((r) => setTimeout(r, 80));
  const msg = thread.pending.message.toLowerCase();
  if (msg.includes("[rate_limit]")) {
    issue(thread, "Đã gửi quá nhiều yêu cầu (HTTP 429). Hãy chờ một chút rồi thử lại.", true);
    return;
  }
  if (msg.includes("[runtime_503]")) {
    connection("Runtime chưa sẵn sàng (503)", "no");
    issue(thread, "Runtime chưa sẵn sàng (HTTP 503). Tin nhắn vẫn có thể được gửi lại.", true);
    return;
  }
  if (msg.includes("[timeout]")) {
    connection("Phản hồi chậm", "no");
    issue(thread, "Yêu cầu hết thời gian chờ. Bạn có thể gửi lại cùng tin nhắn.", true);
    return;
  }
  if (msg.includes("[expired]")) {
    handleSessionExpired("Phiên kiểm thử đã hết hạn (HTTP 401). Vui lòng đăng nhập lại.");
    return;
  }
  if (msg.includes("[followup]")) {
    thread.messages.push({
      role: "assistant",
      kind: "followup",
      label: "Cần bổ sung",
      timeLabel: formatNowLabel(),
      text: "Vui lòng bổ sung loại phương tiện và vị trí xe so với vạch dừng tại thời điểm đèn chuyển vàng.",
    });
    thread.pending = null;
    thread.retryable = false;
    return;
  }
  if (msg.includes("[abstain]")) {
    thread.messages.push({
      role: "assistant",
      kind: "abstain",
      label: "Chưa thể kết luận",
      timeLabel: formatNowLabel(),
      text: "Hệ thống chưa đủ căn cứ hoặc câu hỏi nằm ngoài phạm vi văn bản được xác minh để đưa ra kết luận.",
    });
    thread.pending = null;
    thread.retryable = false;
    return;
  }
  if (msg.includes("[answer]")) {
    const sampleCitation = {
      document_id: "LAW_36_2024_FIXTURE",
      provision_id: "LAW_36_2024_ART_11_CL_4_PT_B",
      version_id: "LAW_36_2024_ART_11_CL_4_PT_B_V1",
      document_number: "36/2024/QH15",
      article: "11",
      clause: "4",
      point: "b",
      applicable_date: "2025-01-01",
      source_url: "https://vbpl.vn/TW/Pages/vbpq-toanvan.aspx?ItemID=168857",
      page_start: 11,
      page_end: 12,
      evidence_sha256: "a".repeat(64),
      excerpt: "Trích đoạn mô phỏng kiểm thử UI trích dẫn (không dùng thay thế nguồn xác minh thực).",
    };
    thread.messages.push({
      role: "assistant",
      kind: "answer",
      label: "Giải thích có trích dẫn (Fixture Mock)",
      timeLabel: formatNowLabel(),
      text: "**Phản hồi mô phỏng kiểm thử giao diện**\n- Trình bày Markdown an toàn không dùng HTML thô.\n- Kèm thẻ trích dẫn và bảng căn cứ kiểm chứng.",
      citations: [sampleCitation],
    });
    thread.pending = null;
    thread.retryable = false;
    return;
  }
  // Default fixture behavior mirrors Codex default-deny LEGAL_ANSWER_BLOCKED
  thread.messages.push({
    role: "assistant",
    kind: "blocked",
    label: "Cổng trả lời pháp lý đang khóa",
    timeLabel: formatNowLabel(),
    text: "Chức năng trả lời pháp lý chưa được phê duyệt. Câu hỏi đã được lưu trong lịch sử hội thoại.",
  });
  thread.pending = null;
  thread.retryable = false;
}

/* --------------------------------------------------------------------------
   API v1 Flows (Conversations, Chat, Auth, Readiness)
   -------------------------------------------------------------------------- */

async function loadApiConversation(thread) {
  if (!thread.conversationId || !store.auth.authenticated) return;
  if (fixtureMode) {
    const found = fixtureStore.conversations.find((c) => c.id === thread.conversationId);
    if (found) {
      thread.title = found.title;
      thread.messages = found.messages.map((m) => ({
        role: m.role,
        kind: m.role === "user" ? "user" : "blocked",
        label: m.role === "user" ? "Bạn" : "Hệ thống",
        text: m.text,
        timeLabel: formatNowLabel(m.created_at),
      }));
      thread.loaded = true;
      render();
    }
    return;
  }

  const reqSeq = ++store.conversations.detailRequestSeq;
  thread.loadingHistory = true;
  render();

  const res = await ApiClient.request(`/api/v1/conversations/${encodeURIComponent(thread.conversationId)}`, {
    timeoutMs: 8000,
  });

  // Race-condition guard: ignore stale responses if user opened another thread
  if (reqSeq !== store.conversations.detailRequestSeq) {
    thread.loadingHistory = false;
    return;
  }

  thread.loadingHistory = false;
  if (res.status === 401) {
    handleSessionExpired();
    return;
  }
  if (!res.ok || !res.data) {
    issue(thread, res.errorMessage || "Không thể tải lịch sử hội thoại. Hãy thử lại.", true);
    render();
    return;
  }

  const conversation = res.data;
  thread.title = conversation.title;
  thread.messages = (conversation.messages || []).map((message) => ({
    role: message.role,
    kind: message.role === "user" ? "user" : "blocked",
    label: message.role === "user" ? "Bạn" : "Hệ thống",
    text: message.text,
    timeLabel: message.created_at ? formatNowLabel(message.created_at) : "",
  }));
  thread.loaded = true;
  render();
}

async function loadApiConversationList(preferredId = null) {
  const reqSeq = ++store.conversations.listRequestSeq;
  store.conversations.loading = true;
  render();

  if (fixtureMode) {
    store.conversations.loading = false;
    const mapped = fixtureStore.conversations.map((record) => ({
      title: record.title,
      draft: "",
      messages: [],
      pending: null,
      sending: false,
      loadingHistory: false,
      retryable: false,
      closed: false,
      error: "",
      state: {},
      conversationId: record.id,
      loaded: false,
    }));
    threads.splice(0, threads.length, ...mapped);
    active = threads[0] || null;
    if (!active) startChat();
    render();
    if (active?.conversationId && !active.loaded) await loadApiConversation(active);
    return;
  }

  const priorActive = active;
  const priorId = preferredId || priorActive?.conversationId || null;
  const previous = new Map(threads.filter((t) => t.conversationId).map((t) => [t.conversationId, t]));
  const localDrafts = threads.filter(
    (t) => !t.conversationId && (t.messages.length > 0 || (t.draft && t.draft.trim()) || t.pending),
  );

  const res = await ApiClient.request("/api/v1/conversations", { timeoutMs: 8000 });
  if (reqSeq !== store.conversations.listRequestSeq) return;
  store.conversations.loading = false;

  if (res.status === 401) {
    handleSessionExpired();
    return;
  }
  if (!res.ok || !res.data) {
    showToast("Không thể tải danh sách hội thoại từ máy chủ.");
    render();
    return;
  }

  const conversations = (res.data.conversations || []).map((record) => {
    const existing = previous.get(record.id);
    const thread = existing || {
      title: record.title,
      draft: "",
      messages: [],
      pending: null,
      sending: false,
      loadingHistory: false,
      retryable: false,
      closed: false,
      error: "",
      state: {},
      conversationId: record.id,
      loaded: false,
    };
    thread.title = record.title;
    thread.conversationId = record.id;
    return thread;
  });

  threads.splice(0, threads.length, ...localDrafts, ...conversations);
  active = conversations.find((t) => t.conversationId === priorId)
    || (localDrafts.includes(priorActive) ? priorActive : null)
    || conversations[0]
    || localDrafts[0]
    || null;
  if (!active) startChat();
  render();
  if (active.conversationId && !active.loaded) {
    await loadApiConversation(active);
  }
}

async function sendApiV1Pending(thread) {
  if (!store.auth.authenticated) {
    issue(thread, "Đăng nhập để tiếp tục gửi tin nhắn.", true);
    return;
  }
  if (fixtureMode) {
    if (!thread.conversationId) {
      thread.conversationId = crypto.randomUUID();
      thread.loaded = true;
    }
    await handleFixtureChat(thread);
    return;
  }

  if (!thread.conversationId) {
    const created = await ApiClient.request("/api/v1/conversations", {
      method: "POST",
      body: JSON.stringify({ title: thread.title.slice(0, 80) || "Hội thoại mới" }),
      timeoutMs: 8000,
    });
    if (created.status === 401) {
      handleSessionExpired("Phiên đăng nhập đã hết hạn. Đăng nhập lại để gửi tiếp.");
      issue(thread, "Phiên đăng nhập đã hết hạn. Đăng nhập lại để gửi tiếp.", true);
      return;
    }
    if (created.status === 429) {
      issue(thread, created.errorMessage || "Đã đạt giới hạn tạo hội thoại. Hãy thử lại sau.", true);
      return;
    }
    if (!created.ok || !created.data?.id) {
      issue(thread, created.errorMessage || "Không thể tạo hội thoại. Bạn có thể thử gửi lại.", true);
      return;
    }
    thread.conversationId = created.data.id;
    thread.loaded = true;
  }

  const res = await ApiClient.request("/api/v1/chat", {
    method: "POST",
    body: JSON.stringify({
      conversation_id: thread.conversationId,
      message_id: thread.pending.message_id,
      message: thread.pending.message,
    }),
    timeoutMs: 15000,
  });

  if (res.status === 0) {
    connection(res.errorCode === "TIMEOUT" ? "Phản hồi chậm" : "Mất kết nối", "no");
    issue(thread, res.errorMessage, true);
    return;
  }

  if (res.status === 503) {
    if (res.errorCode === "LEGAL_ANSWER_BLOCKED") {
      thread.messages.push({
        role: "assistant",
        kind: "blocked",
        label: "Cổng trả lời pháp lý đang khóa",
        timeLabel: formatNowLabel(),
        text: res.errorMessage || "Chức năng trả lời pháp lý chưa được phê duyệt. Câu hỏi đã được lưu trong lịch sử hội thoại.",
      });
      thread.pending = null;
      thread.retryable = false;
      connection("Trả lời đang khóa", "no");
    } else {
      connection("Runtime chưa sẵn sàng", "no");
      issue(thread, res.errorMessage || "Runtime chưa sẵn sàng. Tin nhắn vẫn có thể được gửi lại.", true);
    }
    return;
  }

  if (res.status === 401) {
    handleSessionExpired("Phiên đăng nhập đã hết hạn. Đăng nhập lại để gửi tiếp.");
    issue(thread, "Phiên đăng nhập đã hết hạn. Đăng nhập lại để gửi tiếp.", true);
    return;
  }

  if (res.status === 429) {
    issue(thread, res.errorMessage || "Đã gửi quá nhiều yêu cầu. Hãy chờ một chút rồi thử lại.", true);
    return;
  }

  if (res.status === 400 || res.status === 409) {
    const original = thread.pending.message;
    thread.messages.pop();
    thread.pending = null;
    thread.draft = original;
    issue(thread, res.errorMessage || "Tin nhắn chưa đúng định dạng. Hãy kiểm tra rồi gửi lại.", false);
    return;
  }

  if (!res.ok) {
    issue(thread, res.errorMessage || "Backend chưa khả dụng. Hãy gửi lại khi đã kết nối.", true);
    return;
  }

  const result = res.data;
  if (result?.action === "ASK_FOLLOWUP" || result?.action === "ABSTAIN") {
    const kind = result.action === "ASK_FOLLOWUP" ? "followup" : "abstain";
    thread.messages.push({
      role: "assistant",
      kind,
      label: kind === "followup" ? "Cần bổ sung" : "Chưa thể kết luận",
      timeLabel: formatNowLabel(),
      text: result.message || "",
    });
    thread.pending = null;
    thread.retryable = false;
    connection("Đã kết nối", "yes");
    return;
  }

  if (result?.action !== "ANSWER" || !validateVerifiedCitations(result.citations) || !hasFiveNull(result)) {
    issue(thread, "Phản hồi chưa được xác minh và không được hiển thị như câu trả lời pháp lý.", false);
    return;
  }

  thread.messages.push({
    role: "assistant",
    kind: "answer",
    label: "Giải thích có trích dẫn",
    timeLabel: formatNowLabel(),
    text: result.message,
    citations: result.citations,
  });
  thread.pending = null;
  thread.retryable = false;
  connection("Đã kết nối", "yes");
}

function bindAuthUI() {
  const togglePwd = element("toggle-password");
  const pwdInput = element("login-password");
  if (togglePwd && pwdInput) {
    togglePwd.addEventListener("click", () => {
      const reveal = pwdInput.type === "password";
      pwdInput.type = reveal ? "text" : "password";
      togglePwd.setAttribute("aria-pressed", String(reveal));
      togglePwd.setAttribute("aria-label", reveal ? "Ẩn mật khẩu" : "Hiển thị mật khẩu");
      togglePwd.querySelector(".nl-eye-open").hidden = reveal;
      togglePwd.querySelector(".nl-eye-closed").hidden = !reveal;
    });
  }

  element("logout").addEventListener("click", async () => {
    if (fixtureMode) {
      store.auth.authenticated = false;
      store.auth.username = "";
      store.auth.sessionExpired = false;
      threads.splice(0, threads.length);
      active = null;
      startChat();
      connection("Fixture · Cần đăng nhập", "no");
      showToast("Đã đăng xuất phiên kiểm thử.");
      return;
    }

    const res = await ApiClient.request("/api/v1/auth/logout", {
      method: "POST",
      body: "{}",
      timeoutMs: 8000,
    });
    const logoutConfirmed = res.ok || res.status === 401;
    if (!logoutConfirmed) {
      showToast("Đăng xuất chưa được máy chủ xác nhận. Vui lòng thử lại.");
      return;
    }
    store.auth.authenticated = false;
    store.auth.username = "";
    store.auth.sessionExpired = false;
    threads.splice(0, threads.length);
    active = null;
    startChat();
    connection("Cần đăng nhập", "no");
    showToast("Đã đăng xuất an toàn.");
  });

  element("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (store.auth.loginPending) return;

    const username = element("login-username").value.trim();
    const password = element("login-password").value;
    const button = element("login-submit");
    const buttonText = element("login-submit-text");
    const feedback = element("login-feedback");

    feedback.hidden = true;
    if (!username || !password) {
      feedback.textContent = "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.";
      feedback.hidden = false;
      return;
    }

    store.auth.loginPending = true;
    button.disabled = true;
    if (buttonText) buttonText.textContent = "Đang xác thực…";

    try {
      if (fixtureMode) {
        await new Promise((r) => setTimeout(r, 80));
        if (password === "wrong-password") {
          feedback.textContent = "Tên đăng nhập hoặc mật khẩu không đúng (Fixture).";
          feedback.hidden = false;
          return;
        }
        store.auth.authenticated = true;
        store.auth.username = username;
        store.auth.sessionExpired = false;
        element("login-form").reset();
        connection("Fixture · Mock Mode", "yes");
        await loadApiConversationList();
        showToast(`Đã đăng nhập chế độ Fixture (${username}).`);
        return;
      }

      const res = await ApiClient.request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password }),
        timeoutMs: 8000,
      });

      if (res.status === 0) {
        feedback.textContent = "Không thể kết nối tới máy chủ. Hãy thử lại.";
        feedback.hidden = false;
        return;
      }

      if (!res.ok) {
        feedback.textContent = res.status === 429
          ? (res.errorMessage || "Quá nhiều lần đăng nhập. Hãy thử lại sau.")
          : (res.errorMessage || "Tên đăng nhập hoặc mật khẩu không đúng.");
        feedback.hidden = false;
        return;
      }

      store.auth.authenticated = true;
      store.auth.username = res.data?.user?.username || username;
      store.auth.sessionExpired = false;
      element("login-form").reset();
      connection("Đã đăng nhập · trả lời đang khóa", "no");
      await loadApiConversationList();
      showToast("Đăng nhập thành công.");
    } finally {
      store.auth.loginPending = false;
      button.disabled = false;
      if (buttonText) buttonText.textContent = "Đăng nhập";
      render();
    }
  });
}

async function initializeApiV1() {
  document.querySelector(".mode-switch").hidden = true;
  element("m6-domains-bar").hidden = true;
  element("history-note").textContent = "Lịch sử lưu trên máy chủ theo tài khoản.";
  element("top-context").textContent = "NeuroLex · API v1 · Mặc định khóa trả lời pháp lý";
  element("welcome-intro").textContent = "NeuroLex Workspace · API v1";
  element("welcome-desc").textContent = "Hội thoại được lưu bảo mật theo tài khoản. Cổng trả lời pháp lý vẫn đang khóa cho đến khi có phê duyệt và runtime đã xác minh.";
  element("scope").textContent = "Câu hỏi được lưu trong lịch sử tài khoản. Chức năng trả lời pháp lý công khai hiện chưa được kích hoạt.";

  if (fixtureMode) {
    element("fixture-banner").hidden = false;
    store.auth.authenticated = false;
    connection("Fixture · Cần đăng nhập", "no");
    bindAuthUI();
    render();
    element("login-username")?.focus();
    return;
  }

  bindLocalRetrievalPanel();
  bindAuthUI();

  const [live, ready, session] = await Promise.all([
    ApiClient.request("/health/live", { timeoutMs: 5000 }),
    ApiClient.request("/health/ready", { timeoutMs: 5000 }),
    ApiClient.request("/api/v1/auth/session", { timeoutMs: 5000 }),
  ]);

  store.runtime.readinessChecks = ready.data?.checks || null;

  if (!live.ok) {
    connection("Backend chưa sẵn sàng", "no");
    render();
    return;
  }

  if (session.ok && session.data?.authenticated) {
    store.auth.authenticated = true;
    store.auth.username = session.data.user?.username || "";
    const statusLabel = ready.ok ? "Đã kết nối · Sẵn sàng" : "Đã đăng nhập · trả lời đang khóa";
    connection(statusLabel, ready.ok ? "yes" : "no");
    render();
    await loadApiConversationList();
  } else {
    store.auth.authenticated = false;
    connection("Cần đăng nhập", "no");
    render();
    element("login-username")?.focus();
  }
}

/* --------------------------------------------------------------------------
   Unified Send Flow (API v1 / Fixture / RC00 / M6)
   -------------------------------------------------------------------------- */

async function sendPending(thread) {
  if (!thread || thread.sending || !thread.pending) return;
  thread.sending = true;
  thread.error = "";
  render();
  try {
    if (apiV1 || fixtureMode) {
      await sendApiV1Pending(thread);
      return;
    }

    if (operatingMode === "m6") {
      const res = await ApiClient.request("/m6/turn", {
        method: "POST",
        body: JSON.stringify({
          message: thread.pending.message,
          session_id: thread.state.m6_session_id || null,
        }),
        timeoutMs: 8000,
      });
      if (!res.ok || !res.data) {
        issue(thread, "Không thể kết nối tới M6 Extended Research engine.", true);
      } else {
        const result = res.data;
        thread.messages.push({
          role: "assistant",
          kind: "m6",
          label: `M6 Extended Research · ${result.evaluation_status}`,
          timeLabel: formatNowLabel(),
          text: result.reply_text,
          m6Payload: result,
        });
        thread.state.m6_session_id = result.session_id;
        thread.pending = null;
        thread.retryable = false;
        connection("M6 Research Sẵn sàng", "yes");
        renderM6DomainBar((result.matched_domains || []).map((d) => d.domain_id));
      }
      return;
    }

    const res = await ApiClient.request("/rc00/turn", {
      method: "POST",
      body: JSON.stringify(thread.pending),
      timeoutMs: 6500,
    });

    if (res.status === 0) {
      const timedOut = res.errorCode === "TIMEOUT";
      connection(timedOut ? "Phản hồi chậm" : "Mất kết nối", "no");
      issue(
        thread,
        timedOut
          ? "Yêu cầu hết thời gian chờ. Bạn có thể gửi lại cùng tin nhắn."
          : "Kết nối bị gián đoạn. Hãy thử gửi lại.",
        true,
      );
      return;
    }

    if (res.status === 409) {
      issue(thread, "Phiên đã hết hiệu lực. Hãy bắt đầu hội thoại mới để tiếp tục.", false);
    } else if (res.status === 400) {
      const original = thread.pending.message;
      thread.messages.pop();
      thread.pending = null;
      thread.draft = original;
      thread.error = "Tin nhắn chưa đúng định dạng hoặc quá dài. Hãy sửa rồi gửi lại.";
    } else if (res.status === 504) {
      connection("Phản hồi chậm", "no");
      issue(thread, "Hệ thống chưa phản hồi kịp. Bạn có thể gửi lại cùng tin nhắn.", true);
    } else if (!res.ok) {
      connection("Mất kết nối", "no");
      issue(thread, "Backend chưa khả dụng. Hãy gửi lại khi đã kết nối.", true);
    } else {
      const result = res.data;
      const isStandard = result?.action === "ASK_FOLLOWUP" || result?.action === "ABSTAIN";
      const isVerifiedAnswer = result?.action === "ANSWER" && validateVerifiedCitations(result.citations);
      const isControlled = validateControlledExplanation(result);
      if (
        (!isStandard && !isVerifiedAnswer && !isControlled)
        || !hasFiveNull(result)
        || typeof result.message !== "string" || !result.message.trim()
        || ((isStandard || isControlled) && (!Array.isArray(result.citations) || result.citations.length !== 0))
      ) {
        issue(thread, "Phản hồi không đúng định dạng. Hãy mở hội thoại mới để tiếp tục.", false);
        return;
      }
      const kind = isControlled
        ? "controlled"
        : (result.action === "ANSWER" ? "answer" : (result.action === "ASK_FOLLOWUP" ? "followup" : "abstain"));
      const label = kind === "controlled"
        ? "Giải thích Prototype (L2)"
        : (kind === "answer" ? "Giải thích có trích dẫn" : (kind === "followup" ? "Cần bổ sung" : "Chưa thể kết luận"));
      const eventChanged = thread.state.event_id && result.event_id
        && result.event_id !== thread.state.event_id;
      thread.messages.push({
        role: "assistant",
        kind,
        label: eventChanged ? `Sự kiện mới · ${label}` : label,
        timeLabel: formatNowLabel(),
        text: result.message,
        citations: isVerifiedAnswer ? result.citations : [],
        claimId: isControlled ? result.claim_id : null,
        responseMode: isControlled ? result.response_mode : null,
        citation: isControlled ? result.prototype_citation : null,
        prototypeWarning: isControlled ? result.prototype_warning : null,
        eventDate: isControlled ? result.event_date : null,
        supportedInterval: isControlled ? result.supported_event_interval : null,
      });
      thread.state = {
        session_id: result.session_id,
        event_id: result.event_id,
        state_revision: result.state_revision,
      };
      thread.pending = null;
      thread.retryable = false;
      connection("Đã kết nối", "yes");
    }
  } finally {
    thread.sending = false;
    render();
    if (active === thread && !thread.pending && !thread.closed && (!apiV1 || store.auth.authenticated)) {
      element("message").focus();
    }
  }
}

/* --------------------------------------------------------------------------
   Legacy RC1 / M6 Banner & Mode Helpers (Preserved)
   -------------------------------------------------------------------------- */

function updatePrototypeBanner(status) {
  const banner = element("prototype-banner");
  if (!banner) return;
  if (status && status.controlled_prototype_active === true) {
    const title = document.createElement("strong");
    title.textContent = status.test_only
      ? "Competition Research Prototype (L2) [TEST-ONLY / TEST_FIXTURE_NOT_OPERATING_APPROVAL]"
      : "Competition Research Prototype (L2) [CONTROLLED_DEMO_LOCAL]";
    const body = document.createTextNode(
      " — Nguyên mẫu nghiên cứu trình diễn có kiểm soát, chưa có thẩm định chuyên gia pháp luật độc lập. " +
      "Không phải tư vấn pháp lý chính thức, không xác minh sự kiện hoặc kết luận xử phạt. " +
      "Không sử dụng chatbot để quyết định thao tác lái xe trong thời gian thực. " +
      `(Phạm vi V1: ${status.supported_event_interval || "01/01/2025 – 30/06/2026"} · Phương tiện: Ô tô, mô tô)`
    );
    banner.replaceChildren(title, body);
  } else {
    const title = document.createElement("strong");
    title.textContent = "Chế độ mặc định (Default-Deny)";
    const body = document.createTextNode(
      " — Chưa kích hoạt trả lời pháp lý công khai; hệ thống chỉ hỏi làm rõ hoặc từ chối an toàn " +
      "(không trích dẫn, không kết luận xử phạt). Không sử dụng công cụ này để quyết định thao tác lái xe trong thời gian thực."
    );
    banner.replaceChildren(title, body);
  }
}

function renderM6DomainBar(activeDomainIds = []) {
  const bar = element("m6-domains-bar");
  if (!bar) return;
  bar.hidden = operatingMode !== "m6";
  if (operatingMode !== "m6") return;
  const activeSet = new Set(activeDomainIds);
  const frag = document.createDocumentFragment();
  for (const dom of store.ui.m6DomainsCatalog) {
    const pill = document.createElement("span");
    pill.className = activeSet.has(dom.domain_id) ? "m6-dom-pill active" : "m6-dom-pill";
    pill.title = dom.name;
    pill.textContent = `${dom.domain_id} ${dom.name}`;
    frag.append(pill);
  }
  bar.replaceChildren(frag);
}

function applyOperatingMode(mode) {
  operatingMode = mode === "m6" ? "m6" : "rc1";
  const btnRc1 = element("mode-rc1");
  const btnM6 = element("mode-m6");
  if (btnRc1) btnRc1.setAttribute("aria-pressed", String(operatingMode === "rc1"));
  if (btnM6) btnM6.setAttribute("aria-pressed", String(operatingMode === "m6"));
  const exRc1 = element("examples-rc1");
  const exM6 = element("examples-m6");
  if (exRc1) exRc1.hidden = operatingMode === "m6";
  if (exM6) exM6.hidden = operatingMode !== "m6";

  const topCtx = element("top-context");
  const wIntro = element("welcome-intro");
  const wDesc = element("welcome-desc");
  const banner = element("prototype-banner");
  if (operatingMode === "m6") {
    if (topCtx) topCtx.textContent = "M6 Extended Research Track · Bao phủ 18 nhóm nghiệp vụ (D01–D18) · QCVN 41:2024, TT 38/09/VBHN74, Luật 36/118, NĐ 168/238, XLVPHC 88/2025";
    if (wIntro) wIntro.textContent = "M6 Extended Research Prototype · 18 Nhóm nghiệp vụ";
    if (wDesc) wDesc.textContent = "Hỏi tự do các tình huống về đèn vàng/đỏ, tốc độ, sai làn, ngược chiều, nồng độ cồn, mũ bảo hiểm, dừng đỗ, vượt xe, khoảng cách an toàn, GPLX, thiết bị trẻ em, xe ưu tiên, tính mức phạt & phục hồi điểm.";
    if (banner) {
      banner.replaceChildren();
      const s = document.createElement("strong");
      s.textContent = "M6 Extended Research Prototype (18 Nhóm nghiệp vụ)";
      const t = document.createTextNode(" — Tách biệt hoàn toàn với Competition RC1; phân tích mức phạt/điểm thực nghiệm gắn trang nguồn. KHÔNG phải tư vấn pháp lý chính thức.");
      banner.append(s, t);
    }
    connection("M6 Research Sẵn sàng", "yes");
    renderM6DomainBar();
  } else {
    if (topCtx) topCtx.textContent = "NeuroLex · Phạm vi V1: 01/01/2025 – 30/06/2026 · Phương tiện: Ô tô, mô tô (Điều 11 Luật 36/2024/QH15)";
    if (wIntro) wIntro.textContent = "Đèn tín hiệu và vạch dừng";
    if (wDesc) wDesc.textContent = "Hãy mô tả diễn biến, ngày xảy ra sự việc và loại phương tiện nếu bạn nhớ. NeuroLex sẽ yêu cầu bổ sung dữ kiện còn thiếu hoặc thông báo giới hạn phạm vi một cách minh bạch.";
    renderM6DomainBar();
    ApiClient.request("/runtime-status", { timeoutMs: 5000 })
      .then((res) => { if (res.ok && res.data) updatePrototypeBanner(res.data); });
  }
}

/* --------------------------------------------------------------------------
   7. Global Event Bindings & Bootstrap
   -------------------------------------------------------------------------- */

applyTheme(resolveInitialTheme(), false);

if (element("theme-toggle")) {
  element("theme-toggle").addEventListener("click", () => {
    const next = store.theme === "dark" ? "light" : "dark";
    applyTheme(next, true);
    showToast(next === "dark" ? "Đã chuyển sang giao diện tối." : "Đã chuyển sang giao diện sáng.");
  });
}

if (element("evidence-toggle")) {
  element("evidence-toggle").addEventListener("click", () => {
    if (store.ui.evidenceOpen) {
      closeEvidenceDrawer();
    } else {
      openEvidenceDrawer(collectActiveThreadCitations());
    }
  });
}
if (element("evidence-close")) {
  element("evidence-close").addEventListener("click", closeEvidenceDrawer);
}

if (element("nl-confirm-cancel")) {
  element("nl-confirm-cancel").addEventListener("click", () => closeConfirmDialog(false));
}
if (element("nl-confirm-ok")) {
  element("nl-confirm-ok").addEventListener("click", () => closeConfirmDialog(true));
}

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (activeConfirmResolver) {
    closeConfirmDialog(false);
    return;
  }
  if (store.ui.evidenceOpen) {
    closeEvidenceDrawer();
  }
});

element("message").addEventListener("input", (event) => {
  if (!active) return;
  active.draft = event.target.value;
  updateCharCounter(active.draft);
  const sendBtn = element("send");
  if (sendBtn) sendBtn.disabled = Boolean(active.sending) || !active.draft.trim();
});

element("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const thread = active;
  if (!thread) return;
  const message = thread.draft.trim();
  if (!message || thread.pending || thread.sending || thread.closed) return;
  if (!thread.messages.length) thread.title = message.slice(0, 55);
  thread.pending = { message, message_id: crypto.randomUUID(), ...thread.state };
  thread.messages.push({ role: "user", label: "Bạn", text: message, timeLabel: formatNowLabel() });
  thread.draft = "";
  void sendPending(thread);
});

element("message").addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    element("composer").requestSubmit();
  }
});

element("new-chat").addEventListener("click", startChat);
element("retry").addEventListener("click", () => void sendPending(active));

for (const example of document.querySelectorAll(".examples button")) {
  example.addEventListener("click", () => {
    if (!active) return;
    active.draft = example.textContent;
    render();
    element("message").focus();
  });
}

if (element("mode-rc1")) element("mode-rc1").addEventListener("click", () => applyOperatingMode("rc1"));
if (element("mode-m6")) element("mode-m6").addEventListener("click", () => applyOperatingMode("m6"));

startChat();
if (apiV1 || fixtureMode) {
  void initializeApiV1();
} else {
  ApiClient.request("/m6/domains", { timeoutMs: 5000 })
    .then((res) => {
      if (res.ok && res.data && Array.isArray(res.data.domains)) {
        store.ui.m6DomainsCatalog = res.data.domains;
        renderM6DomainBar();
      }
    });
  applyOperatingMode(operatingMode);
  ApiClient.request("/health", { timeoutMs: 5000 })
    .then((res) => {
      if (operatingMode === "rc1" && element("connection").dataset.ready === "pending") {
        connection(res.ok ? "Đã kết nối" : "Backend chưa sẵn sàng", res.ok ? "yes" : "no");
      }
    });
}
