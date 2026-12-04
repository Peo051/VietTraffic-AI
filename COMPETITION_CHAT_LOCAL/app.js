"use strict";

const element = (id) => document.getElementById(id);
const threads = [];
let active;
let operatingMode = new URLSearchParams(location.search).get("mode") === "m6" ? "m6" : "rc1";
const apiV1 = new URLSearchParams(location.search).get("api") === "v1";
let apiAuthenticated = false;
let m6DomainsCatalog = [];
if (matchMedia("(max-width: 680px)").matches) element("conversation-list").open = false;

function connection(label, state) {
  element("connection").textContent = label;
  element("connection").dataset.ready = state;
}

const NULL_FIELDS = ["sanction", "license_points", "license_point_rule_id", "legal_basis", "provenance"];
const SHA256_RE = /^[0-9a-f]{64}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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
  return container;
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

  card.append(badges, link, meta, warn);
  return card;
}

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

function render() {
  const form = element("composer");
  const draft = element("message");
  const list = element("messages");
  element("title").textContent = active.title;
  element("welcome").hidden = active.messages.length > 0;
  element("working").hidden = !active.sending;
  element("problem").hidden = !active.error;
  element("problem").textContent = active.error;
  element("retry").hidden = !active.pending || !active.retryable;
  element("retry").disabled = active.sending;
  form.hidden = (apiV1 && !apiAuthenticated) || Boolean(active.pending || active.closed);
  if (apiV1) {
    element("auth-panel").hidden = apiAuthenticated;
    element("new-chat").hidden = !apiAuthenticated;
    element("logout").hidden = !apiAuthenticated;
  }
  if (draft.value !== active.draft) draft.value = active.draft;
  const nav = document.createDocumentFragment();
  for (const thread of threads) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = thread.title;
    if (thread === active) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => {
      active = thread;
      render();
      if (apiV1 && thread.conversationId && !thread.loaded) void loadApiConversation(thread);
    });
    nav.append(button);
  }
  element("threads").replaceChildren(nav);
  const messages = document.createDocumentFragment();
  for (const message of active.messages) {
    const item = document.createElement("li");
    item.className = message.role;
    if (message.kind) item.dataset.kind = message.kind;
    const tag = document.createElement("span");
    tag.className = "speaker";
    tag.textContent = message.label;
    const text = document.createElement("p");
    text.textContent = message.text;
    item.append(tag, text);
    if (message.kind === "controlled" && message.citation) {
      item.append(buildControlledExplanationCard(message));
    } else if (message.kind === "m6" && message.m6Payload) {
      item.append(buildM6AnalysisCard(message.m6Payload));
    } else if (message.kind === "answer" && Array.isArray(message.citations) && message.citations.length > 0) {
      item.append(buildVerifiedCitationList(message.citations));
    }
    messages.append(item);
  }
  list.replaceChildren(messages);
  const timeline = element("timeline");
  timeline.scrollTop = timeline.scrollHeight;
}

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

function startChat() {
  active = {
    title: "Hội thoại mới", draft: "", messages: [], pending: null, sending: false,
    retryable: false, closed: false, error: "",
    state: { session_id: null, event_id: null, state_revision: 0 },
    conversationId: null, loaded: true,
  };
  threads.unshift(active);
  render();
  if (!apiV1 || apiAuthenticated) element("message").focus();
}

function issue(thread, message, retryable) {
  thread.error = message;
  thread.retryable = retryable;
  thread.closed = !retryable;
}

async function apiV1Json(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: { ...(options.headers || {}), ...(options.body ? { "Content-Type": "application/json" } : {}) },
    signal: options.signal || AbortSignal.timeout(8000),
  });
  return response;
}

async function loadApiConversation(thread) {
  if (!thread.conversationId || !apiAuthenticated) return;
  try {
    const response = await apiV1Json(`/api/v1/conversations/${encodeURIComponent(thread.conversationId)}`);
    if (response.status === 401) {
      apiAuthenticated = false;
      render();
      return;
    }
    if (!response.ok) return;
    const conversation = await response.json();
    thread.title = conversation.title;
    thread.messages = (conversation.messages || []).map((message) => ({
      role: message.role,
      kind: message.role === "user" ? "user" : "blocked",
      label: message.role === "user" ? "Bạn" : "Hệ thống",
      text: message.text,
    }));
    thread.loaded = true;
    render();
  } catch {
    issue(thread, "Không thể tải lịch sử hội thoại. Hãy thử lại.", true);
    render();
  }
}

