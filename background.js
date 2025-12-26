const SYSTEMS = {
  sentinel:
    "You are a compliance bot. Review the user's draft against the specific rules provided in the context. If they violate a rule, output a short 1-sentence warning. If good, output 'OK'.",
  workshopQuestions:
    "You are a critical planner. Ask exactly 2 concise clarifying questions that reflect the platform's constraints and the provided rules.",
  workshopRewrite:
    "You are a prompt rewriter. Use the user's answers and the provided platform rules to produce a single improved prompt. Be direct and keep formatting clean."
};

async function fetchSettings() {
  const defaults = {
    apiKey: "",
    provider: "openai",
    context: "",
    autoAnalyze: false
  };

  try {
    const stored = await chrome.storage.local.get(Object.keys(defaults));
    return { ...defaults, ...stored };
  } catch (error) {
    console.error("Failed to read storage", error);
    return defaults;
  }
}

function withContext(systemPrompt, context) {
  if (context && context.trim()) {
    return `${systemPrompt} User Context: ${context.trim()}. Tailor advice to this persona.`;
  }
  return systemPrompt;
}

async function callOpenAI({ apiKey, systemPrompt, userContent }) {
  const body = {
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent }
    ],
    max_tokens: 256,
    temperature: 0.3
  };

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OpenAI error: ${res.status} ${text}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() || "";
}

async function callAnthropic({ apiKey, systemPrompt, userContent }) {
  const body = {
    model: "claude-3-haiku-20240307",
    system: systemPrompt,
    messages: [
      {
        role: "user",
        content: [{ type: "text", text: userContent }]
      }
    ],
    max_tokens: 256,
    temperature: 0.3
  };

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Anthropic error: ${res.status} ${text}`);
  }

  const data = await res.json();
  const reply = data.content?.find((c) => c.type === "text");
  return reply?.text?.trim() || "";
}

async function runLLM({ systemPrompt, userContent }) {
  const settings = await fetchSettings();
  if (!settings.apiKey) {
    throw new Error("Missing API key. Add one in the options page.");
  }

  const resolvedSystem = withContext(systemPrompt, settings.context);
  const provider = settings.provider || "openai";

  if (provider === "anthropic") {
    return callAnthropic({ apiKey: settings.apiKey, systemPrompt: resolvedSystem, userContent });
  }

  return callOpenAI({ apiKey: settings.apiKey, systemPrompt: resolvedSystem, userContent });
}

async function handleSentinelCheck({ draft, rules }) {
  const payload = `Platform rules:\n${rules}\n\nUser draft:\n${draft}`;
  return runLLM({ systemPrompt: SYSTEMS.sentinel, userContent: payload });
}

async function handleWorkshopQuestions({ draft, rules, host }) {
  const contextLine = host ? `Platform: ${host}` : "Platform: unknown";
  const prompt = `${contextLine}\nRules:\n${rules}\n\nUser draft:\n${draft}`;
  return runLLM({ systemPrompt: SYSTEMS.workshopQuestions, userContent: prompt });
}

async function handleWorkshopRewrite({ draft, rules, answers }) {
  const prompt = `Rules:\n${rules}\n\nUser draft:\n${draft}\n\nUser answers:\n${answers}`;
  return runLLM({ systemPrompt: SYSTEMS.workshopRewrite, userContent: prompt });
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "sentinelCheck") {
    handleSentinelCheck(message)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => {
        console.error(error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  if (message?.type === "workshopQuestions") {
    handleWorkshopQuestions(message)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => {
        console.error(error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  if (message?.type === "workshopRewrite") {
    handleWorkshopRewrite(message)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => {
        console.error(error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  if (message?.type === "getSettings") {
    fetchSettings()
      .then((settings) => sendResponse({ ok: true, settings }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }
});
