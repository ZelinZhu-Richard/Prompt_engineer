const TOOLBAR_ID = "lpe-toolbar-root";
const OVERLAY_ID = "lpe-workshop-overlay";
const RULE_MAP = {
  "claude.ai": [
    { path: "knowledge_base/claude_opus_4_5_rules.txt", label: "Claude Opus 4.5" },
    { path: "knowledge_base/claude_sonnet_4_5_rules.txt", label: "Claude Sonnet 4.5" }
  ],
  "chatgpt.com": [
    { path: "knowledge_base/chatgpt_5_2_rules.txt", label: "ChatGPT 5.2" },
    { path: "knowledge_base/gpt_o3_rules.txt", label: "GPT o3" }
  ],
  "perplexity.ai": [{ path: "knowledge_base/perplexity_rules.txt", label: "Perplexity" }],
  "gemini.google.com": [
    { path: "knowledge_base/gemini_2_5_flash_rules.txt", label: "Gemini 2.5 Flash" },
    { path: "knowledge_base/gemini_3_0_flash_rules.txt", label: "Gemini 3.0 Flash" },
    { path: "knowledge_base/gemini_3_0_pro_thinking_rules.txt", label: "Gemini 3.0 Pro Thinking" }
  ]
};

let trackedInput = null;
let observer = null;
let typingTimer = null;
let autoAnalyze = false;
const rulesCache = {};

const state = {
  toolbarRoot: null,
  resultEl: null,
  autoBadgeEl: null,
  checkBtn: null,
  workshopBtn: null,
  overlayRoot: null
};

function readInputValue(element) {
  if (!element) return "";
  if (element.tagName === "TEXTAREA" || element.tagName === "INPUT") {
    return element.value || "";
  }
  return element.innerText || "";
}

function resetTypingTimer() {
  if (typingTimer) {
    clearTimeout(typingTimer);
    typingTimer = null;
  }
}

function getRuleEntries() {
  const host = window.location.hostname || "";
  for (const key of Object.keys(RULE_MAP)) {
    if (host.endsWith(key)) {
      return { entries: RULE_MAP[key], cacheKey: key };
    }
  }
  return { entries: [], cacheKey: null };
}

async function loadRules() {
  const { entries, cacheKey } = getRuleEntries();
  if (!entries.length) return "";
  if (cacheKey && rulesCache[cacheKey]) return rulesCache[cacheKey];

  const parts = [];
  for (const entry of entries) {
    try {
      const res = await fetch(chrome.runtime.getURL(entry.path));
      const text = await res.text();
      parts.push(`${entry.label} Rules:\n${text.trim()}`);
    } catch (err) {
      console.warn("Failed to load rules", entry.path, err);
    }
  }

  const combined = parts.join("\n\n");
  if (cacheKey) {
    rulesCache[cacheKey] = combined;
  }
  return combined;
}

function scheduleSentinel() {
  resetTypingTimer();
  if (!autoAnalyze) return;
  const text = readInputValue(trackedInput).trim();
  if (!text) return;
  typingTimer = setTimeout(() => {
    runSentinel("typing-stop");
  }, 2000);
}

function setStatus(message, isError = false) {
  if (!state.resultEl) return;
  state.resultEl.textContent = message;
  state.resultEl.style.color = isError ? "#c62828" : "#0d47a1";
}

