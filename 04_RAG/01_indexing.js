import { PDFLoader } from '@langchain/community/document_loaders/fs/pdf';
import {OpenAIEmbeddings} from '@langchain/openai';
import { QdrantVectorStore} from '@langchain/qdrant';
process.loadEnvFile();

async function generateVectorEmbeddingsForFile(filePath){
    const loader = new PDFLoader(filePath);
    const document = await loader.load();

    // cannot use this as I don't have openAI API credits

    // const embeddings = new OpenAIEmbeddings({
    //     model: 'text-embedding-3-small',
    //     apiKey: process.env.OPENAI_API_KEY,
    // });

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

   await vectorStore.addDocuments(document); 
   console.log("All documents are indexed")

}

generateVectorEmbeddingsForFile('./04_RAG/PestCast.pdf')