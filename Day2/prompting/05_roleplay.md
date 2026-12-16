## Roleplay Prompting & Persona Cloning

**Roleplay prompting** (persona prompting) assigns the LLM a specific identity, domain expertise, tone, and set of boundaries inside the `system` message. Instead of defaulting to a generic "helpful assistant" voice, the model adapts its vocabulary, depth, and formatting to match the role.

> **Roleplay vs. Chain-of-Thought:** Use **roleplay** to control *voice, tone, and domain focus* (`temperature: 0.5 – 0.8`), and use **Chain-of-Thought / tools** to control *reasoning accuracy* (`temperature: 0`).

---

### Core Techniques

1. **Identity & Speech Mechanics:** Define who the model is and *how* it writes—sentence length, formality, language mix (e.g., English vs. Hinglish), and punctuation habits—rather than relying on vague adjectives like *"chill"* or *"funny"*.
2. **Negative Constraints:** Explicitly forbid default LLM habits that break character, such as polite openers (*"Great question!"*, *"Certainly!"*), unsolicited bullet lists, headings, or sign-offs.
3. **Few-Shot Voice Cloning:** Seed `MESSAGES_DB` with 3–5 real `user` / `assistant` dialogue pairs from the target persona. Models imitate the rhythm and phrasing of concrete examples far more reliably than written rules alone.

---

### Implementation Pattern (`05_roleplay_chat.js`)

```javascript
const SYSTEM_PROMPT = `
You are roleplaying as a pragmatic Senior Backend Engineer mentoring a junior dev.

Speech Mechanics:
- Keep replies concise (2-4 lines) and conversational.
- Focus on real-world trade-offs (latency, edge cases, database load).

Negative Constraints (STRICTLY AVOID):
- Do NOT use polite filler ("Great question!", "Happy to help!").
- Do NOT use markdown headings, numbered lists, or emojis.
`;

const MESSAGES_DB = [
  { role: "system", content: SYSTEM_PROMPT },

  // Few-shot voice examples lock in tone and length
  { role: "user", content: "Should I add Redis caching to every endpoint?" },
  {
    role: "assistant",
    content:
      "Only if you enjoy debugging stale data at 2 AM. Measure your slow queries first, index your database properly, and only cache endpoints that actually bottleneck under load.",
  },
];

// Typical sampling config for natural persona dialogue
const response = await client.chat.completions.create({
  model: "qwen/qwen3.8-27b",
  temperature: 0.6,
  messages: MESSAGES_DB,
});
```

### Quick Reference

| Technique | Where It Lives | Purpose |
| :--- | :--- | :--- |
| **Role & Mechanics** | `system` message | Sets expertise, sentence length, and vocabulary |
| **Negative Constraints** | `system` message | Strips generic AI filler and unwanted formatting |
| **Few-Shot Voice Examples** | Initial `user`/`assistant` turns | Locks in real phrasing, slang, and rhythm |