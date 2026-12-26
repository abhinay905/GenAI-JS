## Streaming Responses

**Streaming** sends the model's output chunk-by-chunk over **Server-Sent Events (SSE)** as tokens are generated, instead of waiting for the entire response to finish. Total generation time stays roughly the same, but **Time to First Token (TTFT)** drops to a fraction of a second—creating the real-time typewriter effect.

---

### Core Building Blocks

1. **`stream: true`**
   Tells `client.responses.create()` to keep the HTTP connection open and immediately return an **async iterable stream** of lifecycle events instead of blocking for a single final `result.output_text`.

2. **`for await (const event of stream)`**
   A standard `for...of` loop only iterates over data already in memory. **`for await...of`** pauses on each iteration until the next event packet arrives from the server, runs the loop body, and repeats until the stream closes.

3. **Filtering by `event.type`**
   The Responses API emits multiple lifecycle events (`response.created`, `response.in_progress`, `response.output_text.delta`, `response.completed`).
   * Checking `if (event && event.delta)` works for basic demos, but reasoning models (like `openai/gpt-oss-120b`) and tool calls can also emit `.delta` fields for internal reasoning or JSON arguments.
   * Filter explicitly by event type in real apps so only final text chunks are printed:
     ```javascript
     if (event.type === "response.output_text.delta") {
       process.stdout.write(event.delta);
     }
     ```

4. **`process.stdout.write()` vs. `console.log()`**

   | Method | Behavior | Result During Streaming |
   | :--- | :--- | :--- |
   | **`console.log(chunk)`** | Automatically appends a newline (`\n`) | Every token prints on a new vertical line |
   | **`process.stdout.write(chunk)`** | Writes raw text with **no** newline | Chunks stitch together smoothly on one line |

---

### Practical Tips

* **Add a final newline:** Call `console.log()` once after the `for await` loop finishes so your terminal prompt doesn't stick to the last word.
* **Saving streamed output to history:** Streaming does not automatically populate `result.output_text`. If you need the full reply for `MESSAGES_DB`, accumulate each chunk as it arrives:
  ```javascript
  let fullReply = "";

  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      process.stdout.write(event.delta);
      fullReply += event.delta;
    }
  }

  console.log(); // Clean newline after stream ends
  MESSAGES_DB.push({ role: "assistant", content: fullReply });
  ```