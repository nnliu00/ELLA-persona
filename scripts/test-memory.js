// Automated test for Ella's session memory.
//
// Start the server first (npm start), then run in a second terminal:
//   npm run test:memory
//
// The script sends real requests to /api/chat and checks four things:
// 1. Two-turn recall, 2. Multi-turn context, 3. Session isolation,
// 4. Regression (input validation of the original API still works).

import { randomUUID } from "node:crypto";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

async function chat(sessionId, prompt) {
  const response = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, sessionId }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error}`);
  console.log(`  You:  ${prompt}`);
  console.log(`  Ella: ${data.response}\n`);
  return data.response;
}

const results = [];
function check(name, passed, detail = "") {
  results.push({ name, passed });
  console.log(`${passed ? "PASS" : "FAIL"} - ${name}${detail ? ` (${detail})` : ""}\n`);
}

// 1. Two-turn recall
console.log("Test 1: Two-turn recall");
const sessionA = randomUUID();
await chat(sessionA, "I have a dog named Cookie.");
const answer1 = await chat(sessionA, "What is my dog's name?");
check("Two-turn recall", /cookie/i.test(answer1));

// 2. Multi-turn context: refer to a detail from several turns earlier
console.log("Test 2: Multi-turn context");
await chat(sessionA, "By the way, I live in Tainan and I study industrial design.");
await chat(sessionA, "What kind of movies do you like?");
const answer2 = await chat(sessionA, "Which city did I say I live in, and what is my dog called?");
check("Multi-turn context", /tainan/i.test(answer2) && /cookie/i.test(answer2));

// 3. Session isolation: a new session must not know about Cookie
console.log("Test 3: Session isolation");
const sessionB = randomUUID();
const answer3 = await chat(sessionB, "What is my dog's name? If you don't know, say you don't know.");
check("Session isolation", !/cookie/i.test(answer3));

// 3b. Reset: after /api/reset, session A starts fresh
await fetch(`${BASE_URL}/api/reset`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ sessionId: sessionA }),
});
const answer3b = await chat(sessionA, "What is my dog's name? If you don't know, say you don't know.");
check("Reset clears memory", !/cookie/i.test(answer3b));

// 4. Regression: persona endpoint and validation still work
console.log("Test 4: Regression");
const personaRes = await fetch(`${BASE_URL}/api/persona`);
const personaData = await personaRes.json();
const emptyRes = await fetch(`${BASE_URL}/api/chat`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ prompt: "  ", sessionId: randomUUID() }),
});
check(
  "Regression",
  personaRes.ok && personaData.name === "Ella" && !("behavior_guidance" in personaData) && emptyRes.status === 400
);

const failed = results.filter((r) => !r.passed);
console.log(`${results.length - failed.length}/${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