async function loadApiConversationList(preferredId = null) {
  const priorActive = active;
  const priorId = preferredId || priorActive?.conversationId || null;
  const previous = new Map(threads.filter((thread) => thread.conversationId).map((thread) => [thread.conversationId, thread]));
  const localDrafts = threads.filter((thread) => !thread.conversationId);
  const response = await apiV1Json("/api/v1/conversations");
  if (response.status === 401) {
    apiAuthenticated = false;
    connection("Cần đăng nhập", "no");
    render();
    return;
  }
  if (!response.ok) throw new Error("Conversation history is unavailable");
  const result = await response.json();
  const conversations = (result.conversations || []).map((record) => {
    const thread = previous.get(record.id) || {
      title: record.title, draft: "", messages: [], pending: null, sending: false,
      retryable: false, closed: false, error: "", state: {},
      conversationId: record.id, loaded: false,
    };
    thread.title = record.title;
    thread.conversationId = record.id;
    return thread;
  });
  threads.splice(0, threads.length, ...localDrafts, ...conversations);
  active = conversations.find((thread) => thread.conversationId === priorId)
    || (priorActive?.conversationId ? null : priorActive)
    || conversations[0]
    || localDrafts[0]
    || null;
  if (!active) startChat();
  render();
  if (active.conversationId && !active.loaded) await loadApiConversation(active);
}

