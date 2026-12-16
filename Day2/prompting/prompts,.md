# Lecture 02: Prompting Techniques (Node.js + Groq)

> **How to run any script:** Always run from the **root `GenAI` folder** (where `.env` and `package.json` live):
> ```bash
> node prompting/01_zero_shot.js
> node prompting/02_few_shot.js
> node prompting/03_cot.js
> ```

---

## 1. Shared Boilerplate (Used in Every Script)

```javascript
import OpenAI from "openai";
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "[https://api.groq.com/openai/v1](https://api.groq.com/openai/v1)",
});

const response = await client.chat.completions.create({
  model: "openai/gpt-oss-120b",
  messages: [{ role: "user", content: "Hello!" }],
});

console.log(response.choices[0].message.content);
```

### Essential Lines Explained

| Line / Property | What It Does |
| :--- | :--- |
| `import OpenAI from "openai"` | Loads the official OpenAI SDK (requires `"type": "module"` in root `package.json`). |
| `process.loadEnvFile()` | Node.js built-in (v20.12+) that reads `.env` from your current terminal directory into `process.env`. |
| `apiKey: process.env.GROQ_API_KEY` | Attaches your secret key as an `Authorization: Bearer <key>` header on every request. |
| `baseURL: "https://api.groq.com/openai/v1"` | Reroutes the SDK from OpenAI's servers to Groq's OpenAI-compatible endpoint. |
| `client.chat.completions.create({...})` | Sends an async HTTP `POST /chat/completions` request and returns a Promise (hence `await`). |
| `messages: [{ role, content }]` | Conversation history array. Roles: `"system"` (rules/persona), `"user"` (prompt), `"assistant"` (AI replies). |
| `response.choices[0].message.content` | Extracts the text string from the first generated reply in the returned JSON payload. |

---

## 2. Zero-Shot Prompting

Asking the LLM to complete a task **directly with zero examples**. The model relies purely on its pre-trained knowledge.

```javascript
const response = await client.chat.completions.create({
  model: "openai/gpt-oss-120b",
  messages: [{ role: "user", content: "what is 2+2?" }],
});
```

* **Best for:** Simple Q&A, basic translations, quick summaries, and straightforward coding tasks.
* **Limitation:** Unpredictable output format and tone; struggles with strict schemas or multi-step reasoning.

---

## 3. Few-Shot Prompting

Providing **2–5 input/output examples** inside the prompt so the model mirrors your exact format, tone, or classification logic (in-context learning).

### Approach A: Single-Message Examples
Put the examples and rules inside one `user` message. *(Tip: Put examples first and the actual question at the end so the model naturally continues the pattern.)*

```javascript
messages: [
  {
    role: "user",
    content: `
      Do not add anything else in the answer. Follow the exact format below:
      - What is 5+4? -> 9 (Nine)
      - What is 3+4? -> 7 (Seven)
      - What is 10+10? -> 20 (Twenty)

      What is 2+2?
    `,
  },
]
```

### Approach B: Multi-Turn Role Pairs (Stricter Format)
Simulate past turns using `user` and `assistant` objects so the model sees the target format coming from its own role:

```javascript
messages: [
  { role: "system", content: "Answer math questions using the exact format shown." },
  { role: "user", content: "What is 5+4?" },
  { role: "assistant", content: "9 (Nine)" },
  { role: "user", content: "What is 2+2?" },
]
```

* **Best for:** Strict formatting, sentiment/category classification, entity extraction.
* **Trade-off:** Uses more input tokens per request than zero-shot; keep examples short and cover edge cases.

---

## 4. Chain-of-Thought (CoT) Prompting — Automated Loop

Forcing the LLM to **break a problem into intermediate steps** before giving the final answer. Because LLMs generate one token at a time, writing out intermediate steps acts as a "scratchpad" that dramatically improves accuracy on math, logic, and debugging.

### How the Automated State-Machine Pattern Works

Instead of getting all reasoning in one giant reply, we force the model to output **one JSON step per API call** (`INITIAL` → `THINK` → `ANALYSE` → `OUTPUT`) inside a loop:

```javascript
const MESSAGES_DB = [{ role: "system", content: SYSTEM_PROMPT }];

async function main(prompt = "") {
  MESSAGES_DB.push({ role: "user", content: prompt });

  let steps = 0;
  const MAX_STEPS = 15;

  while (steps < MAX_STEPS) {
    steps++;

    const result = await client.chat.completions.create({
      model: "openai/gpt-oss-120b",
      response_format: { type: "json_object" },
      messages: MESSAGES_DB,
    });

    const rawResult = result.choices[0].message.content;
    const parsedResult = JSON.parse(rawResult);

    MESSAGES_DB.push({ role: "assistant", content: rawResult });
    console.log(`(${parsedResult.step}):${parsedResult.text}`);

    if (parsedResult.step.toLowerCase() === "output") {
      break;
    }

    MESSAGES_DB.push({ role: "user", content: "Next step" });
  }
}
```

### Essential Lines Explained

* **`MESSAGES_DB`**: Acts as the model's short-term memory. LLMs are stateless—every API call must send the full conversation history so the model remembers what it thought in previous steps.
* **`let steps = 0; const MAX_STEPS = 15;`**: Safety guard. Never use an uncapped `while (true)` with an LLM API, or a confused model can loop infinitely and exhaust your rate limit/credits.
* **`response_format: { type: "json_object" }`**: Forces Groq to return a single valid JSON object (prevents markdown ```` ```json ```` wrappers or extra chatter that crash `JSON.parse()`).
* **`MESSAGES_DB.push({ role: "assistant", content: rawResult })`**: Saves the model's current step into memory before the next loop iteration.
* **`if (parsedResult.step.toLowerCase() === "output") break;`**: Exit condition that stops the loop once the final answer is reached.
* **`MESSAGES_DB.push({ role: "user", content: "Next step" })`**: **Critical line.** Restores the alternating `user` → `assistant` → `user` turn pattern so the model generates one fresh step instead of continuing its previous reply.

> **Why this pattern matters:** Adding a tool-execution step (e.g., `"ACTION"`) inside this exact `while` loop is how **AI Agents** are built.

---

## 5. Quick Troubleshooting (When You Get Stuck)

| Error / Symptom | Cause | Fix |
| :--- | :--- | :--- |
| `SyntaxError: Unexpected non-whitespace character after JSON` | Model returned multiple JSON objects glued together (`{...}{...}`) because `MESSAGES_DB` ended on an `assistant` turn (continuation mode). | Push `{ role: "user", content: "Next step" }` after each `assistant` step, and add `response_format: { type: "json_object" }`. |
| `401 Unauthorized` | Missing `baseURL`—SDK sent your Groq key to OpenAI's servers by default. | Add `baseURL: "[https://api.groq.com/openai/v1](https://api.groq.com/openai/v1)"` inside `new OpenAI({...})`. |
| `ENOENT: no such file or directory, open '.env'` | Terminal is inside a subfolder (`prompting/` or `Day2/`) instead of root `GenAI/`. | `cd` back to the root `GenAI` folder and run `node prompting/03_cot.js`. |
| `Cannot use import statement outside a module` | ES Modules not enabled in root `package.json`. | Add `"type": "module"` to your root `GenAI/package.json`. |
| `429 Too Many Requests` | Hit Groq free-tier rate limit (30 req/min) during rapid testing or an infinite loop. | Wait ~60 seconds and make sure `MAX_STEPS` is set on any `while` loop. |