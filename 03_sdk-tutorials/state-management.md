# OpenAI SDK: Chat Completions vs. Responses API & Multi-Turn State

Notes on the two main endpoints in the `openai` JavaScript SDK (`client.chat.completions.create` vs. `client.responses.create`), how multi-turn conversation memory works in each, and how standard LLM SDKs differ from Agent SDKs.

---

## 1. Standard LLM SDK vs. Agent SDK

| Layer | Example Packages | What It Does |
| :--- | :--- | :--- |
| **Standard LLM SDK** | `openai` | Wraps raw HTTP calls: **one request → one response**. You manage loops, memory, and tool execution. |
| **Agent SDK** | `@openai/agents`, Vercel AI SDK (`ai`) | Sits on top of an LLM SDK and automates the `while` loop, tool routing, guardrails, and multi-agent handoffs. |

* **`@openai/agents` on free tiers:** Works without OpenAI credits by pointing a custom `OpenAI` client at Groq/Gemini (`chat_completions` mode) and setting `OPENAI_AGENTS_DISABLE_TRACING=1` in `.env`.

---

## 2. Chat Completions API vs. Responses API

Both methods live inside the same `openai` package (`import OpenAI from "openai"`), but hit different endpoints:

* **Chat Completions API** (`POST /v1/chat/completions`) → `client.chat.completions.create()`
* **Responses API** (`POST /v1/responses`) → `client.responses.create()`

| Feature | Chat Completions API | Responses API |
| :--- | :--- | :--- |
| **Input format** | `messages: [{ role: "user", content: "Hey" }]` | `input: "Hey"` *(or a message array)* |
| **System prompt** | `{ role: "system", content: "..." }` inside `messages` | `instructions: "..."` parameter |
| **Reading output** | `res.choices[0].message.content` | `res.output_text` |
| **Conversation memory** | Manual (`MESSAGES_DB` array resent every turn) | Manual **or** server-side via `previous_response_id` |
| **Hosted tools** | None (you wire all tools yourself) | Built-in OpenAI hosted tools (web search, file search, etc.) |
| **Provider support** | Universal (OpenAI, Groq, Gemini, Ollama) | Supported on OpenAI; partial/stateless on third-party providers |

---

## 3. Multi-Turn Memory: `MESSAGES_DB` vs. `previous_response_id`

### Client-Side Memory (`MESSAGES_DB` — Chat Completions)
Your Node.js app stores the conversation array and resends every previous turn on every call.

```javascript
const MESSAGES_DB = [{ role: "system", content: "Be concise." }];

// Turn 1
MESSAGES_DB.push({ role: "user", content: "My name is Alex." });
const res1 = await client.chat.completions.create({
  model: "qwen/qwen3.8-27b",
  messages: MESSAGES_DB,
});
MESSAGES_DB.push({ role: "assistant", content: res1.choices[0].message.content });

// Turn 2 — resend full history
MESSAGES_DB.push({ role: "user", content: "What is my name?" });
const res2 = await client.chat.completions.create({
  model: "qwen/qwen3.8-27b",
  messages: MESSAGES_DB,
});
console.log(res2.choices[0].message.content);
```

---

### Server-Side Memory (`previous_response_id` — Responses API)
Each response returns a unique `res.id`. Passing it as `previous_response_id` chains the next turn onto server-stored history so you only send the new message.

```javascript
let lastResponseId = undefined;

while (true) {
  const userInput = await rl.question("You: ");
  const res = await client.responses.create({
    model: "gpt-4o-mini",
    instructions: SYSTEM_PROMPT, // Re-pass on every turn
    previous_response_id: lastResponseId,
    input: userInput,
  });

  lastResponseId = res.id;
  console.log(res.output_text);
}
```

---

## 4. Practical Gotchas

* **Re-pass `instructions` every turn:** In the Responses API, `instructions` does **not** carry over automatically when using `previous_response_id`—pass it again on every continuation request.
* **Token billing still applies:** Server-side chaining (`store: true`, 30-day default retention on OpenAI) shrinks your HTTP payload, not your token bill—reconstructed prior turns are still billed as input tokens (with prompt caching discounting repeated prefixes).
* **Groq free-tier caveat:** Groq's Responses API is stateless (`store` defaults to `false` and `previous_response_id` is not supported). When running on Groq, keep managing history client-side with `MESSAGES_DB` (either in Chat Completions or passed into `input`).