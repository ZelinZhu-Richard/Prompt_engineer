async function loadSettings() {
  const defaults = { apiKey: "", context: "", provider: "openai" };
  const data = await chrome.storage.local.get(Object.keys(defaults));
  return { ...defaults, ...data };
}

function showStatus(message, tone = "neutral") {
  const status = document.getElementById("status");
  status.textContent = message;
  status.style.color = tone === "error" ? "#c62828" : "#0f172a";
}

async function saveSettings(event) {
  event.preventDefault();
  const apiKey = document.getElementById("apiKey").value.trim();
  const context = document.getElementById("context").value.trim();
  const provider = document.getElementById("provider").value;

  await chrome.storage.local.set({ apiKey, context, provider });
  showStatus("Saved locally. Keys are stored only in chrome.storage.local.");
}

async function init() {
  const { apiKey, context, provider } = await loadSettings();
  document.getElementById("apiKey").value = apiKey;
  document.getElementById("context").value = context;
  document.getElementById("provider").value = provider;
  document.getElementById("saveBtn").addEventListener("click", saveSettings);
}

document.addEventListener("DOMContentLoaded", init);
