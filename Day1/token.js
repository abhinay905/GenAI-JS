import {get_encoding} from 'tiktoken';

// Loads the GPT-2 tokenizer
const encoderForGpt2 = get_encoding('gpt2');

//Breaks the string into subword chunks and maps each chunk to its integer ID from GPT-2's vocabulary
const encoded = encoderForGpt2.encode("Hey Abhinay");
console.log(encoded);

const decoded = encoderForGpt2.decode(encoded);

console.log(new TextDecoder().decode(decoded));

encoderForGpt2.free();