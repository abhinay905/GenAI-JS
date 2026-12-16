import OpenAI from "openai";
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",  
});


async function main() {
const response = await client.chat.completions.create({
  model: "openai/gpt-oss-120b",
  messages: [{ role: "user", content: "what is 2+2?" }],
});
  console.log(`Ans from Groq API: `,response.choices[0].message.content);
}

main();


  