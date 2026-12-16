## Temperature Parameter

**Temperature** controls the randomness of an LLM's output by adjusting the probability distribution of the next token before sampling.

* **Low temperature (near `0`):** Sharpens probabilities so the highest-scoring token almost always wins—predictable, focused, and consistent.
* **High temperature (`1.0 – 2.0`):** Flattens probabilities so less-likely tokens get picked more often—more creative and varied, but prone to drift or broken syntax.

### Setting `temperature: 0` (Greedy Decoding)
At `0`, the model stops random sampling and picks the single highest-probability token at every step.

* **Use for:** JSON outputs, tool-calling agents (`04_cot_tool.js`), math, code generation, and classification.
* **Caveat:** Near-deterministic, not 100% identical every single run—GPU floating-point rounding and server batching can still cause rare tie-breaking differences.

```javascript
const result = await client.chat.completions.create({
  model: "openai/gpt-oss-120b",
  temperature: 0, // Consistent structure for JSON & tool calls
  response_format: { type: "json_object" },
  messages: MESSAGES_DB,
});
```

### Quick Reference

| Value | Behavior | Best Used For |
| :--- | :--- | :--- |
| **`0.0`** | Strict, repeatable (greedy decoding) | JSON agents, tool calling, math, data extraction |
| **`0.2 – 0.5`** | Focused with slight phrasing variety | Coding assistants, summaries, technical Q&A |
| **`0.7 – 1.0`** | Balanced creativity *(typical default)* | General chat, brainstorming, drafting text |
| **`1.2 – 2.0`** | High randomness, prone to hallucination | Experimental creative writing *(breaks JSON)* |


## Why Changing Only the `SYSTEM_PROMPT` Fixed `04_cot_tool.js`

Without changing a single line of JavaScript, replacing the `SYSTEM_PROMPT` fixed the `400 json_validate_failed` crash. This happens because of a core rule in prompt engineering: **LLMs follow the pattern of your examples more strongly than your written rules.**

### What Went Wrong in the Old Prompt

The old prompt had a hidden contradiction between its **Rules** and its **Examples**:

1. **Stacked multi-step examples:** The rules said *"output one step at a time"*, but both examples stacked `INITIAL` → `THINK` → `TOOL_REQUEST` → `ANALYSE` → `OUTPUT` together in a single block.
2. **No turn boundaries:** The examples never showed the `User: Next step` or `User: {"step": "TOOL_OUTPUT", ...}` messages that the `while` loop actually sends between turns.
3. **Plain text instead of JSON:** The example lines used plain text (`-"THINK": ...`) instead of valid JSON objects, leaving the model to guess how to format each turn.

**Result:** Once the model got close to the answer (or right after a tool call), it copied the stacked example and dumped two JSON objects in one reply:

```json
{"step":"THINK","text":"..."}{"step":"TOOL_REQUEST","functionName":"getWeatherData","input":"Ayodhya"}
```

Groq's `response_format: { type: "json_object" }` only allows **one** JSON object per reply, so it rejected the response with `400 json_validate_failed`.

---

### Why the New Prompt Fixed It

The new prompt aligned the **examples** with the exact runtime behavior of the `while` loop:

| Aspect | Old Prompt (Failed) | New Prompt (Worked) |
| :--- | :--- | :--- |
| **Structure** | All steps stacked in one block | Turn-by-turn `User:` / `Assistant:` pairs |
| **Turn Signals** | Missing | Explicitly shows `User: Next step` and `TOOL_OUTPUT` |
| **Output Format** | Plain text (`-"THINK": ...`) | Strictly **one** valid JSON object per `Assistant:` turn |
| **Rule Alignment** | Examples contradicted the "one step" rule | Rules and examples reinforced the exact same pattern |

```text
# Pattern the model learned from the new prompt:
User: What is the weather of Goa?
Assistant: {"step": "INITIAL", "text": "..."}   <-- Stops after ONE JSON object
User: Next step
Assistant: {"step": "THINK", "text": "..."}     <-- Stops after ONE JSON object
User: Next step
Assistant: {"step": "TOOL_REQUEST", ...}        <-- Stops after ONE JSON object
```

---

### Key Takeaway for Future Agents

Whenever a structured-output or agent loop breaks with malformed/concatenated JSON, **check your `SYSTEM_PROMPT` examples before rewriting your JS code**:
* Your few-shot examples must mirror the **exact turn structure** (`user` / `assistant` alternation) and **exact JSON schema** your loop sends and expects at runtime.
* Pair clean examples with `temperature: 0` to keep the behavior consistent across runs.

## Running CLI Commands in Node.js (`executeCommandOnCli`)

```javascript
import { exec } from "node:child_process";

async function executeCommandOnCli(cmd) {
  return new Promise((resolve, reject) => {
    exec(cmd, (err, out) => {
      if (err) return resolve(`There was an error ${err}`);
      else return resolve(out);
    });
  });
}
```

This helper lets an AI agent execute terminal commands on your machine using `await`, without crashing the script if a command fails.

---

### Core Concepts

1. **`child_process`**
   When you run `node app.js`, Node runs as an OS process. JavaScript cannot run shell commands on its own, so Node provides the built-in `child_process` module to open a hidden background terminal (a "child" process) and run OS commands.

2. **`exec(cmd, callback)`**
   A function inside `child_process` that opens a system shell (`cmd.exe` on Windows, `/bin/sh` on macOS/Linux), runs `cmd`, and calls `(err, out) => { ... }` once finished:
   * `err` — An `Error` object if the command failed (otherwise `null`).
   * `out` (`stdout`) — The text printed by the terminal.
   * **Limitation:** `exec` is callback-based, so you cannot directly `await exec(cmd)`.

3. **`new Promise((resolve, reject) => ...)` (Promisification)**
   Wraps callback-based code so it works with `async/await`.
   * `resolve` is a function JavaScript hands to you.
   * Calling `await executeCommandOnCli(cmd)` pauses your code until `resolve(value)` is called—whatever `value` you pass into `resolve` becomes the returned result of `await`.

---

### Why Errors Use `resolve()` Instead of `reject()`

In standard JS, errors call `reject(err)` (which throws an exception). Inside an **AI agent loop**, throwing an uncaught error crashes the whole program whenever the LLM runs a bad command (like `mkdir weather` when the folder already exists).

By calling `resolve(\`There was an error ${err}\`)` instead:
* The script stays alive.
* The error message is returned as a normal string and pushed to `MESSAGES_DB` as `TOOL_OUTPUT`.
* The LLM reads the error and recovers on the next turn.

---

### Step-by-Step Flow

1. Agent calls `const toolResult = await executeCommandOnCli("dir")` and pauses.
2. `new Promise` runs immediately and provides the `resolve` callback.
3. `exec` runs `"dir"` in a hidden background shell.
4. When finished, `exec` triggers `(err, out) => { ... }`.
5. `resolve(...)` unpauses `await` and assigns the output string to `toolResult`.

---

### Quick Improvements for Real Projects

| Issue | Fix |
| :--- | :--- |
| **Silent commands** (`mkdir`, file writes) return `""` | `resolve(out.trim() \|\| "Command executed successfully")` |
| **Missing error details** written to `stderr` | Capture the 3rd callback arg: `(err, stdout, stderr) => ...` |
| **Verbose Promise wrapper** | Use Node's built-in `util.promisify(exec)` inside a `try/catch` |