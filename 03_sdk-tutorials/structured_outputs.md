## Structured Outputs with Zod

**Structured Outputs** constrain the LLM at decode time so its response strictly matches a predefined schema (exact keys, nesting, and data types). Pairing **Zod** with the OpenAI SDK eliminates brittle prompt instructions and manual `JSON.parse()` calls.

---

### JSON Mode vs. Structured Outputs

| Feature | JSON Mode (`json_object`) | Structured Outputs (`zodTextFormat` + `responses.parse`) |
| :--- | :--- | :--- |
| **Guarantee** | Valid JSON syntax only (model can still rename or drop keys) | Strict adherence to your exact schema, keys, and types |
| **Parsing** | Manual `JSON.parse(content)` | Automatic via `result.output_parsed` |
| **Schema Validation** | None built-in | Validated directly against your Zod schema |
| **Reliability** | Often needs retry loops and detailed format examples | High reliability out of the box on supported models |

---

### Core Building Blocks

1. **Zod Schema (`z.object` + `.describe()`):** Defines the exact shape you want back and embeds field-level instructions for the model.
2. **`zodTextFormat(schema, name)`:** Helper imported from `openai/helpers/zod` that converts your Zod schema into the strict JSON Schema expected by `text.format`.
3. **`client.responses.parse()`:** Replaces `client.responses.create()` when using schemas—sends the request, then parses and validates the reply automatically.
4. **`result.output_parsed`:** Returns the final, validated JavaScript object (no `JSON.parse()` needed).

---

### Line-by-Line Breakdown

#### 1. Defining a Single Item (`RiskSchema`)

```javascript
const RiskSchema = z.object({
  title: z.string().describe("the actual title for risk"),
  tags: z.array(z.string()).describe("3-4 tags for this risk"),
  score: z.number().min(1).max(5).describe("risk level out of 5"),
});
```

* **`z.object({ ... })`:** Declares a blueprint for a single risk object with exactly three required keys: `title`, `tags`, and `score`.
* **`title: z.string().describe(...)`:** Enforces that `title` must be a plain string. `.describe()` is compiled into the JSON Schema's `description` field—the LLM reads it as a mini-prompt telling it what belongs in that key.
* **`tags: z.array(z.string()).describe(...)`:** Enforces a JavaScript array where every element is a string (never a comma-separated string or numbers). The description `'3-4 tags for this risk'` guides the model on how many tags to generate.
* **`score: z.number().min(1).max(5).describe(...)`:** Enforces a numeric value rather than text like `"High"`. `.min(1).max(5)` adds lower/upper bounds so Zod validates that the score stays within 1–5, while `.describe('risk level out of 5')` tells the model the rating scale.

---

#### 2. Wrapping the Root Output (`outputSchema`)

```javascript
const outputSchema = z.object({
  risks: z.array(RiskSchema).describe("array of risks"),
});
```

* **Schema Composition (`z.array(RiskSchema)`):** Reuses `RiskSchema` as the item type of an array, meaning every element inside `risks` must match `{ title, tags, score }`.
* **Why wrap it in `z.object({ risks: ... })`?** Structured Outputs requires the **top-level root** of the response to be a JSON object (`{ ... }`), never a bare array (`[ ... ]`). Passing `z.array(RiskSchema)` directly as the root schema will be rejected by the API.

---

#### 3. Wiring the Schema into the API (`text.format`)

```javascript
text: {
  format: zodTextFormat(outputSchema, "risks"),
},
```

* **`text`:** The Responses API configuration block for text output (this replaces `response_format` from the older Chat Completions API).
* **`format`:** Tells the API *how* to constrain the generated text—instead of free-form prose, it must follow a strict JSON Schema.
* **`zodTextFormat(outputSchema, "risks")`:** Does two jobs behind the scenes:
  1. **Translates Zod → JSON Schema:** LLMs and REST APIs do not understand Zod directly. `zodTextFormat` converts `outputSchema` into a strict JSON Schema object (`type: "json_schema"`, `strict: true`, `additionalProperties: false`, all fields marked required) that the model's decoder enforces token-by-token.
  2. **Labels & attaches the validator:** The second argument (`"risks"`) is a required schema name used by the API to identify the contract (alphanumeric, underscores, or hyphens). When used with `client.responses.parse()`, it also lets the SDK automatically run `outputSchema.parse()` on the raw JSON reply and populate `result.output_parsed`.

---

### Practical Gotchas

* **Top-level must be an object:** Always wrap arrays inside `z.object({ items: z.array(...) })`.
* **Inspecting nested output:** Node's `console.log()` hides nested arrays past 2 levels (`tags: [Array]`). Use `console.dir(result.output_parsed, { depth: null })` or `JSON.stringify(result.output_parsed, null, 2)`.
* **Model support on Groq:** Not every model supports strict Structured Outputs. Models like `openai/gpt-oss-120b` support strict mode reliably on Groq's Responses API.