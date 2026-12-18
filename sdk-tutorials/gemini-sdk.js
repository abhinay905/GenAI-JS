import { GoogleGenAI } from "@google/genai";
process.loadEnvFile();

const API_Key=process.env.GEMINI_API_KEY;

const ai=new GoogleGenAI({apiKey:API_Key});

async function main() {
    const response = await ai.models.generateContent({
        model:'gemini-3.5-flash-lite',
        contents: 'Why is the sky blue?',
    });
    console.log(response.text);
}

main();