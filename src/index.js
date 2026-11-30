// Express server for the AI Persona demo.
//
// This file connects the browser interface to the Persona Agent.
// It has three main responsibilities:
// 1. serve the files in /public,
// 2. provide Persona data through /api/persona,
// 3. receive interview questions through /api/chat and run the Agent,
// 4. keep a short-term memory (session memory) for each conversation.

// Load environment variables such as OPENAI_API_KEY and OPENAI_MODEL.
import "dotenv/config";

// path and fileURLToPath help us build reliable file-system paths in ES modules.
import path from "node:path";
import { fileURLToPath } from "node:url";

// Express is the web-server framework used in this demo.
import express from "express";

// run() executes an Agent from the OpenAI Agents SDK.
import { run, user, assistant } from "@openai/agents";

// Import both the Persona data and the Agent built from that data.
import { ellaAgent, persona } from "./agent.js";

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
// sessions is a Map: sessionId -> array of plain chat messages
// (user questions and Ella's answers, nothing else).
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

// POST /api/chat receives one interview question from the browser.
// Body: { "prompt": "...", "sessionId": "..." }
app.post("/api/chat", async (req, res) => {
  // Validate that req.body.prompt exists and is a string.
  // Optional chaining (?.) avoids an error if req.body is missing.
  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const sessionId = req.body?.sessionId;

  if (!prompt) {
    return res.status(400).json({ error: "Prompt cannot be empty." });
  }

  if (!isValidSessionId(sessionId)) {
    console.log("[memory] request without a valid sessionId (is the browser using an old app.js?)");
    return res.status(400).json({ error: "A valid sessionId is required. Reload the page (Ctrl+F5)." });
  }

  try {
    // 1. Load the earlier turns of THIS session (empty for a new session).
    const history = sessions.get(sessionId) || [];
    const earlierTurns = history.filter((item) => item.role === "user").length;

    // Debug log: shows in the terminal which session is used and how many
    // earlier turns Ella receives. Useful evidence when memory seems broken.
    console.log(`[memory] session ${sessionId.slice(0, 8)}: ${earlierTurns} earlier turn(s) sent to Ella`);

    // 2. Add the new question to the end of the history.
    //    user() builds a message in the format the Agents SDK expects.
    const input = [...history, user(prompt)];

    // 3. Run the Persona Agent with the whole conversation as input,
    //    so Ella can see what was said before.
    const result = await run(ellaAgent, input);

    // 4. Store only the plain question and Ella's final answer for next time.
    //    (We do not store result.history, because it can also contain
    //    internal model items such as reasoning that should not be re-sent.)
    //    If the request fails, nothing is saved.
    saveSession(sessionId, [...history, user(prompt), assistant(result.finalOutput)]);

    // Send only the final text response back to the browser as JSON.
    return res.json({ response: result.finalOutput });
  } catch (error) {
    // Log the detailed error on the server, but return a simple message to the UI.
    console.error("Agent run failed:", error);
    return res.status(500).json({ error: "Agent request failed." });
  }
});

// POST /api/reset forgets the memory of one session ("New conversation").
app.post("/api/reset", (req, res) => {
  const sessionId = req.body?.sessionId;
  if (isValidSessionId(sessionId)) sessions.delete(sessionId);
  return res.json({ ok: true });
});

// Start listening for browser requests.
app.listen(port, () => {
  console.log(`AI Persona web service running at http://localhost:${port}`);
});
