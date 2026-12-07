// Automated test for ELLA LAB (phases 1–4: members, quests, EXP, lab meeting).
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
// 6. Quest store (no API call): add, complete, delete, reject invalid quests.
// 7. Quest API: create, delete, reject invalid input.
// 8. AI creates a quest: Ella uses the create_quest tool.
// 9. EXP and levels (no API call): rewards, level-up, titles, saved to file.
// 10. /api/player returns level, title and skills.
// 11. Lab meeting: four views + Ella's structured action plan (5 API calls).
// Quests created by this test are deleted again, and the test never completes
// a quest on the real server, so your own EXP in data/lab.json is not changed.

import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { getPresence, createStore, levelFromExp, titleForLevel } from "../src/lab.js";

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

// 6. Quest store, using a temporary file instead of data/lab.json.
console.log("Test 6: Quest store");
const testFile = path.join(tmpdir(), `ella-lab-test-${randomUUID()}.json`);
const store = createStore(testFile);
const q1 = store.addQuest({ title: "讀一篇論文", type: "daily", skill: "knowledge" }, "ella");
let invalidRejected = false;
try {
  store.addQuest({ title: "  ", type: "daily", skill: "knowledge" });
} catch {
  invalidRejected = true;
}
const completed = store.completeQuest(q1.id);
const completedTwice = store.completeQuest(q1.id);
check(
  "Quest store",
  q1.exp === 10 && q1.createdBy === "ella" && completed?.quest.done === true && completedTwice === null &&
    invalidRejected && store.deleteQuest(q1.id) && store.listQuests().length === 0,
  "daily = 10 EXP · cannot complete twice · empty title rejected"
);

// 7. Quest API
console.log("Test 7: Quest API");
async function api(method, url, body) {
  const response = await fetch(`${BASE_URL}${url}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
}
const created = await api("POST", "/api/quests", { title: "測試任務：跑步 20 分鐘", type: "daily", skill: "wellness" });
const listed = await api("GET", "/api/quests");
const missing = await api("POST", `/api/quests/${randomUUID()}/complete`);
const invalid = await api("POST", "/api/quests", { title: "x", type: "boss", skill: "wellness" });
const removed = await api("DELETE", `/api/quests/${created.data.id}`);
check(
  "Quest API",
  created.status === 201 && listed.data.quests.some((q) => q.id === created.data.id) &&
    missing.status === 404 && invalid.status === 400 && removed.status === 200
);

// 8. AI creates a quest with the create_quest tool.
console.log("Test 8: AI creates a quest");
const before = new Set((await api("GET", "/api/quests")).data.quests.map((q) => q.id));
await chat(randomUUID(), "ella", "學姊，幫我建立一個每日任務：明天讀兩小時論文。");
const after = (await api("GET", "/api/quests")).data.quests;
const newQuests = after.filter((q) => !before.has(q.id));
newQuests.forEach((q) => console.log(`  新任務：${q.title}（${q.type}, ${q.skill}, 由 ${q.createdBy} 建立）`));
check(
  "AI creates a quest",
  newQuests.some((q) => q.createdBy === "ella" && /論文/.test(q.title)),
  "a new quest by Ella that mentions 論文"
);
for (const q of newQuests) await api("DELETE", `/api/quests/${q.id}`); // clean up

// 9. EXP and levels, again with a temporary file.
console.log("Test 9: EXP and levels");
const expStore = createStore(path.join(tmpdir(), `ella-lab-test-${randomUUID()}.json`));
const rewards = [];
for (const [title, type, skill] of [
  ["讀論文", "daily", "knowledge"],
  ["整理文獻", "side", "research"],
  ["跑步", "daily", "wellness"],
]) {
  rewards.push(expStore.completeQuest(expStore.addQuest({ title, type, skill }).id));
}
const finalPlayer = rewards.at(-1).player;
console.log(`  ${rewards.map((r) => `Lv.${r.player.level} ${r.player.exp} EXP${r.leveledUp ? " ↑" : ""}`).join(" → ")}\n`);
const titlesOk =
  titleForLevel(1).title === "研究室新生" && titleForLevel(6).title === "研究助理" &&
  titleForLevel(11).title === "初階研究員" && titleForLevel(41).title === "研究室核心成員";
const reloaded = createStore(testFile); // same file as test 6, new store = like a server restart
check(
  "EXP and levels",
  finalPlayer.exp === 40 && finalPlayer.level === 2 && rewards[2].leveledUp && !rewards[1].leveledUp &&
    finalPlayer.skills.knowledge === 10 && finalPlayer.skills.research === 20 && finalPlayer.skills.wellness === 10 &&
    levelFromExp(39).level === 1 && levelFromExp(100).level === 3 && titlesOk,
  "10 + 20 + 10 EXP = 40 → Lv.2 · skills follow the quest type · titles by level"
);
check(
  "Saved after restart",
  reloaded.getPlayer().exp === 10 && reloaded.getPlayer().skills.knowledge === 10,
  "a new store on the same file still knows the EXP from test 6"
);

// 10. Player API (read only).
console.log("Test 10: /api/player");
const playerRes = await api("GET", "/api/player");
console.log(`  你目前是 Lv.${playerRes.data.level} ${playerRes.data.title}（${playerRes.data.exp} EXP）\n`);
check(
  "Player API",
  playerRes.status === 200 && Number.isInteger(playerRes.data.level) && typeof playerRes.data.title === "string" &&
    Object.keys(playerRes.data.skills).length === 6
);

// 11. Lab meeting
console.log("Test 11: Lab meeting (5 API calls, please wait)");
const emptyMeeting = await api("POST", "/api/meeting", { topic: "   " });
const meeting = await api("POST", "/api/meeting", {
  topic: "我想在期末做一個幫助大學生早起的 app，四週內該怎麼規劃？",
});
if (meeting.status === 200) {
  for (const o of meeting.data.opinions) console.log(`  ${o.role} ${o.name}: ${o.text.replace(/\s+/g, " ").slice(0, 70)}…`);
  console.log(`  Ella 結論: ${meeting.data.summary.summary}`);
  meeting.data.summary.actionPlan.forEach((a, i) => console.log(`    ${i + 1}. ${a.step}（${a.owner}）`));
  meeting.data.summary.suggestedQuests.forEach((q) => console.log(`    建議任務: ${q.title}（${q.type}, ${q.skill}）`));
  console.log();
}
const opinionIds = meeting.data.opinions?.map((o) => o.memberId).join();
check(
  "Lab meeting",
  emptyMeeting.status === 400 && meeting.status === 200 &&
    opinionIds === "professor,senior,ella,partner" &&
    meeting.data.opinions.every((o) => o.text.trim().length > 0) &&
    meeting.data.summary.summary.length > 0 &&
    meeting.data.summary.actionPlan.length >= 2 &&
    meeting.data.summary.suggestedQuests.every((q) => ["daily", "side", "main"].includes(q.type)),
  "4 views in order · summary · at least 2 steps · valid suggested quests"
);

const failed = results.filter((r) => !r.passed);
console.log(`${results.length - failed.length}/${results.length} checks passed.`);
process.exit(failed.length ? 1 : 0);
