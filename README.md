# Live Prompt Engineer (Chrome Extension, MV3)

An active prompt assistant for AI sites (ChatGPT, Claude, Perplexity, Gemini). It watches your draft, applies platform-specific rules from a local knowledge base, and uses your own OpenAI/Anthropic key to deliver on-the-fly feedback.

## Features
- **Sentinel (Auto/Manual):** Runs 2s after you stop typing or on click, checking your draft against host-specific rules (local `.txt` files).
- **Workshop Flow:** Asks 2 clarifying questions, then rewrites your prompt using your answers plus the rules.
- **Local Knowledge Base:** Ships rule files per model/platform (ChatGPT 5.2, GPT o3, Claude Opus/Sonnet 4.5, Gemini 2.5 Flash, Gemini 3.0 Flash, Gemini 3.0 Pro Thinking, Perplexity).
- **Privacy-first:** Keys and context stored only in `chrome.storage.local`; no logging beyond official OpenAI/Anthropic endpoints.

## Install (Unpacked)
1) `git clone https://github.com/ZelinZhu-Richard/Prompt_engineer.git`
2) Chrome → `chrome://extensions` → toggle **Developer mode** → **Load unpacked** → select the repo folder.

## Setup
1) Click the extension icon → **Options**.
2) Enter provider (OpenAI/Anthropic) and API key; optionally add a global persona/context.
3) Use the popup toggle to enable/disable Sentinel auto-checks (default off).

## How It Works
- **Content script** watches for the main textbox on supported hosts, injects a toolbar, and loads matching rule files via `web_accessible_resources`.
- **Background service worker** sends drafts + rules to the chosen LLM using your key; no other network calls.
- **Workshop** overlay runs questions → user answers → rewritten prompt; **Sentinel** validates drafts against rules and returns “OK” or a short warning.

## Development Notes
- Manifest V3 with `activeTab`, `storage`, `scripting`, and host permissions for target sites.
- Rule files live under `knowledge_base/` and are fetched locally; extend by adding more `.txt` and mapping in `content.js`.

## Privacy
- API keys and context live in `chrome.storage.local` only.
- No analytics or external logging. Only OpenAI/Anthropic endpoints are contacted when you trigger analysis.
