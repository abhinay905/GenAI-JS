# RAG Implementation Breakdown (`01_indexing.js` & `02_query.js`)

This document explains how the two scripts in `04_RAG` implement an end-to-end **Retrieval-Augmented Generation (RAG)** pipeline in Node.js using **LangChain.js**, **Qdrant (Docker)**, and **Gemini** via the OpenAI-compatible API.

---

## Architecture Overview

| File | Pipeline Phase | What It Does |
| :--- | :--- | :--- |
| **`01_indexing.js`** | Offline (Indexing) | Reads `PestCast.pdf`, generates 3072-dim embeddings with `gemini-embedding-001`, and stores vectors + text + metadata in Qdrant (`chaicode-docs`). |
| **`02_query.js`** | Online (Query) | Embeds the user's question, retrieves the Top-5 matching pages from Qdrant, injects them into a system prompt, and asks `gemini-4-hydrogen` to answer with page citations. |

---

## Part 1: Indexing Pipeline (`01_indexing.js`)

### 1. Environment Loading
```javascript
process.loadEnvFile();
```
* Built-in Node.js (v22+) method that reads your `.env` file and populates `process.env` (such as `GEMINI_API_KEY`) without needing the external `dotenv` package.
* **Path note:** It looks for `.env` in whichever directory you run the `node` command from (here, the project root).

### 2. Loading the PDF
```javascript
const loader = new PDFLoader(filePath);
const document = await loader.load();
```
* `PDFLoader` extracts the plain text layer from `./04_RAG/PestCast.pdf`.
* By default, it splits the PDF **page by page**, returning an array of LangChain `Document` objects. Each object looks roughly like:
  ```javascript
  {
    pageContent: "Extracted text from page 1...",
    metadata: {
      source: "./04_RAG/PestCast.pdf",
      loc: { pageNumber: 1 }
    }
  }
  ```
* `metadata.loc.pageNumber` is what allows `02_query.js` to cite exact page numbers later.

### 3. Configuring Embeddings (Gemini via OpenAI Compatibility)
```javascript
const embeddings = new OpenAIEmbeddings({
  model: "gemini-embedding-001",
  apiKey: process.env.GEMINI_API_KEY,
  batchSize: 100,
  configuration: {
    baseURL: "[https://generativelanguage.googleapis.com/v1beta/openai/](https://generativelanguage.googleapis.com/v1beta/openai/)",
  },
});
```
* **`OpenAIEmbeddings`:** Normally calls OpenAI's `/v1/embeddings` endpoint.
* **`configuration.baseURL`:** Redirects those requests to Google's OpenAI-compatible endpoint so you can use your free `GEMINI_API_KEY` without installing an extra LangChain package.
* **`model: "gemini-embedding-001"`:** Converts text into **3072-dimensional** vectors by default.
* **`batchSize: 100`:** Overrides LangChain's default batch size (`512`) so requests stay within Gemini's per-batch limit on larger PDFs.

### 4. Connecting to Qdrant & Storing Vectors
```javascript
const vectorStore = await QdrantVectorStore.fromExistingCollection(
  embeddings,
  {
    url: "http://localhost:6333",
    collectionName: "chaicode-docs",
  }
);

await vectorStore.addDocuments(document);
```
* **`url: "http://localhost:6333"`:** Connects to your local Qdrant Docker container over plain HTTP (not HTTPS).
* **`fromExistingCollection(...)`:** Attaches to a collection named `chaicode-docs` that **already exists** in Qdrant (configured with **3072 dimensions** and **Cosine** distance).
  * *Alternative:* `QdrantVectorStore.fromDocuments(document, embeddings, { ... })` creates the collection automatically if it doesn't exist yet.
* **`vectorStore.addDocuments(document)`:** Runs every `Document` through `gemini-embedding-001` in batches and saves three things per page into Qdrant:
  1. **Vector:** The 3072-number embedding array.
  2. **Payload (`pageContent`):** The raw text of the page.
  3. **Metadata:** Page number and file source.

---

## Part 2: Query Pipeline (`02_query.js`)

### 1. Initializing the Generation LLM Client
```javascript
const client = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "[https://generativelanguage.googleapis.com/v1beta/openai/](https://generativelanguage.googleapis.com/v1beta/openai/)",
});
```
* Uses the standard `openai` Node.js SDK, pointed at Gemini's OpenAI-compatible endpoint via `baseURL`.
* This client is used at the end of the pipeline for **text generation**, while `OpenAIEmbeddings` handles **vectorizing the user's question**.

