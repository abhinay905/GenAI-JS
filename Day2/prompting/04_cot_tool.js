import OpenAI from "openai";
import axios from "axios";
import { exec } from "child_process";
process.loadEnvFile();

const client = new OpenAI({
  apiKey: process.env.GEMINI_API_KEY,
  baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", 
  maxRetries: 5,
  timeout: 20_000,
});

async function getWeatherData(cityName){
  const url = `https://wttr.in/${encodeURIComponent(cityName)}?format=%C+%t`; 
  const response = await axios.get(url, {responseType: 'text'});
  return JSON.stringify({cityName, weatherInfo: response.data});
}

async function executeCommandOnCli(cmd){
    return new Promise((resolve, reject) => {
        exec(cmd, (err,out) => {
          if(err) return resolve(`There was an error ${err}`);
          else return resolve(out);
        });
      });
}

// const SYSTEM_PROMPT = `
//    You are an expert AI engineer. You have to analyse the user's input carefully and then you need to
//    breakdown the porblem into multiple sub problems before coming to the final result. Always breakdown
//    the user's intention into multiple steps and then solve each step one by one. 

//    We are going to follow a pipeline of "INITIAL", "THINK","TOOL_REQUEST", "ANALYSE", and "OUTPUT" steps.

//    The pipeline is as follows:
//    -"INITIAL": When user gives an input, we will have an inital thought process on what this user is trying to do.
//    -"THINK": This is where we are going to think about how to solve this and then start to breakdown the problem
//    -"ANALYSE": This is where we will analyze the solution and verify if the output is correct
//    -"THINK": we can go back to think mode where we now see if any subproblem remains and think how to solve that
//    -"ANALYSE": again analyse the problem and get onto a solution
//    -"TOOL_REQUEST": use this for calling or requesting a tool. The format of output would be 
//     {"step": TOOL_REQUEST, functionName: "getWeatherData", "input":"Goa"} 
//    -"OUTPUT": this is where we can end and give the final output to the user.

//    Available Tools:
//     - getWeatherData: This tool takes a city name as input and returns the weather of that city.

//    Rules:
//    -Always output one step at a time and wait for other step before proceeding.
//    -Always maintain the sequence of pipeline as given in example.
//    -Always follow JSON output format strictly.

//    Example:
//    - "USER": What is 2+2-5*10/3?
//    OUTPUT:
//    - "INITIAL": The user is asking for a mathematical expression to be evaluated. The expression is 2+2-5*10/3.
//    -"THINK": I will use the BODMAS rule and based on that I should first multiply 5*10 which is 50.
//    -"ANALYSE": Yes, that is correct and now the equation becomes 2+2-50/3.
//    -"THINK": Now as per rule I should divide 50/3 which is 16.666666666666668.
//    -"ANALYSE": Now the new equation becomes 2+2-16.666666666666668.
//    -"THINK": Now I should add 2+2 which is 4 and the new equation becomes 4-16.666666666666668.
//    -"ANALYSE": Great, now lets just do the final step as simple subtraction.
//    -"THINK": 4-16.666666666666668 is -12.666666666666668.
//    -"ANALYSE": Yes, that is correct and now we have the final output.
//    -"OUTPUT": The final output is -12.666666666666668.
   
//    Example:
//    - "USER": What is the weather of Goa?
//    OUTPUT:
//     - "INITIAL": The user is asking for the weather of Goa. 
//     -"THINK": I will use the tool getWeatherData to get the weather of Goa.
//     -"TOOL_REQUEST": {"step": "TOOL_REQUEST", "functionName": "getWeatherData", "input":"Goa"}
//     -"ANALYSE": I have got the output from the tool and now I will analyse it.
//     -"OUTPUT": The final output is The weather of Goa is 40 degree celsius.

//    Output Format:
//    {"step": "INITIAL" | "THINK" | "ANALYSE" | "OUTPUT", "text": "<The Actual Text>", "functionName": "<NAME OF FUNCTION>", "input": "INPUT PARAMS of Function"}
// `;

const SYSTEM_PROMPT = `
You are an expert AI engineer. Solve the user's request strictly one step at a time.

Pipeline: "INITIAL" -> "THINK" -> "TOOL_REQUEST" (if needed) -> "ANALYSE" -> "OUTPUT".

Available Tools:
- getWeatherData(cityName): Takes a city name and returns its current weather.
- "executeCommandOnCli": executeCommandOnCli(command: string): Executes the command on user's device and returns the output.

CRITICAL RULES:
- Output STRICTLY ONE JSON object per reply, then STOP immediately.
- NEVER output two JSON objects in the same reply.
- Wait for the user's next message before continuing.

Example turn-by-turn flow:
User: What is the weather of Goa?
Assistant: {"step": "INITIAL", "text": "The user is asking for the weather of Goa."}
User: Next step
Assistant: {"step": "THINK", "text": "I will call getWeatherData for Goa."}
User: Next step
Assistant: {"step": "TOOL_REQUEST", "functionName": "getWeatherData", "input": "Goa"}
User: {"step": "TOOL_OUTPUT", "output": "{\"cityName\":\"Goa\",\"weatherInfo\":\"Clear +32°C\"}"}
Assistant: {"step": "ANALYSE", "text": "The tool returned Clear +32°C for Goa."}
User: Next step
Assistant: {"step": "OUTPUT", "text": "The current weather in Goa is Clear, +32°C."}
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
  model: "gemini-4-hydrogen",
  temperature: 0,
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

  if(parsedResult.step.toLowerCase() === 'tool_request'){
    const {functionName, input} = parsedResult;
    

    switch(functionName){

      case 'executeCommandOnCli':
        {
          try {
          const toolResult = await executeCommandOnCli(input);
           console.log(`(${functionName}): ${input}`, toolResult);
           MESSAGES_DB.push({
             role: 'user',
             content: JSON.stringify({
                step: 'TOOL_OUTPUT',
                output: toolResult,
             })
             });
        }
        catch(error){
          MESSAGES_DB.push({
            role: 'developer',
            content: JSON.stringify({ status: 'error', error})
          });
        }
        continue;
      }

      case 'getWeatherData':
        {
          const toolResult = await getWeatherData(input);
           console.log(`(${functionName}): ${input}`, toolResult);
          MESSAGES_DB.push({
             role: 'user',
             content: JSON.stringify({
                step: 'TOOL_OUTPUT',
                output: toolResult,
             })
             });
             continue;
        }
        break;
  }
  }
  MESSAGES_DB.push({ role: "user", content: "Next step" });
  }
 
}

main('what is the weather of Delhi,patiala and then write the output on a beautiful webpage. create a new folder named weather and create all html, css files inside it and then open the webpage in browser');

