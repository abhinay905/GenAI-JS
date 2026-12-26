# Retrieval-Augmented Generation (RAG) — How It Works

**Retrieval-Augmented Generation (RAG)** is an architectural pattern that connects a Large Language Model (LLM) to an external knowledge base at runtime. Instead of relying solely on what the model memorized during training, the system **retrieves** the most relevant pieces of information for a user's query and **augments** the LLM's prompt with that data so it can **generate** a grounded, accurate answer.

---

## 1. Why RAG Exists

Out of the box, LLMs face four core limitations:

1. **Knowledge Cutoff:** Models only know data available up to their training cutoff date.
2. **No Access to Private Data:** Models cannot see your internal docs, PDFs, or private databases unless you supply them.
3. **Hallucinations:** When asked about unfamiliar facts, models often generate confident-sounding but fabricated answers.
4. **Context Window & Cost Limits:** Sending entire books or large document sets in every prompt is slow, expensive, and degrades accuracy (the **"Lost in the Middle"** effect).

RAG solves these by fetching *only* the specific paragraphs needed to answer the current question.

---

## 2. How RAG Works: The Two Pipelines

Every RAG system is divided into two distinct phases:
1. **The Indexing Pipeline (Offline / Ingestion):** Prepares and stores your data as searchable vectors. Runs once per document (or whenever documents change).
2. **The Query Pipeline (Online / Retrieval & Generation):** Searches those vectors in real time and feeds the best matches to an LLM to answer the user's question.

---

### Phase 1: The Indexing Pipeline (Offline)

The goal of the indexing pipeline is to transform raw files into structured, mathematically searchable records inside a vector database.

#### Step 1: Document Loading
Raw files (PDFs, Markdown, HTML, Word docs, Notion pages, database rows) are parsed into plain text along with **metadata** such as `source`, `pageNumber`, `author`, `createdAt`, or `accessRole`.
* **How loaders behave:** Standard text loaders extract only the embedded text layer. Font styling and colors are stripped away, while images, charts, and scanned pages are skipped unless passed through OCR or a vision model first.
* **Why metadata matters:** Metadata travels alongside the text so the final answer can cite exact page numbers or file names, and so queries can filter documents by category or user permission.

#### Step 2: Chunking (Text Splitting)
Whole documents cannot be embedded as a single vector—compressing 100 pages into one vector averages out all the details into a vague summary, and raw full-length documents won't fit cleanly into an LLM prompt. Documents are therefore split into smaller segments called **chunks**.

* **Chunk Size:** The target length of each piece (measured in characters or tokens, typically 300–1,000 tokens).
  * *Too small:* Strips away surrounding context (e.g., *"It grew by 40%"* without stating what *"it"* refers to).
  * *Too large:* Dilutes the vector's focus and crowds the LLM prompt with irrelevant text.
* **Chunk Overlap:** Adjacent chunks intentionally share a small border (commonly 10–20% of chunk size) so sentences or ideas sitting on a split boundary remain intact in at least one chunk.
* **Common Splitting Strategies:**
  * **Fixed-Size Splitting:** Cuts strictly every $N$ characters or tokens. Simple and fast, but frequently slices mid-sentence.
  * **Recursive Character Splitting:** Splits along natural boundaries in priority order—paragraphs (`\n\n`), then newlines (`\n`), then sentences, then spaces—falling back to smaller separators only when a block exceeds the chunk size. This is the standard default.
  * **Document-Aware / Semantic Splitting:** Splits along structural markers (Markdown headings, HTML tags, code functions) or detects topic shifts between consecutive sentences using embeddings.

#### Step 3: Generating Embeddings
Each text chunk is sent through an **Embedding Model**—a specialized neural network trained specifically to encode semantic meaning (distinct from the chat/generation LLM).

