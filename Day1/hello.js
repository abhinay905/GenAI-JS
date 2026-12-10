import OpenAI from "openai";
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",   //reroutes the request to groq's server
});

// send a HTTP POST request to /chat/completions endpoint 
const response = await client.chat.completions.create({
  model: "openai/gpt-oss-120b",
  messages: [{ role: "user", content: "Hello!, how are you?" }],
});

console.log(response.choices[0].message.content); // pulls out the content of message from first index of "choices" array
