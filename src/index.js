// Express server for the AI Persona demo.
//
// This file connects the browser interface to the Persona Agent.
// It has three main responsibilities:
// 1. serve the files in /public,
// 2. provide Persona data through /api/persona,
// 3. receive interview questions through /api/chat and run the Agent,
// 4. keep a short-term memory (session memory) for each conversation,
// 5. ELLA LAB: several lab members, each with their own memory.

// Load environment variables such as OPENAI_API_KEY and OPENAI_MODEL.
import "dotenv/config";

// path and fileURLToPath help us build reliable file-system paths in ES modules.
import path from "node:path";
import { fileURLToPath } from "node:url";

// Express is the web-server framework used in this demo.
import express from "express";

// run() executes an Agent from the OpenAI Agents SDK.
import { run, user, assistant } from "@openai/agents";

// Import the lab members (id -> { persona, agent }) and Ella's Persona data.
import { members, persona, meetingAgents, meetingSummaryAgent } from "./agent.js";

// Presence logic and the quest store.
import { getPresence, labStore, QUEST_TYPES, SKILLS } from "./lab.js";

// The backend must have access to the API key before it can call OpenAI.
// Notice that the key stays on the server and is never sent to the browser.
if (!process.env.OPENAI_API_KEY) {
  console.error("Missing OPENAI_API_KEY.");
  console.error("Create a local .env file and add your OpenAI API key.");
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Session memory
// ---------------------------------------------------------------------------
// The language model does not remember anything between two requests.
// To give Ella a memory, the server stores the conversation history of each
// session and sends it to the Agent together with the newest question.
//
// sessions is a Map: memoryKey -> array of plain chat messages
// (user questions and the member's answers, nothing else).
// ELLA LAB: memoryKey = "sessionId:memberId", so every lab member has their
// own memory. What you tell the senior is not known by the professor.
// The data lives in server memory (RAM). Restarting the server clears it.
const sessions = new Map();

// Keep only the most recent turns so the prompt does not grow forever.
// One turn = one user question + Ella's answer.
const MAX_TURNS = Number(process.env.MEMORY_MAX_TURNS) || 10;

// Limit how many different sessions are kept at the same time.
const MAX_SESSIONS = 200;

// A valid sessionId is a short string created by the browser (a UUID).
function isValidSessionId(value) {
  return typeof value === "string" && /^[A-Za-z0-9-]{8,64}$/.test(value);
}

// Remove the oldest turns so that at most MAX_TURNS turns remain.
// Every turn is exactly two messages: [user, assistant].
function trimHistory(history) {
  return history.slice(-MAX_TURNS * 2);
}

// Every member of every session gets its own memory entry.
function memoryKey(sessionId, memberId) {
  return `${sessionId}:${memberId}`;
}

// Save a session. A Map keeps insertion order, so deleting and setting again
// moves this session to the end; the first key is the least recently used.
function saveSession(sessionId, history) {
  sessions.delete(sessionId);
  sessions.set(sessionId, trimHistory(history));

  if (sessions.size > MAX_SESSIONS) {
    const oldestId = sessions.keys().next().value;
    sessions.delete(oldestId);
  }
}

// Create the Express application.
const app = express();

// Hosting platforms often provide their own PORT environment variable.
// When running locally, this demo falls back to port 3000.
const port = process.env.PORT || 3000;

// ES modules do not provide __dirname automatically, so we derive it here.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// publicDir points to the project's /public folder.
const publicDir = path.join(__dirname, "..", "public");

// express.json() allows Express to read JSON request bodies such as
// { "prompt": "What do you think about this product?" }.
app.use(express.json());

// express.static() makes index.html, app.js, style.css, and images available
// to the browser. Visiting http://localhost:3000 therefore opens the UI.
// "no-cache" makes the browser check for the newest app.js / index.html on
// every load, so code changes are not hidden by an old cached copy.
app.use(express.static(publicDir, { etag: true, lastModified: true, setHeaders: (res) => res.setHeader("Cache-Control", "no-cache") }));

// GET /api/persona returns information that the browser is allowed to display.
app.get("/api/persona", (_req, res) => {
  // Object destructuring removes behavior_guidance before sending the profile.
  // This demonstrates that server-side data does not have to be fully exposed
  // to the front end.
  const { behavior_guidance, ...publicPersona } = persona;
  res.json(publicPersona);
});

// GET /api/members returns the public profile of every lab member together
// with their presence: are they in the lab now, and what are they doing?
app.get("/api/members", (_req, res) => {
  const personas = [...members.values()].map((m) => m.persona);
  const presence = getPresence(personas);

  res.json(
    personas.map((p, index) => {
      const { behavior_guidance, presence: _hours, activities, meeting_focus, ...publicPersona } = p;
      return { ...publicPersona, inLab: presence[index].inLab, activity: presence[index].activity };
    })
  );
});

// ---------------------------------------------------------------------------
// Quests (phase 2)
// ---------------------------------------------------------------------------

// GET /api/quests returns all quests plus the labels for types and skills.
app.get("/api/quests", (_req, res) => {
  res.json({ quests: labStore.listQuests(), types: QUEST_TYPES, skills: SKILLS });
});

// POST /api/quests creates a quest by hand. Body: { title, type, skill }
app.post("/api/quests", (req, res) => {
  try {
    const quest = labStore.addQuest(req.body ?? {}, "you");
    return res.status(201).json(quest);
  } catch {
    return res.status(400).json({ error: "Invalid quest: title, type and skill are required." });
  }
});

// POST /api/quests/:id/complete marks a quest as done and gives the reward.
// Answer: { quest, player, leveledUp }
app.post("/api/quests/:id/complete", (req, res) => {
  const result = labStore.completeQuest(req.params.id);
  if (!result) return res.status(404).json({ error: "Quest not found or already completed." });
  console.log(`[quest] completed "${result.quest.title}" +${result.quest.exp} EXP → Lv.${result.player.level}`);
  return res.json(result);
});

// GET /api/player returns EXP, level, title and the six skills (phase 3).
app.get("/api/player", (_req, res) => {
  res.json({ ...labStore.getPlayer(), skillLabels: SKILLS });
});

// DELETE /api/quests/:id removes a quest.
app.delete("/api/quests/:id", (req, res) => {
  if (!labStore.deleteQuest(req.params.id)) return res.status(404).json({ error: "Quest not found." });
  return res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Lab meeting (phase 4)
// ---------------------------------------------------------------------------

// POST /api/meeting  Body: { "topic": "..." }
// 1. All four members answer at the same time (Promise.all = 4 API calls).
// 2. Ella reads all views and returns a structured action plan (1 API call).
// Answer: { topic, opinions: [{ memberId, name, role, text }], summary }
app.post("/api/meeting", async (req, res) => {
  const topic = typeof req.body?.topic === "string" ? req.body.topic.trim() : "";
  if (!topic) return res.status(400).json({ error: "Meeting topic cannot be empty." });
  if (topic.length > 1000) return res.status(400).json({ error: "Meeting topic is too long." });

  try {
    console.log(`[meeting] topic: ${topic.slice(0, 40)}`);

    const opinions = await Promise.all(
      [...members.values()].map(async ({ persona: p }) => {
        const result = await run(meetingAgents.get(p.id), `Meeting topic from the student:\n${topic}`);
        return { memberId: p.id, name: p.name, role: p.role, text: result.finalOutput };
      })
    );

    const minutes = opinions.map((o) => `${o.role} ${o.name}:\n${o.text}`).join("\n\n");
    const summaryResult = await run(
      meetingSummaryAgent,
      `Topic:\n${topic}\n\nViews of the lab members:\n\n${minutes}`
    );

    return res.json({ topic, opinions, summary: summaryResult.finalOutput });
  } catch (error) {
    console.error("Lab meeting failed:", error);
    return res.status(500).json({ error: "Lab meeting failed." });
  }
});

// POST /api/chat receives one interview question from the browser.
// Body: { "prompt": "...", "sessionId": "...", "memberId": "senior" }
// memberId is optional and defaults to "ella" (compatible with the old app).
app.post("/api/chat", async (req, res) => {
  // Validate that req.body.prompt exists and is a string.
  // Optional chaining (?.) avoids an error if req.body is missing.
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const sessionId = req.body?.sessionId;
  const memberId = req.body?.memberId ?? "ella";
  const member = members.get(memberId);

  if (!prompt) {
    return res.status(400).json({ error: "Prompt cannot be empty." });
  }

  if (!isValidSessionId(sessionId)) {
    console.log("[memory] request without a valid sessionId (is the browser using an old app.js?)");
    return res.status(400).json({ error: "A valid sessionId is required. Reload the page (Ctrl+F5)." });
  }

  if (!member) {
    return res.status(400).json({ error: "Unknown lab member." });
  }

  const key = memoryKey(sessionId, memberId);

  try {
    // 1. Load the earlier turns of THIS session (empty for a new session).
    const history = sessions.get(key) || [];
    const earlierTurns = history.filter((item) => item.role === "user").length;

    // Debug log: shows in the terminal which session is used and how many
    // earlier turns Ella receives. Useful evidence when memory seems broken.
    console.log(`[memory] session ${sessionId.slice(0, 8)} / ${memberId}: ${earlierTurns} earlier turn(s) sent to ${member.persona.name}`);

    // 2. Add the new question to the end of the history.
    //    user() builds a message in the format the Agents SDK expects.
    const input = [...history, user(prompt)];

    // 3. Run THIS member's Agent with the whole conversation as input,
    //    so the member can see what was said before.
    const result = await run(member.agent, input);

    // 4. Store only the plain question and Ella's final answer for next time.
    //    (We do not store result.history, because it can also contain
    //    internal model items such as reasoning that should not be re-sent.)
    //    If the request fails, nothing is saved.
    saveSession(key, [...history, user(prompt), assistant(result.finalOutput)]);

    // Send only the final text response back to the browser as JSON.
    return res.json({ response: result.finalOutput });
  } catch (error) {
    // Log the detailed error on the server, but return a simple message to the UI.
    console.error("Agent run failed:", error);
    return res.status(500).json({ error: "Agent request failed." });
  }
});

// POST /api/reset forgets memory ("New conversation").
// Body: { sessionId, memberId? } — with memberId only that member forgets,
// without memberId every member of this session forgets.
app.post("/api/reset", (req, res) => {
  const sessionId = req.body?.sessionId;
  const memberId = req.body?.memberId;
  if (isValidSessionId(sessionId)) {
    if (memberId) {
      sessions.delete(memoryKey(sessionId, memberId));
    } else {
      for (const key of [...sessions.keys()]) {
        if (key.startsWith(`${sessionId}:`)) sessions.delete(key);
      }
    }
  }
  return res.json({ ok: true });
});

// Start listening for browser requests.
app.listen(port, () => {
  console.log(`AI Persona web service running at http://localhost:${port}`);
});