function renderToolbar(target) {
  if (state.toolbarRoot) {
    state.toolbarRoot.remove();
  }

  const container = document.createElement("div");
  container.id = TOOLBAR_ID;
  container.setAttribute("aria-label", "Live Prompt Engineer toolbar");

  const shadow = container.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .wrapper {
      margin-top: 6px;
      display: flex;
      gap: 8px;
      align-items: center;
      padding: 8px 10px;
      border: 1px solid #d1d5db;
      border-radius: 10px;
      background: #ffffff;
      box-shadow: 0 4px 18px rgba(0,0,0,0.08);
      max-width: 560px;
      color: #111827;
      position: relative;
      z-index: 2147483647;
    }
    button {
      border: 1px solid #d1d5db;
      background: #f9fafb;
      padding: 6px 10px;
      border-radius: 8px;
      cursor: pointer;
      font-size: 13px;
      color: #111827;
      transition: all 0.15s ease;
      display: flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
    }
    button:hover {
      background: #f3f4f6;
    }
    .status {
      flex: 1;
      font-size: 13px;
      color: #0d47a1;
      line-height: 1.35;
      min-height: 16px;
    }
    .check-btn {
      background: #111827;
      color: #ffffff;
      border-color: #111827;
    }
    .auto-pill {
      border-radius: 9999px;
      padding: 4px 8px;
      background: ${autoAnalyze ? "#d1fae5" : "#fef3c7"};
      color: ${autoAnalyze ? "#065f46" : "#92400e"};
      border: 1px solid ${autoAnalyze ? "#34d399" : "#fbbf24"};
      font-size: 12px;
    }
  `;

  const wrapper = document.createElement("div");
  wrapper.className = "wrapper";

  const checkBtn = document.createElement("button");
  checkBtn.className = "check-btn";
  checkBtn.textContent = autoAnalyze ? "Sentinel: Auto (2s)" : "Sentinel: Check now";
  checkBtn.addEventListener("click", () => runSentinel("manual"));

  const workshopBtn = document.createElement("button");
  workshopBtn.textContent = "Workshop";
  workshopBtn.addEventListener("click", () => openWorkshop());

  const autoPill = document.createElement("span");
  autoPill.className = "auto-pill";
  autoPill.textContent = autoAnalyze ? "Auto: On" : "Auto: Off";

  const status = document.createElement("div");
  status.className = "status";
  status.textContent = "Ready. Sentinel watches for pause.";

  wrapper.appendChild(checkBtn);
  wrapper.appendChild(workshopBtn);
  wrapper.appendChild(autoPill);
  wrapper.appendChild(status);

  shadow.appendChild(style);
  shadow.appendChild(wrapper);

  state.toolbarRoot = container;
  state.resultEl = status;
  state.autoBadgeEl = autoPill;
  state.checkBtn = checkBtn;
  state.workshopBtn = workshopBtn;

  target.insertAdjacentElement("afterend", container);
}

async function runSentinel(triggerSource) {
  const text = readInputValue(trackedInput).trim();
  if (!text) {
    setStatus("Nothing to check.", true);
    return;
  }

  const rules = await loadRules();
  setStatus(triggerSource === "manual" ? "Checking..." : "Listening...");

  chrome.runtime.sendMessage(
    {
      type: "sentinelCheck",
      draft: text,
      rules
    },
    (response) => {
      if (!response || !response.ok) {
        const message = response?.error || "Unknown error";
        setStatus(message, true);
        return;
      }
      setStatus(response.result || "No response.");
    }
  );
}

function attachInput(el) {
  if (trackedInput === el) return;

  if (trackedInput) {
    trackedInput.removeEventListener("input", scheduleSentinel);
  }

  trackedInput = el;
  trackedInput.addEventListener("input", scheduleSentinel);
  renderToolbar(trackedInput);
}

function findCandidateInput() {
  const selectors = [
    "textarea",
    "textarea[aria-label]",
    "div[contenteditable='true']",
    "div[role='textbox']"
  ];

  for (const selector of selectors) {
    const el = document.querySelector(selector);
    if (el && isVisible(el)) {
      return el;
    }
  }
  return null;
}

function isVisible(el) {
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function ensureObserver() {
  if (observer) return;
  observer = new MutationObserver(() => {
    const candidate = findCandidateInput();
    if (candidate) {
      attachInput(candidate);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

async function hydrateSettings() {
  const stored = await chrome.storage.local.get(["autoAnalyze"]);
  autoAnalyze = Boolean(stored.autoAnalyze);
}

function bindStorageUpdates() {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.autoAnalyze) {
      autoAnalyze = Boolean(changes.autoAnalyze.newValue);
      if (state.autoBadgeEl) {
        state.autoBadgeEl.textContent = autoAnalyze ? "Auto: On" : "Auto: Off";
        state.autoBadgeEl.style.background = autoAnalyze ? "#d1fae5" : "#fef3c7";
        state.autoBadgeEl.style.color = autoAnalyze ? "#065f46" : "#92400e";
        state.autoBadgeEl.style.borderColor = autoAnalyze ? "#34d399" : "#fbbf24";
      }
      if (state.checkBtn) {
        state.checkBtn.textContent = autoAnalyze ? "Sentinel: Auto (2s)" : "Sentinel: Check now";
      }
    }
  });
}

function buildOverlayShell() {
  if (state.overlayRoot) {
    state.overlayRoot.remove();
  }

  const host = document.createElement("div");
  host.id = OVERLAY_ID;
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2147483647;
    }
    .panel {
      background: #ffffff;
      border-radius: 12px;
      padding: 18px;
      width: 520px;
      max-width: 92vw;
      box-shadow: 0 20px 60px rgba(0,0,0,0.2);
      border: 1px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    h3 {
      margin: 0;
      font-size: 18px;
      color: #0f172a;
    }
    .section {
      font-size: 14px;
      color: #0f172a;
    }
    textarea {
      width: 100%;
      padding: 10px;
      min-height: 80px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      resize: vertical;
      box-sizing: border-box;
      background: #f8fafc;
      color: #0f172a;
    }
    button {
      align-self: flex-start;
      border-radius: 8px;
      border: 1px solid #0ea5e9;
      background: #0ea5e9;
      color: #ffffff;
      padding: 10px 14px;
      cursor: pointer;
      font-weight: 700;
    }
    .close {
      background: transparent;
      color: #0f172a;
      border: none;
      font-weight: 700;
      margin-left: auto;
      cursor: pointer;
    }
    .output {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px;
      white-space: pre-wrap;
      color: #0f172a;
    }
  `;

  const backdrop = document.createElement("div");
  backdrop.className = "backdrop";

  const panel = document.createElement("div");
  panel.className = "panel";

  backdrop.appendChild(panel);
  shadow.appendChild(style);
  shadow.appendChild(backdrop);

  state.overlayRoot = host;
  state.overlayPanel = panel;
  return panel;
}

