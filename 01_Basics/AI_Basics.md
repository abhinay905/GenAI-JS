# Lecture 01: How Transformers & LLMs Work (Intuitive Guide)

> **The Big Picture (End-to-End Flow):**
> Raw Text → **Tokens** (IDs) → **Embeddings** (Meaning) + **Position** (Order) → **Self-Attention** (Tokens talk to each other) → **Softmax** (Probabilities) → **Pick Next Token** → Repeat.

---

## 1. Tokenization (Input & Output Tokens)
Models cannot read raw text—they only work with numbers. **Tokenization** breaks text into small chunks called **tokens** and assigns each chunk an ID from a fixed dictionary (the **vocabulary**).

- **Subword Tokenization:** Instead of splitting by single letters (too long) or full words (vocabulary gets too huge and breaks on typos/code), LLMs use subwords (algorithms like **BPE** or **SentencePiece**).
  - Common words stay intact: `"apple"` = 1 token.
  - Rare or long words split into reusable pieces: `"unhappiness"` → `["un", "happi", "ness"]`.
- **Rule of thumb (English):** `1 token ≈ 4 characters ≈ 0.75 words`.
- **Modern Vocabularies:** Modern models (GPT-4o, Llama 3, Gemini) hold **100K to 256K+ tokens** in their vocabulary, making code and non-English languages much cheaper and faster to process.

