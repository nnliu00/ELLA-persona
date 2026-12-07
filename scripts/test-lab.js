// Automated test for ELLA LAB (phase 1: lab members).
//
// Start the server first (npm start), then run in a second terminal:
//   npm run test:lab
//
// Checks:
// 1. Presence logic (no API call): members appear/disappear by time.
// 2. /api/members returns the four members with presence information.
// 3. Different personalities: the same question to the professor and senior.
// 4. Member memory isolation: what the senior knows, the professor does not.
// 5. Unknown member is rejected (400).

import { randomUUID } from "node:crypto";
import { getPresence } from "../src/lab.js";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

async function chat(sessionId, memberId, prompt) {
  const response = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, sessionId, memberId }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${data.error}`);
  console.log(`  你 → ${memberId}: ${prompt}`);
  console.log(`  ${memberId}: ${data.response}\n`);
  return data.response;
}

const results = [];
function check(name, passed, detail = "") {
  results.push({ name, passed });
  console.log(`${passed ? "PASS" : "FAIL"} - ${name}${detail ? ` (${detail})` : ""}\n`);
}

// 1. Presence logic, tested directly without the server or the API.
console.log("Test 1: Presence logic");
const fake = [
  { id: "professor", presence: { base: 1, hours: [9, 18] }, activities: ["正在閱讀論文"] },
  { id: "ella", presence: { base: 1, hours: [9, 22] }, activities: ["正在整理研究進度"] },
];
const at10 = getPresence(fake, new Date(2026, 11, 7, 10));
const at20 = getPresence(fake, new Date(2026, 11, 7, 20));
const at03 = getPresence(fake, new Date(2026, 11, 7, 3));
check(
  "Presence logic",
  at10.every((m) => m.inLab) &&
    !at20.find((m) => m.id === "professor").inLab &&
    at20.find((m) => m.id === "ella").inLab &&
    at03.filter((m) => m.inLab).map((m) => m.id).join() === "ella",
  "10:00 both in · 20:00 professor gone · 03:00 only Ella stays"
);

// 2. Member list
console.log("Test 2: /api/members");
const membersRes = await fetch(`${BASE_URL}/api/members`);
const members = await membersRes.json();
console.log(members.map((m) => `  ${m.role} ${m.name}: ${m.inLab ? "在" : "不在"} · ${m.activity}`).join("\n") + "\n");
check(
  "Member list",
  membersRes.ok &&
    members.map((m) => m.id).join() === "professor,senior,ella,partner" &&
    members.every((m) => typeof m.inLab === "boolean" && m.activity && !("behavior_guidance" in m)) &&
    members.some((m) => m.inLab)
);

// 3. Different personalities: same question, different members.
console.log("Test 3: Different personalities (also read the answers yourself)");
const question = "我想做一個幫助大學生早起的 app 當期末專題，你覺得怎麼樣？";
const professorAnswer = await chat(randomUUID(), "professor", question);
const seniorAnswer = await chat(randomUUID(), "senior", question);
check(
  "Different personalities",
  professorAnswer !== seniorAnswer && /[?？]/.test(professorAnswer),
  "the professor should answer with at least one question"
);

// 4. Member memory isolation inside ONE session.
console.log("Test 4: Member memory isolation");
const session = randomUUID();
await chat(session, "senior", "學長，我養了一隻狗叫 Cookie。");
const seniorRecall = await chat(session, "senior", "我的狗叫什麼名字？");
const professorRecall = await chat(session, "professor", "我的狗叫什麼名字？如果不知道，就直接說不知道。");
check("Senior remembers", /cookie/i.test(seniorRecall));
check("Professor does not know", !/cookie/i.test(professorRecall));

// 5. Unknown member
console.log("Test 5: Unknown member");
const badRes = await fetch(`${BASE_URL}/api/chat`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ prompt: "hi", sessionId: randomUUID(), memberId: "janitor" }),
});
check("Unknown member rejected", badRes.status === 400);

const failed = results.filter((r) => !r.passed);
console.log(`${results.length - failed.length}/${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