async function openWorkshop() {
  const draft = readInputValue(trackedInput).trim();
  if (!draft) {
    setStatus("Draft is empty. Type something first.", true);
    return;
  }

  const rules = await loadRules();
  const panel = buildOverlayShell();
  const shadow = state.overlayRoot.shadowRoot;

  const headerRow = document.createElement("div");
  headerRow.style.display = "flex";
  headerRow.style.alignItems = "center";
  headerRow.style.gap = "8px";

  const title = document.createElement("h3");
  title.textContent = "Workshop";

  const closeBtn = document.createElement("button");
  closeBtn.className = "close";
  closeBtn.textContent = "Close";
  closeBtn.addEventListener("click", () => {
    if (state.overlayRoot) {
      state.overlayRoot.remove();
      state.overlayRoot = null;
      state.overlayPanel = null;
    }
  });

  headerRow.appendChild(title);
  headerRow.appendChild(closeBtn);
  panel.appendChild(headerRow);

  const questionsBlock = document.createElement("div");
  questionsBlock.className = "section";
  questionsBlock.textContent = "Generating clarifying questions...";
  panel.appendChild(questionsBlock);

  const answersLabel = document.createElement("label");
  answersLabel.textContent = "Your answers";
  answersLabel.style.fontWeight = "600";
  answersLabel.style.display = "block";
  answersLabel.style.marginTop = "4px";

  const answersInput = document.createElement("textarea");
  answersInput.placeholder = "Respond to both clarifying questions here.";
  answersInput.disabled = true;

  panel.appendChild(answersLabel);
  panel.appendChild(answersInput);

  const rewriteBtn = document.createElement("button");
  rewriteBtn.textContent = "Rewrite prompt";
  rewriteBtn.disabled = true;
  panel.appendChild(rewriteBtn);

  const output = document.createElement("div");
  output.className = "output";
  output.textContent = "";
  panel.appendChild(output);

  document.body.appendChild(state.overlayRoot);

  chrome.runtime.sendMessage(
    { type: "workshopQuestions", draft, rules, host: window.location.hostname },
    (response) => {
      if (!response || !response.ok) {
        questionsBlock.textContent = response?.error || "Failed to load questions.";
        return;
      }
      questionsBlock.textContent = response.result;
      answersInput.disabled = false;
      rewriteBtn.disabled = false;
    }
  );

  rewriteBtn.addEventListener("click", () => {
    const answers = answersInput.value.trim();
    if (!answers) {
      output.textContent = "Please answer the questions before rewriting.";
      return;
    }
    output.textContent = "Rewriting prompt...";

    chrome.runtime.sendMessage(
      { type: "workshopRewrite", draft, rules, answers },
      (response) => {
        if (!response || !response.ok) {
          output.textContent = response?.error || "Rewrite failed.";
          return;
        }
        output.textContent = response.result || "No rewrite returned.";
      }
    );
  });
}

async function init() {
  await hydrateSettings();
  bindStorageUpdates();

  const candidate = findCandidateInput();
  if (candidate) {
    attachInput(candidate);
  }
  ensureObserver();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
