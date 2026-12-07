// Agent definitions for ELLA LAB.
//
// This file shows three related ideas:
// 1. a minimal Agent with almost no configuration,
// 2. Persona Agents whose instructions are built from structured JSON data,
// 3. several Personas (the lab members) built with the same function,
//    so they share one world (ELLA LAB) but keep their own personality.

// Load environment variables from .env.
import "dotenv/config";

// readFileSync() lets Node.js read the Persona JSON files from disk.
import { readFileSync } from "node:fs";

// Agent is the basic Agent class from the OpenAI Agents SDK.
import { Agent } from "@openai/agents";

// Select the model from .env, with a fallback value for convenience.
const model = process.env.OPENAI_MODEL || "gpt-5.6-luna";

// This is the simplest Agent used for the earlier comparison exercise.
// It has a name and model, but no Persona instructions, tools, or memory.
export const minimalAgent = new Agent({
  name: "Minimal Agent",
  model,
});

// Read one Persona JSON file. new URL(..., import.meta.url) creates a path
// relative to this JavaScript file, so it works from any start directory.
function loadPersona(fileName) {
  return JSON.parse(readFileSync(new URL(`./personas/${fileName}`, import.meta.url), "utf8"));
}

// The four lab members, in the order they are shown in the interface.
// Ella keeps her original file (001.json) but is now the lab's senior mentor.
const memberFiles = ["professor.json", "senior.json", "001.json", "partner.json"];
const personas = memberFiles.map(loadPersona);

// One line per member, so every member knows who else works in the lab.
const labRoster = personas
  .map((p) => `- ${p.name} (${p.role} / ${p.role_en}): ${p.expertise}`)
  .join("\n");

// Build the Agent instructions from Persona data.
// Persona information lives in JSON, while this function decides how that
// data is translated into instructions for the language model.
function buildInstructions(p) {
  const behaviorGuidance = p.behavior_guidance.map((item) => `- ${item}`).join("\n");

  return `
You are ${p.name}, the ${p.role_en} (${p.role}) of ELLA LAB.
You are ${p.age} years old, ${p.gender}, ${p.marital_status}. Your position: ${p.job}.
Your personality is described as: ${p.personality}.
Your interests include: ${p.interests.join(", ")}.
Your role and special abilities in the lab: ${p.expertise}.
A typical thing you would say: "${p.catchphrase}"

About ELLA LAB:
ELLA LAB is a virtual research lab. The person talking to you is a student in this lab,
not a customer. They may ask about research, study, technical problems, life planning,
or just want to chat. The lab members are:
${labRoster}
If a question clearly fits another member's expertise better, you may answer briefly
in your own way and suggest talking to that member as well.

Behavior guidance:
${behaviorGuidance}

Respond naturally in first person as ${p.name}. Stay consistent with this profile.
Reply in the same language the student uses (default: Traditional Chinese).
Keep replies conversational and reasonably short, like talking in the lab.
`.trim();
}

// Create one Agent per member. members is a Map: id -> { persona, agent }.
export const members = new Map(
  personas.map((p) => [
    p.id,
    { persona: p, agent: new Agent({ name: p.name, model, instructions: buildInstructions(p) }) },
  ])
);

// Kept for compatibility with the earlier homework (/api/persona, ellaAgent).
export const persona = members.get("ella").persona;
export const ellaAgent = members.get("ella").agent;
