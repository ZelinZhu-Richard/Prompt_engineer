async function refreshToggle() {
  const { autoAnalyze = false } = await chrome.storage.local.get(["autoAnalyze"]);
  document.getElementById("autoToggle").checked = Boolean(autoAnalyze);
}

async function handleToggle(event) {
  const enabled = event.target.checked;
  await chrome.storage.local.set({ autoAnalyze: enabled });
}

function openOptions() {
  if (chrome.runtime.openOptionsPage) {
    chrome.runtime.openOptionsPage();
  } else {
    window.open(chrome.runtime.getURL("options.html"));
  }
}

document.addEventListener("DOMContentLoaded", () => {
  refreshToggle();
  document.getElementById("autoToggle").addEventListener("change", handleToggle);
  document.getElementById("optionsBtn").addEventListener("click", openOptions);
});