### Input Tokens vs. Output Tokens
| Feature | Input Tokens (Your Prompt) | Output Tokens (Model's Reply) |
| :--- | :--- | :--- |
| **What it includes** | System prompt, chat history, user message, tool definitions | The generated response (+ hidden thinking steps in reasoning models) |
| **How it's processed** | **All at once** (in parallel) | **One token at a time** (sequentially) |
| **Speed & API Cost** | Fast and cheap | Slower and typically **3x–5x more expensive** |

> **Context Window:** The maximum total number of tokens (`Input + Output`) a model can hold in its working memory at one time (modern LLMs range from 128K to 1M+ tokens).

---

## 2. Embeddings (How Words Connect in Space)
A token ID like `15496` is just a random label—it carries zero meaning. The **Embedding Layer** turns each token ID into a long list of numbers (a **vector**) that acts like GPS coordinates for that word's meaning.

- **Meaning as Location (3D Space Intuition):** Imagine plotting every word inside a 3D room. Words with similar meanings cluster in the same corner (`"cat"` and `"dog"` sit right next to each other, while `"apple"` sits across the room).
- **Relationships as Direction:** Moving from `"man"` to `"woman"` goes in the exact same direction and distance as moving from `"king"` to `"queen"`. That is how LLMs grasp analogies and relationships.
- **Real-World Scale:** We visualize this in 3D to make sense of it, but real LLMs place words in **thousands of dimensions** (4,000 to 16,000+ coordinates per word) so a single token can track grammar, tone, language, and facts all at once.
- **Static at First:** Right after the embedding layer, `"bank"` has the exact same coordinates in *"river bank"* and *"bank account"*. Context hasn't been added yet.

---

## 3. Positional Encoding (How Word Order Works)
Unlike humans reading left-to-right, Transformers read **all input tokens simultaneously**. Without position information, `"Dog bites man"` and `"Man bites dog"` would look identical to the model.

- **2017 Paper Approach (Sinusoidal):** Stamps each token's embedding with a unique pattern representing its exact spot (`word #1`, `word #2`, `word #3`).
- **Modern LLMs (RoPE — Rotary Positional Embeddings):** Used by Llama, Gemma, Qwen, Mistral, and DeepSeek. Instead of stamping fixed spot numbers at the start, RoPE encodes the **relative distance** between words (e.g., *"this word is 3 spots before that word"*). This allows modern models to handle massive context windows without getting confused.

---

## 4. Self-Attention (How Tokens Talk to Each Other)
Self-Attention is the breakthrough that gives words **context**. In *"The animal didn't cross the street because **it** was too tired"*, Self-Attention lets `"it"` look back at `"animal"` and absorb its meaning so the model knows what `"it"` refers to.

### The Q, K, V Mental Model (Like a Search Engine)
To communicate, every token creates three roles for itself:
- **Query (Q) — "What am I looking for?"** (`"it"` asks: *"I'm a pronoun—which earlier noun do I belong to?"*)
- **Key (K) — "What do I represent?"** (`"animal"` advertises *"living creature"*; `"street"` advertises *"road/place"*.)
- **Value (V) — "What info will I share if we match?"** (The actual meaning of `"animal"` that gets blended into `"it"`.)

### How One Attention Step Flows
1. **Match:** Compare every token's **Query** against every other token's **Key** to score how relevant they are to each other.
2. **Balance (Scale):** Tone down the raw scores so they don't grow too extreme.
3. **Mask Future Words (Causal Masking):** Generative LLMs block every token from looking ahead at future words—otherwise the model would cheat during training.
4. **Convert to Percentages (Softmax):** Turn relevance scores into attention weights that add up to `100%` (e.g., `"it"` pays `72%` attention to `"animal"`, `15%` to `"tired"`, `4%` to `"street"`).
5. **Blend:** Combine the **Values** using those percentages. Now `"it"` carries the context of `"animal"`.

### Multi-Head Attention & Modern Upgrades
- **Multi-Head Attention:** Runs dozens of attention lookups in parallel. One "head" tracks pronouns, another tracks verb tense, and another matches opening `{` and closing `}` brackets in JavaScript code.
- **Modern Speedups (GQA & FlashAttention):** Modern LLMs share Keys and Values across heads (**Grouped-Query Attention**) and optimize GPU memory access (**FlashAttention**) so long prompts don't crash or lag.

---

## 5. Next-Token Prediction, Softmax & Sampling
After passing through dozens of stacked Transformer layers, the model looks at the final updated representation of the last token to predict what comes next.

1. **Raw Scores (Logits):** The model gives every single word in its entire vocabulary (e.g., 128,000 words) a raw score—positive for likely words, negative for unlikely ones.
2. **Softmax (Scores → Probabilities):** **Softmax** converts those messy raw scores into clean **probabilities between `0%` and `100%`** that add up to `100%` across the whole vocabulary (e.g., `"mat": 62%`, `"rug": 20%`, `"floor": 11%`, `"banana": 0.0001%`).
3. **Autoregressive Loop:** The model picks **one** word, appends it to the end of the prompt, and feeds the whole thing back in to predict the next word—repeating until it outputs a special **Stop (EOS)** token or hits your `max_tokens` limit.

### Controlling Randomness (Parameters You Use in JS APIs)
If the model always picked the #1 highest percentage word, replies would feel robotic and repetitive. You tune how it picks using:

| Parameter | Plain-English Effect | When to Use in JS Apps |
| :--- | :--- | :--- |
| **`temperature`** | Controls creativity vs. predictability. **Low (`0.0–0.2`)** makes top words dominate; **High (`0.8–1.2`)** levels the playing field so surprising words get picked. | Low for code, extraction, & JSON; medium/high for brainstorming & copywriting. |
| **`top_k`** | Only lets the model pick from the top `K` highest-ranked words (e.g., top 40) and ignores the rest. | Optional safety cap against weird words. |
| **`top_p`** | Keeps only the smallest group of top words whose probabilities add up to `P` (e.g., `90%`). Adapts automatically whether the answer is obvious or open-ended. | Usually set `0.9–0.95` (tune either `temperature` OR `top_p`, not both). |
| **Structured Outputs** | Forces the API to block any token that would break your JSON Schema before picking a word. | Use whenever your JS backend expects strict, valid JSON from an LLM. |

---

## 6. Complete Transformer Architecture ("Attention Is All You Need")
The famous 2017 paper was built for **language translation**, so it had two halves:

- **Encoder (Left Side — The Reader):** Reads the entire input sentence at once in both directions to deeply understand it. Made of **Multi-Head Attention** + a **Feed-Forward Network** (where each token processes info and stores factual knowledge).
- **Decoder (Right Side — The Writer):** Generates the output one word at a time. Uses **Masked Self-Attention** (can't peek ahead), **Cross-Attention** (checks back with the Encoder's notes to see which source word to translate next), and a **Feed-Forward Network**.
- **Two Essential Stability Tricks:**
  - **Residual (Skip) Connections:** Shortcut paths that carry a token's original information safely past each layer so signals don't get lost in very deep networks.
  - **Layer Normalization (`Add & Norm`):** Keeps numbers balanced and well-behaved between layers so training stays stable.

### The 3 Transformer Families
1. **Encoder-Only** (e.g., BERT, embedding models): Best for understanding text, search, and **RAG embeddings**.
2. **Encoder-Decoder** (e.g., 2017 paper, T5): Best for translation and summarization.
3. **Decoder-Only** (e.g., GPT, Gemini, Claude, Llama, DeepSeek): Drops the Encoder and Cross-Attention completely. Almost every modern generative LLM uses this unified design because it scales best.

### What Modern LLMs Changed Since 2017
- **Decoder-Only** replaced Encoder-Decoder for general AI assistants.
- **Pre-Norm & RMSNorm** replaced Post-Norm & LayerNorm for faster, more stable training.
- **SwiGLU** replaced ReLU inside Feed-Forward layers for stronger accuracy.
- **RoPE + GQA + FlashAttention** replaced original positional encoding and standard attention for huge context windows.
- **Mixture of Experts (MoE):** Instead of activating the whole brain for every word, a router sends each token to only a few specialized "expert" sub-networks—giving massive knowledge at much lower speed/cost.

---

## 7. Training Phase (Cross-Entropy Loss & Backpropagation)
A brand-new model starts with completely random weights and outputs gibberish. Training teaches it language by playing a giant "guess the next word" game across trillions of tokens.

### How a Training Step Works
1. **Forward Pass (Teacher Forcing):** Because we already have the full real sentence, the model makes predictions for every single word position in parallel (with causal masking hiding future words).
2. **Cross-Entropy Loss (The Report Card):** Measures how wrong the model was by checking what probability it gave to the **actual correct word**:
   - Gave `90%` to the right word → **tiny penalty** (good job).
   - Gave `1%` to the right word → **huge penalty** (major mistake).
3. **Backpropagation (Tracing the Blame):** Works backward from that penalty through every layer of the network to figure out which internal weights pushed the model toward the wrong answer.
4. **Weight Update (Optimizer):** Nudges millions/billions of weights slightly in the direction that shrinks the mistake. Repeat this loop hundreds of thousands of times, and the model learns grammar, code, and reasoning.

### Modern 3-Stage Training Pipeline
1. **Pre-Training:** Predicts next words on trillions of internet/book/code tokens → produces a **Base Model** (just an autocompleter, not a helpful assistant yet).
2. **SFT (Supervised Fine-Tuning):** Trains on curated `User → Assistant` conversations so it learns to follow instructions and use tools.
3. **Post-Training Alignment & Reasoning RL:** Uses human preference feedback (**RLHF / DPO**) for helpfulness and safety, plus **Reinforcement Learning with Verifiable Rewards (RLVR)** where models practice math and coding problems, check if their code passes tests, and learn step-by-step reasoning.

---

## 8. Inference Phase (Prefill, Decode & KV Cache)
Once training ends, all model weights are **locked (frozen)**. Every time your JavaScript app calls an LLM API, you are running **Inference**—no loss calculation, no backpropagation, no learning.

Inference happens in two distinct phases:

1. **Prefill (Reading Your Prompt):**
   - Processes your entire input prompt **all at once in parallel**.
   - Determines **TTFT (Time To First Token)**—how long your user waits before text starts appearing.
   - Saves the calculated Keys and Values for every input token into GPU memory (**KV Cache**).
2. **Decode (Writing the Answer):**
   - Generates **one token at a time** in a loop.
   - Instead of re-reading and recalculating the entire conversation for every new word, the GPU pulls old Keys and Values from the **KV Cache** and only calculates the single newest word.
   - Limited by how fast the GPU can shuffle memory around—which is why streaming feels word-by-word and why **output tokens cost 3x–5x more than input tokens**.

### Modern Inference Tricks Useful for JS Devs
- **Prompt Caching:** LLM APIs let you reuse the **Prefill KV Cache** across requests if you send the same long system prompt or document repeatedly—slashing latency and API bills.
- **Test-Time Compute (Thinking Models):** Modern reasoning models spend extra decode time thinking through hard bugs or logic puzzles step-by-step before giving the final answer.
- **Quantization:** Compresses frozen weights to take less GPU memory, making models run much faster (even locally on consumer laptops).