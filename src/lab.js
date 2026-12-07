// ELLA LAB state:
// 1. presence: which members are in the lab right now (phase 1),
// 2. quests: real-life activities saved as lab quests (phase 2).
// EXP and levels are added in phase 3.

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { z } from "zod";

// A tiny deterministic random number generator.
// The same text always gives the same number between 0 and 1, so the lab looks
// stable during one hour and changes when the next hour starts.
function seededRandom(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967296;
}

// Decide for every member whether they are in the lab and what they are doing.
// - Time: a member can only be in the lab during their usual hours.
// - Random: inside those hours they are there with probability presence.base.
// - If nobody would be there, Ella stays in the lab so it never feels empty.
export function getPresence(personas, now = new Date()) {
  const hour = now.getHours();
  const slot = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${hour}`;

  const result = personas.map((p) => {
    const [start, end] = p.presence?.hours || [0, 24];
    const inHours = hour >= start && hour < end;
    const inLab = inHours && seededRandom(`${slot}:${p.id}`) < (p.presence?.base ?? 0.5);
    const activities = p.activities || [];
    const activity = activities[Math.floor(seededRandom(`${slot}:${p.id}:activity`) * activities.length)];
    return { id: p.id, inLab, activity: inLab ? activity : "不在研究室，可以傳訊息聯絡" };
  });

  if (!result.some((m) => m.inLab)) {
    const ella = result.find((m) => m.id === "ella");
    const ellaPersona = personas.find((p) => p.id === "ella");
    if (ella && ellaPersona) {
      ella.inLab = true;
      ella.activity = ellaPersona.activities[0];
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Quest system (phase 2)
// ---------------------------------------------------------------------------
// Real-life activities become lab quests. Quests are saved in a JSON file
// (data/lab.json), so they survive a server restart. ELLA LAB is a personal
// app that runs on your own computer, so there is one quest list per computer.


// Quest types and the EXP each type is worth.
export const QUEST_TYPES = {
  daily: { label: "每日任務", exp: 10 },
  side: { label: "支線任務", exp: 20 },
  main: { label: "主線任務", exp: 50 },
};

// The six skills a quest can train.
export const SKILLS = {
  knowledge: "知識力",
  research: "研究力",
  creativity: "創造力",
  technical: "技術力",
  execution: "行動力",
  wellness: "健康力",
};

// The shape of a new quest. The AI tool uses this simple version, because
// OpenAI's strict tool schemas do not need (or always accept) length limits.
export const questToolInput = z.object({
  title: z.string().describe("Short, concrete quest title in the student's language (max 80 characters)"),
  type: z.enum(Object.keys(QUEST_TYPES)).describe("daily = everyday habit, side = new skill / small goal, main = long-term goal such as a thesis or final project"),
  skill: z.enum(Object.keys(SKILLS)).describe("Which skill this quest trains"),
});

// The full rules, checked before anything is saved (API and AI tool).
export const questInput = questToolInput.extend({
  title: z.string().trim().min(1).max(80),
});

// createStore() keeps all quest logic in one place.
// The file path is a parameter so tests can use a temporary file.
export function createStore(file) {
  function load() {
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return { quests: [] }; // first start: no file yet
    }
  }

  function save(data) {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data, null, 2));
  }

  return {
    listQuests() {
      return load().quests;
    },

    // input is validated with questInput; createdBy is "you" or a member id.
    addQuest(input, createdBy = "you") {
      const { title, type, skill } = questInput.parse(input);
      const quest = {
        id: randomUUID(),
        title,
        type,
        skill,
        exp: QUEST_TYPES[type].exp,
        createdBy,
        createdAt: new Date().toISOString(),
        done: false,
        doneAt: null,
      };
      const data = load();
      data.quests.push(quest);
      save(data);
      return quest;
    },

    // Returns the completed quest, or null if it does not exist / is already done.
    completeQuest(id) {
      const data = load();
      const quest = data.quests.find((q) => q.id === id);
      if (!quest || quest.done) return null;
      quest.done = true;
      quest.doneAt = new Date().toISOString();
      save(data);
      return quest;
    },

    deleteQuest(id) {
      const data = load();
      const before = data.quests.length;
      data.quests = data.quests.filter((q) => q.id !== id);
      save(data);
      return data.quests.length < before;
    },
  };
}

// The store used by the server. LAB_DATA_FILE in .env can change the location.
export const labStore = createStore(
  process.env.LAB_DATA_FILE || fileURLToPath(new URL("../data/lab.json", import.meta.url))
);
