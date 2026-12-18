// import OpenAI from 'openai';
// process.loadEnvFile();

// const client = new OpenAI({
//   apiKey: process.env.GROQ_API_KEY,
//   baseURL: "https://api.groq.com/openai/v1",
// });

// async function init(){
//         const result = await client.responses.create({
//             model: 'openai/gpt-oss-120b',
//             input: `
//             Extract the risks from the following document

//             Document:
//             Our company recently launched a new software platform.
//             The platform relies on several third-party APIs that may experience downtime.
//             In addition, we are storing customer data in the cloud, and there are strict
//             regulatory requirements regarding data privacy and protection.
//             Some features are still in beta and could potentially introduce bugs 
//             that affect user experience.
            
//             Please list any risks you find in the document above.
//             `,
//         });
//         console.log(result.output_text);
// }

// init();



/* ------------------------------------------------------------------------------------------------------------------------------------------

    OUTPUT:

 **Identified Risks**

 1. **Third‑party API downtime** – Reliance on external APIs that may become unavailable, potentially disrupting platform functionality.  
 2. **Cloud‑based customer data storage** – Storing sensitive data in the cloud introduces risks related to data breaches, unauthorized access, and compliance with privacy regulations.  
 3. **Regulatory compliance** – Strict data‑privacy and protection requirements increase the risk of non‑compliance, which could lead to fines, legal action, or reputational damage.  
 4. **Beta‑stage features** – Features still in beta may contain bugs or instability that could degrade user experience, cause errors, or expose security vulnerabilities.

*/


// USING ZOD FOR STRUCTURED OUTPUTS


import OpenAI from 'openai';
process.loadEnvFile();

import {z} from "zod";
import { zodTextFormat } from 'openai/helpers/zod';

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});

const RiskSchema = z.object({
    title: z.string().describe('the actual title for risk'),
    tags: z.array(z.string()).describe('3-4 tags for this risk'),
    score: z.number().min(1).max(5).describe('risk level out of 5'),
});

const outputSchema = z.object({
    risks: z.array(RiskSchema).describe('array of risks'),
})

async function init(){
        const result = await client.responses.parse({
            model: 'openai/gpt-oss-120b',
            text: {
               format : zodTextFormat(outputSchema, 'risks'),
            },
            input: `
            Extract the risks from the following document

            Document:
            Our company recently launched a new software platform.
            The platform relies on several third-party APIs that may experience downtime.
            In addition, we are storing customer data in the cloud, and there are strict
            regulatory requirements regarding data privacy and protection.
            Some features are still in beta and could potentially introduce bugs 
            that affect user experience.
            
            Please list any risks you find in the document above.
            `,
        });
        console.log(result.output_parsed);
}

init();

/*
  OUTPUT:

  {
  risks: [
    { 
      title: 'Third-party API downtime',
      tags: [Array],
      score: 4 },
    {
      title: 'Cloud data privacy and compliance',
      tags: [Array],
      score: 5
    },
    {
      title: 'Beta feature instability',
      tags: [Array],
      score: 3 }
  ]
}
*/