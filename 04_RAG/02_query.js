import { OpenAIEmbeddings } from '@langchain/openai';
import { QdrantVectorStore } from '@langchain/qdrant';
import OpenAI from 'openai';
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
});


async function query(userQuery){

    const embeddings = new OpenAIEmbeddings({
        model: "gemini-embedding-001",
        apiKey: process.env.GEMINI_API_KEY,
        batchSize: 100,
        configuration: {
          baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
        },
      });

      const vectorStore = await QdrantVectorStore.fromExistingCollection(
        embeddings,
        {
            url: 'http://localhost:6333',
            collectionName: 'chaicode-docs',
        },
    );

    const vectorRetriever = vectorStore.asRetriever({ k:5 });
    const results = await vectorRetriever.invoke(userQuery);

    const SYSTEM_PROMPT = `
      You are an expert in answering user query based on the provided context about document.
      Do not answer anything beyond what is not provided.

      Always also answer the user in short and tell on which page number that content is available.

      User Documents:
      ${results.map((e)=>JSON.stringify({ pageContent : e.pageContent, pageNumber: e.metadata.loc.pageNumber})).join('\n\n')}
      `;

      const response = await client.chat.completions.create({
        model:'gemini-4-hydrogen',
        messages: [
          {role:'system', content: SYSTEM_PROMPT},
          {role:'user', content: userQuery}
        ]
      })

      console.log(`LLM Response :` , response.choices[0].message.content);

}

query('what is future scope and roadmap')