* **What an Embedding Is:** A dense array of floating-point numbers (a **vector**), commonly 768, 1536, or 3072 dimensions long (e.g., `[0.012, -0.048, 0.231, ...]`).
* **Meaning as Geometry:** Each dimension captures abstract semantic features. Texts with similar *meaning* land close together in this high-dimensional space, even if they share zero exact keywords. For example, *"How do I reset my login credentials?"* and *"Forgot password recovery steps"* produce vectors pointing in nearly the same direction.
* **Strict Consistency Rule:** The exact same embedding model (and output dimension) used to index documents **must** be used to embed user queries later. Different embedding models map text into completely incompatible vector spaces.

#### Step 4: Storing in a Vector Database
Every embedded chunk is saved as a record (often called a **Point** or **Document**) inside a **Vector Database** (e.g., Qdrant, Pinecone, Weaviate, pgvector). Each record contains three parts:
1. **Vector:** The numerical embedding array.
2. **Payload / Content:** The original raw text of the chunk (needed later so the LLM can actually read it—you cannot reverse a vector back into exact words).
3. **Metadata:** Structured key-value pairs (`pageNumber`, `source`, `category`, etc.) for citations and filtering.

**How Vector Databases Stay Fast (ANN & HNSW):**
Comparing a query vector against millions of stored vectors one by one (exact brute-force search) is too slow at scale. Vector databases build **ANN (Approximate Nearest Neighbor)** indexes—most commonly **HNSW (Hierarchical Navigable Small World)** graphs. HNSW organizes vectors into multi-layered proximity graphs (similar to express highways over local roads), allowing the database to jump straight to the right neighborhood and return top matches in milliseconds with minimal loss in accuracy.

---

### Phase 2: The Query Pipeline (Online / Retrieval & Generation)

The query pipeline runs live every time a user submits a question.

#### Step 1: Embed the User Query
The user's raw question is passed through the **exact same embedding model** used in Phase 1, converting the question into a single **query vector** of the same dimensionality.

#### Step 2: Similarity Search (Retrieval)
The query vector is sent to the vector database, which searches its index for the **Top-$K$** most similar stored chunks (for example, `k = 5`). If metadata filters are provided (e.g., `fileName = "book.pdf"`), the database restricts the search to matching records.

**How Similarity Is Measured:**

| Metric | What It Calculates | When to Use It |
| :--- | :--- | :--- |
| **Cosine Similarity** | The angle between two vectors (ignores vector length/magnitude) | **Default for text & RAG** — compares pure semantic direction |
| **Dot Product** | Angle *and* magnitude combined | Pre-normalized vectors (gives the same ranking as Cosine, slightly faster) |
| **Euclidean Distance (L2)** | Straight-line distance between vector endpoints | Spatial/image embeddings or when vector magnitude matters |

The database returns the top $K$ records, including each chunk's original **text payload**, **metadata**, and **similarity score**.

#### Step 3: Prompt Augmentation
The retrieved chunks are formatted and injected into a prompt template alongside the user's original question. A well-structured RAG prompt contains three layers:

1. **System Instructions:** Rules telling the LLM to answer *only* from the provided context, say *"I don't know"* if the answer is missing, and cite source metadata (like page numbers).
2. **Retrieved Context:** The raw text and metadata of the Top-$K$ chunks, clearly wrapped or delimited so the LLM treats them as passive reference material rather than instructions.
3. **User Query:** The user's original question.

#### Step 4: Generation
The assembled prompt is sent to the **Generation LLM** (e.g., Gemini, Groq, OpenAI). The LLM reads the retrieved chunks, synthesizes the relevant facts, ignores irrelevant noise in the chunks, and generates (or streams token-by-token) a coherent, grounded answer back to the user—complete with source references extracted from the chunk metadata.

---

## End-to-End Flow Summary

```text
[INDEXING PIPELINE — OFFLINE]
Raw Files ──► Document Loader ──► Text Splitter (Chunks + Overlap) ──► Embedding Model ──► Vector DB (Vectors + Text + Metadata)

[QUERY PIPELINE — ONLINE]
User Question ──► Same Embedding Model ──► Query Vector ──► Vector DB (Top-K Similarity Search)
                                                                      │
                                                              Retrieved Chunks
                                                                      ▼
Final Grounded Answer ◄── Generation LLM ◄── Augmented Prompt (System Rules + Chunks + User Question)
```