# Automated Chain-of-Thought (CoT) — Code Flow & Line-by-Line Reference

This script implements an **automated Chain-of-Thought (CoT) state machine** using Node.js, the `openai` SDK, and Groq. Instead of asking the LLM for the final answer in one shot, it forces the model to return **one structured JSON step per API call** (`INITIAL` → `THINK` → `ANALYSE` → `OUTPUT`) inside a loop until the problem is solved.

> **Run from the root `GenAI JS` folder** (where `.env` lives):
> ```bash
> node prompting/03_cot.js
> ```

---

## 1. How the Code Flows (Step-by-Step)

1. **Setup & Auth:** `process.loadEnvFile()` loads `GROQ_API_KEY` from `.env`, and `new OpenAI(...)` creates a client pointed at Groq's OpenAI-compatible endpoint (`baseURL`).
2. **Initialize Memory (`MESSAGES_DB`):** The conversation history starts with a single `system` message containing `SYSTEM_PROMPT` (the pipeline stages, rules, and JSON format).
3. **Start Execution (`main(...)`):** Calling `main('what is 2+5*6-8/2?')` pushes the user's math question into `MESSAGES_DB` with `role: 'user'`.
4. **Enter the Loop (`while (true)`):**
   * Sends the **entire** `MESSAGES_DB` array to Groq with `response_format: { type: "json_object" }`.
   * Reads the string reply (`rawResult`) and parses it into a JS object (`parsedResult`) using `JSON.parse()`.
   * Saves the model's reply back into `MESSAGES_DB` as `role: 'assistant'` so the model remembers its own previous thought on the next iteration.
   * Prints the current step to the terminal: `(INITIAL): ...`, `(THINK): ...`, etc.
5. **Check Exit Condition:** If `parsedResult.step` is `"output"` (case-insensitive), `break` exits the loop and the script finishes.
6. **Trigger the Next Turn:** Otherwise, pushes `{ role: "user", content: "Next step" }` into `MESSAGES_DB` and repeats from Step 4.

---

## 2. Important Lines Explained

| Code Line / Block | What It Does & Why It Matters |
| :--- | :--- |
| `process.loadEnvFile();` | Built-in Node.js method (v20.12+) that loads variables from `.env` in your current working directory into `process.env`. |
| `baseURL: "https://api.groq.com/openai/v1"` | Redirects the OpenAI SDK to Groq's servers instead of OpenAI's default endpoint. |
| `const SYSTEM_PROMPT = \`...\`;` | Defines the **state machine contract**: the allowed steps (`INITIAL`, `THINK`, `ANALYSE`, `OUTPUT`), the rules, and the expected JSON keys (`step`, `text`). |
| `const MESSAGES_DB = [{ role: 'system', ... }]` | Acts as the model's **short-term memory**. LLMs are stateless, so you must resend the full message history on every loop iteration. |
| `MESSAGES_DB.push({ role: 'user', content: prompt })` | Appends the initial user question right after the system prompt before the loop begins. |
| `while (true)` | Keeps the agentic loop running until the model explicitly reaches the `"OUTPUT"` step. |
| `response_format: { type: "json_object" }` | Forces Groq to return valid JSON (prevents markdown ```` ```json ```` wrappers or conversational filler that would crash `JSON.parse`). |
| `const rawResult = result.choices[0].message.content;` | Extracts the raw JSON string from the first completion choice returned by the API. |
| `const parsedResult = JSON.parse(rawResult);` | Converts the JSON string into a JavaScript object so you can access `parsedResult.step` and `parsedResult.text`. |
| `MESSAGES_DB.push({ role: 'assistant', content: rawResult })` | Records the model's current step in history. Without this line, the model would repeat `INITIAL` forever. |
| `if (parsedResult.step.toLowerCase() === 'output') break;` | Termination guard. Uses `.toLowerCase()` so `"OUTPUT"`, `"Output"`, or `"output"` all cleanly stop the loop. |
| `MESSAGES_DB.push({ role: "user", content: "Next step" })` | **Critical for Groq/open-weight models.** Restores alternating `user` → `assistant` → `user` turns so the model generates one fresh step instead of continuing its previous reply and concatenating multiple JSON objects. |

---

## 3. Small Gotchas in This Version

* **Add a loop cap:** Replace `while (true)` with a `MAX_STEPS` counter (e.g., `15`) so a stuck model can never loop infinitely and burn your Groq rate limit.
* **Watch out for `400 json_validate_failed`:** If Groq ever rejects a turn for gluing two JSON objects together (`{...}{...}`), rewrite the `Example:` inside `SYSTEM_PROMPT` as turn-by-turn `User: Next step` / `Assistant: {"step": ...}` JSON pairs, fix the missing quote in `"text": "The Actual Text"`, and add `temperature: 0`.