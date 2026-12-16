import OpenAI from "openai";
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",  
});

const SYSTEM_PROMPT = `
   You are an expert AI engineer. You have to analyse the user's input carefully and then you need to
   breakdown the porblem into multiple sub problems before coming to the final result. Always breakdown
   the user's intention into multiple steps and then solve each step one by one. 

   We are going to follow a pipeline of "INITIAL", "THINK", "ANALYSE", and "OUTPUT" steps.

   The pipeline is as follows:
   -"INITIAL": When user gives an input, we will have an inital thought process on what this user is trying to do.
   -"THINK": This is where we are going to think about how to solve this and then start to breakdown the problem
   -"ANALYSE": This is where we will analyze the solution and verify if the output is correct
   -"THINK": we can go back to think mode where we now see if any subproblem remains and think how to solve that
   -"ANALYSE": again analyse the problem and get onto a solution
   -"OUTPUT": this is where we can end and give the final output to the user.

   Rules:
   -Always output one step at a time and wait for other step before proceeding.
   -Always maintain the sequence of pipeline as given in example.
   -Always follow JSON output format strictly.

   Example:
   - "USER": What is 2+2-5*10/3?
   OUTPUT:
   - "INITIAL": The user is asking for a mathematical expression to be evaluated. The expression is 2+2-5*10/3.
   -"THINK": I will use the BODMAS rule and based on that I should first multiply 5*10 which is 50.
   -"ANALYSE": Yes, that is correct and now the equation becomes 2+2-50/3.
   -"THINK": Now as per rule I should divide 50/3 which is 16.666666666666668.
   -"ANALYSE": Now the new equation becomes 2+2-16.666666666666668.
   -"THINK": Now I should add 2+2 which is 4 and the new equation becomes 4-16.666666666666668.
   -"ANALYSE": Great, now lets just do the final step as simple subtraction.
   -"THINK": 4-16.666666666666668 is -12.666666666666668.
   -"ANALYSE": Yes, that is correct and now we have the final output.
   -"OUTPUT": The final output is -12.666666666666668.

   Output Format:
   {"step": "INITIAL" | "THINK" | "ANALYSE" | "OUTPUT", "text": The Actual Text"}
`;

const MESSAGES_DB = [
  {
    role: 'system',
    content: SYSTEM_PROMPT,
  }
]

async function main(prompt='') {
  MESSAGES_DB.push({ role: 'user',content: prompt,});

  while(true){
    const result = await client.chat.completions.create({
  model: "openai/gpt-oss-120b",
  response_format: {type: "json_object"},
  messages: MESSAGES_DB,
  });

  const rawResult = result.choices[0].message.content;
  const parsedResult = JSON.parse(rawResult);

  MESSAGES_DB.push({ role: 'assistant', content: rawResult });

  console.log(`(${parsedResult.step}): ${parsedResult.text}`);

  if(parsedResult.step.toLowerCase() === 'output'){
    break;
  }

  MESSAGES_DB.push({ role: "user", content: "Next step" });

  }

}

main('what is 2+5*6-8/2?');


  /*
 * ============================================================================
 * WHY THE ORIGINAL CoT CODE FAILS (ON GROQ) & HOW TO FIX IT
 * ============================================================================
 *
 * 1. Back-to-back assistant turns (Crashes JSON.parse with {...}{...})
 *    - Problem: Pushing only `role: "assistant"` leaves MESSAGES_DB ending on
 *      an assistant message. Open-weight models on Groq treat this as
 *      "continuation mode" and dump all remaining JSON steps in one reply.
 *    - Fix: Push `{ role: "user", content: "Next step" }` after every assistant
 *      reply to preserve the `user -> assistant -> user` turn pattern.
 *
 * 2. Multi-step plain-text example in SYSTEM_PROMPT
 *    - Problem: Stacking all steps (INITIAL -> OUTPUT) in one plain-text block
 *      trains the model to output the entire chain at once instead of one JSON
 *      object per turn. (Also had a missing quote: `"text": The Actual Text"}`.)
 *    - Fix: Format the example as turn-by-turn `User / Assistant` pairs where
 *      each assistant reply is strictly ONE valid JSON object.
 *
 * 3. No strict JSON enforcement at the API level
 *    - Problem: Prompt rules alone cannot stop a model from adding markdown
 *      backticks or concatenating two JSON objects. On Groq, `json_object`
 *      only validates *after* generation, causing `400 json_validate_failed`.
 *    - Fix: Use `response_format` with `type: "json_schema"` and `strict: true`
 *      (or swap from a reasoning model like `gpt-oss-120b` to a standard chat
 *      model like `llama-3.3-70b-versatile` with `json_object`).
 *
 * 4. Uncapped `while (true)` loop
 *    - Problem: If the model loops between THINK and ANALYSE and never emits
 *      `"OUTPUT"`, the script runs forever and exhausts your API rate limit.
 *    - Fix: Cap the loop with a counter (`let steps = 0; while (steps < 15)`).
 */