### 2. Reconnecting to the Same Vector Space
```javascript
const embeddings = new OpenAIEmbeddings({
  model: "gemini-embedding-001",
  apiKey: process.env.GEMINI_API_KEY,
  batchSize: 100,
  configuration: {
    baseURL: "[https://generativelanguage.googleapis.com/v1beta/openai/](https://generativelanguage.googleapis.com/v1beta/openai/)",
  },
});

const vectorStore = await QdrantVectorStore.fromExistingCollection(
  embeddings,
  {
    url: "http://localhost:6333",
    collectionName: "chaicode-docs",
  }
);
```
* **Critical rule:** The embedding model (`gemini-embedding-001`) must be **identical** to the one used in `01_indexing.js`. If the query vector and stored document vectors come from different models, similarity search will fail or return nonsense.

### 3. Similarity Search (Retrieval)
```javascript
const vectorRetriever = vectorStore.asRetriever({ k: 5 });
const results = await vectorRetriever.invoke(userQuery);
```
* **`asRetriever({ k: 5 })`:** Wraps the Qdrant vector store into a retriever that fetches the **Top 5** closest matches (`k: 5`).
* **`.invoke(userQuery)`:** Automatically does two things under the hood:
  1. Sends `userQuery` (`"what is future scope and roadmap"`) to `gemini-embedding-001` to turn it into a 3072-dim query vector.
  2. Runs a Cosine similarity search in Qdrant's `chaicode-docs` collection and returns the 5 most semantically similar `Document` objects.

### 4. Prompt Augmentation (Grounding & Citations)
```javascript
const SYSTEM_PROMPT = `
  You are an expert in answering user query based on the provided context about document.
  Do not answer anything beyond what is not provided.

  Always also answer the user in short and tell on which page number that content is available.

  User Documents:
  ${results.map((e) => JSON.stringify({
    pageContent: e.pageContent,
    pageNumber: e.metadata.loc.pageNumber,
  })).join('\n\n')}
`;
```
* **Context Serialization:** `.map(...)` loops through the 5 retrieved pages, pulls out only `pageContent` and `pageNumber`, converts each to a JSON string, and separates them with blank lines (`\n\n`).
* **Grounding Instructions:** Restricts the LLM to answer *only* from the injected chunks and forces it to include the page number so answers are verifiable.
  * *Small prompt tip:* `"beyond what is not provided"` is a slight double negative—changing it to `"Do not answer anything beyond what is provided"` makes the instruction clearer for the model.

### 5. Generating the Final Answer
```javascript
const response = await client.chat.completions.create({
  model: "gemini-4-hydrogen",
  messages: [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userQuery },
  ],
});

console.log(`LLM Response :`, response.choices[0].message.content);
```
* Sends two roles to `gemini-4-hydrogen`:
  * **`system`:** The rules + the 5 retrieved pages from `PestCast.pdf`.
  * **`user`:** The raw question (`"what is future scope and roadmap"`).
* `await` pauses until the API returns the full response object, and `response.choices[0].message.content` extracts the generated text.

---

## Important Gotchas & Next Improvements

* **Run from the project root:** Because `01_indexing.js` uses `'./04_RAG/PestCast.pdf'` and `process.loadEnvFile()`, running `node 04_RAG/01_indexing.js` from `C:\Projects\GenAI JS` resolves both `.env` and the PDF path correctly.
* **Avoid duplicate indexing:** Running `01_indexing.js` multiple times calls `addDocuments()` again and inserts duplicate copies of `PestCast.pdf` into `chaicode-docs`. Delete/recreate the collection (or use deterministic document IDs) before re-indexing the same file.
* **Page-level vs. Chunk-level splitting:** Right now, 1 PDF page = 1 vector. This works fine for slide decks or short pages, but for dense multi-paragraph pages, adding `RecursiveCharacterTextSplitter` between `loader.load()` and `addDocuments()` improves retrieval precision.
* **Optional chaining on metadata:** Using `e.metadata?.loc?.pageNumber` instead of `e.metadata.loc.pageNumber` prevents a crash if a non-PDF document without `loc` is ever added to the collection.