async function sendApiV1Pending(thread) {
  if (!apiAuthenticated) {
    issue(thread, "Đăng nhập để tiếp tục gửi tin nhắn.", true);
    return;
  }
  if (!thread.conversationId) {
    const created = await apiV1Json("/api/v1/conversations", {
      method: "POST",
      body: JSON.stringify({ title: thread.title.slice(0, 80) || "Hội thoại mới" }),
    });
    if (created.status === 401) {
      apiAuthenticated = false;
      issue(thread, "Phiên đăng nhập đã hết hạn. Đăng nhập lại để gửi tiếp.", true);
      return;
    }
    if (!created.ok) {
      issue(thread, "Không thể tạo hội thoại. Bạn có thể thử gửi lại.", true);
      return;
    }
    const conversation = await created.json();
    thread.conversationId = conversation.id;
    thread.loaded = true;
  }
  const response = await apiV1Json("/api/v1/chat", {
    method: "POST",
    body: JSON.stringify({
      conversation_id: thread.conversationId,
      message_id: thread.pending.message_id,
      message: thread.pending.message,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 503) {
    const result = await response.json();
    if (result?.error?.code === "LEGAL_ANSWER_BLOCKED") {
      thread.messages.push({
        role: "assistant", kind: "blocked", label: "Cổng trả lời pháp lý đang khóa",
        text: result.error.message,
      });
      thread.pending = null;
      thread.retryable = false;
      connection("Trả lời đang khóa", "no");
    } else {
      issue(thread, "Runtime chưa sẵn sàng. Tin nhắn vẫn có thể được gửi lại.", true);
    }
    return;
  }
  if (response.status === 401) {
    apiAuthenticated = false;
    issue(thread, "Phiên đăng nhập đã hết hạn. Đăng nhập lại để gửi tiếp.", true);
    return;
  }
  if (response.status === 429) {
    issue(thread, "Đã gửi quá nhiều yêu cầu. Hãy chờ một chút rồi thử lại.", true);
    return;
  }
  if (response.status === 400 || response.status === 409) {
    const original = thread.pending.message;
    thread.messages.pop();
    thread.pending = null;
    thread.draft = original;
    issue(thread, "Tin nhắn chưa đúng định dạng. Hãy kiểm tra rồi gửi lại.", false);
    return;
  }
  if (!response.ok) {
    issue(thread, "Backend chưa khả dụng. Hãy gửi lại khi đã kết nối.", true);
    return;
  }
  const result = await response.json();
  if (result?.action !== "ANSWER" || !validateVerifiedCitations(result.citations) || !hasFiveNull(result)) {
    issue(thread, "Phản hồi chưa được xác minh và không được hiển thị như câu trả lời pháp lý.", false);
    return;
  }
  thread.messages.push({
    role: "assistant", kind: "answer", label: "Giải thích có trích dẫn",
    text: result.message, citations: result.citations,
  });
  thread.pending = null;
  thread.retryable = false;
  connection("Đã kết nối", "yes");
}

async function initializeApiV1() {
  document.querySelector(".mode-switch").hidden = true;
  element("m6-domains-bar").hidden = true;
  element("history-note").textContent = "Lịch sử lưu trên máy chủ theo tài khoản.";
  element("top-context").textContent = "Bản ứng viên nội bộ · API v1 · Mặc định khóa trả lời pháp lý";
  element("welcome-intro").textContent = "Bản ứng viên nội bộ";
  element("welcome-desc").textContent = "Hội thoại được lưu theo tài khoản. Cổng trả lời pháp lý vẫn bị khóa cho đến khi có phê duyệt và runtime đã xác minh.";
  element("scope").textContent = "Nội dung câu hỏi được lưu trong lịch sử tài khoản. Bản ứng viên này chưa được phê duyệt để đưa ra câu trả lời pháp lý.";
  element("logout").addEventListener("click", async () => {
    let logoutConfirmed = false;
    try {
      const response = await apiV1Json("/api/v1/auth/logout", { method: "POST", body: "{}" });
      logoutConfirmed = response.ok || response.status === 401;
    } catch {
      // Keep the session visible if the server cannot confirm revocation.
    }
    if (!logoutConfirmed) {
      const feedback = element("login-feedback");
      feedback.textContent = "Đăng xuất chưa được xác nhận · thử lại.";
      feedback.hidden = false;
      return;
    }
    apiAuthenticated = false;
    threads.splice(0, threads.length);
    active = null;
    startChat();
    connection("Cần đăng nhập", "no");
  });
  element("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = element("login-username").value;
    const password = element("login-password").value;
    const button = element("login-submit");
    const feedback = element("login-feedback");
    button.disabled = true;
    feedback.hidden = true;
    try {
      const response = await apiV1Json("/api/v1/auth/login", {
        method: "POST", body: JSON.stringify({ username, password }), signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        feedback.textContent = response.status === 429
          ? "Quá nhiều lần đăng nhập. Hãy thử lại sau."
          : "Không thể đăng nhập. Hãy kiểm tra thông tin rồi thử lại.";
        feedback.hidden = false;
        return;
      }
      apiAuthenticated = true;
      element("login-form").reset();
      connection("Đã đăng nhập · trả lời đang khóa", "no");
      await loadApiConversationList();
    } catch {
      feedback.textContent = "Không thể kết nối tới máy chủ. Hãy thử lại.";
      feedback.hidden = false;
    } finally {
      button.disabled = false;
      render();
    }
  });
  try {
    const [live, session] = await Promise.all([
      apiV1Json("/health/live"), apiV1Json("/api/v1/auth/session"),
    ]);
    if (!live.ok) throw new Error("Application is not live");
    if (session.ok) {
      apiAuthenticated = true;
      connection("Đã đăng nhập · trả lời đang khóa", "no");
      await loadApiConversationList();
    } else {
      apiAuthenticated = false;
      connection("Cần đăng nhập", "no");
      render();
      element("login-username").focus();
    }
  } catch {
    connection("Backend chưa sẵn sàng", "no");
    render();
  }
}

async function sendPending(thread) {
  if (thread.sending || !thread.pending) return;
  thread.sending = true;
  thread.error = "";
  render();
  try {
    if (apiV1) {
      await sendApiV1Pending(thread);
      return;
    }
    if (operatingMode === "m6") {
      const response = await fetch("/m6/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: thread.pending.message,
          session_id: thread.state.m6_session_id || null,
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        issue(thread, "Không thể kết nối tới M6 Extended Research engine.", true);
      } else {
        const result = await response.json();
        thread.messages.push({
          role: "assistant",
          kind: "m6",
          label: `M6 Extended Research · ${result.evaluation_status}`,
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
    const response = await fetch("/rc00/turn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(thread.pending),
      signal: AbortSignal.timeout(6500),
    });
    if (response.status === 409) {
      issue(thread, "Phiên đã hết hiệu lực. Hãy bắt đầu hội thoại mới để tiếp tục.", false);
    } else if (response.status === 400) {
      const original = thread.pending.message;
      thread.messages.pop();
      thread.pending = null;
      thread.draft = original;
      thread.error = "Tin nhắn chưa đúng định dạng hoặc quá dài. Hãy sửa rồi gửi lại.";
    } else if (response.status === 504) {
      connection("Phản hồi chậm", "no");
      issue(thread, "Hệ thống chưa phản hồi kịp. Bạn có thể gửi lại cùng tin nhắn.", true);
    } else if (!response.ok) {
      connection("Mất kết nối", "no");
      issue(thread, "Backend chưa khả dụng. Hãy gửi lại khi đã kết nối.", true);
    } else {
      const result = await response.json();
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
        session_id: result.session_id, event_id: result.event_id, state_revision: result.state_revision,
      };
      thread.pending = null;
      thread.retryable = false;
      connection("Đã kết nối", "yes");
    }
  } catch (error) {
    const timedOut = error.name === "TimeoutError";
    connection(timedOut ? "Phản hồi chậm" : "Mất kết nối", "no");
    issue(thread, timedOut ? "Yêu cầu hết thời gian chờ. Bạn có thể gửi lại cùng tin nhắn."
      : "Kết nối bị gián đoạn. Hãy thử gửi lại.", true);
  } finally {
    thread.sending = false;
    render();
    if (active === thread && !thread.pending && !thread.closed) element("message").focus();
  }
}

element("message").addEventListener("input", (event) => { active.draft = event.target.value; });
element("composer").addEventListener("submit", (event) => {
  event.preventDefault();
  const thread = active;
  const message = thread.draft.trim();
  if (!message || thread.pending || thread.closed) return;
  if (!thread.messages.length) thread.title = message.slice(0, 55);
  thread.pending = { message, message_id: crypto.randomUUID(), ...thread.state };
  thread.messages.push({ role: "user", label: "Bạn", text: message });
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
    active.draft = example.textContent;
    render();
    element("message").focus();
  });
}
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
      " — Chưa kích hoạt L2 Controlled Prototype; hệ thống chỉ hỏi làm rõ hoặc từ chối an toàn " +
      "(không trích dẫn, không kết luận xử phạt). Không sử dụng chatbot để quyết định thao tác lái xe trong thời gian thực."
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
  for (const dom of m6DomainsCatalog) {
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
    if (topCtx) topCtx.textContent = "Trợ lý giao thông · Phạm vi V1: 01/01/2025 – 30/06/2026 · Phương tiện: Ô tô, mô tô (Điều 11 Luật 36/2024/QH15)";
    if (wIntro) wIntro.textContent = "Đèn tín hiệu và vạch dừng";
    if (wDesc) wDesc.textContent = "Hãy kể điều đã xảy ra, ngày xảy ra sự việc và loại xe nếu bạn nhớ. Trợ lý sẽ hỏi thêm khi cần làm rõ dữ kiện.";
    renderM6DomainBar();
    fetch("/runtime-status", { signal: AbortSignal.timeout(5000) })
      .then((response) => (response.ok ? response.json() : null))
      .then((status) => { if (status) updatePrototypeBanner(status); })
      .catch(() => {});
  }
}

if (element("mode-rc1")) element("mode-rc1").addEventListener("click", () => applyOperatingMode("rc1"));
if (element("mode-m6")) element("mode-m6").addEventListener("click", () => applyOperatingMode("m6"));

startChat();
if (apiV1) {
  void initializeApiV1();
} else {
  fetch("/m6/domains", { signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && Array.isArray(d.domains)) {
        m6DomainsCatalog = d.domains;
        renderM6DomainBar();
      }
    })
    .catch(() => {});
  applyOperatingMode(operatingMode);
  fetch("/health", { signal: AbortSignal.timeout(5000) })
    .then((response) => {
      if (operatingMode === "rc1" && element("connection").dataset.ready === "pending") {
        connection(response.ok ? "Đã kết nối" : "Backend chưa sẵn sàng", response.ok ? "yes" : "no");
      }
    })
    .catch(() => {
      if (operatingMode === "rc1" && element("connection").dataset.ready === "pending") connection("Mất kết nối", "no");
    });
}
