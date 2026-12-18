import OpenAI from 'openai';
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1" ,
});

async function init(){
        const stream = await client.responses.create({
            model: 'openai/gpt-oss-120b',
            stream: true,
            input:[
                {
                    role:'user',
                    content: 'Tell me story and summary of little red riding hood',
                }
            ], 
        });

        for await(const event of stream) {
         if (event && event.delta) process.stdout.write(event.delta);
        }
}

init();