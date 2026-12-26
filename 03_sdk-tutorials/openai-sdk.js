import OpenAI from 'openai';
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

// this can be used when you have OpenAI api key
// const client = new OpenAI();

async function init(){
        const result = await client.responses.create({
            model: 'qwen/qwen3.8-27b',
            input: 'Hey',
        });
        console.log(result.output_text);
}

init();