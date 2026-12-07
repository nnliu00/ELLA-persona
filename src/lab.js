// ELLA LAB state:
// 1. presence: which members are in the lab right now (phase 1),
// 2. quests: real-life activities saved as lab quests (phase 2),
// 3. player: EXP, level, title and six skills (phase 3).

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

// ---------------------------------------------------------------------------
// EXP, levels and titles (phase 3)
// ---------------------------------------------------------------------------

// EXP needed to go from `level` to `level + 1`. Each level needs a bit more:
// Lv.1 → 2: 40 EXP, Lv.2 → 3: 60 EXP, Lv.3 → 4: 80 EXP, ...
export function expToNextLevel(level) {
  return 40 + 20 * (level - 1);
}

// Turn total EXP into a level plus the progress inside that level.
export function levelFromExp(totalExp) {
  let level = 1;
  let rest = totalExp;
  while (rest >= expToNextLevel(level)) {
    rest -= expToNextLevel(level);
    level += 1;
  }
  return { level, expIntoLevel: rest, expForNext: expToNextLevel(level) };
}

// Titles follow the growth stages of a real research lab.
const TITLES = [
  { from: 41, title: "研究室核心成員", en: "Core Member" },
  { from: 31, title: "資深研究員", en: "Senior Researcher" },
  { from: 21, title: "進階研究員", en: "Advanced Researcher" },
  { from: 11, title: "初階研究員", en: "Junior Researcher" },
  { from: 6, title: "研究助理", en: "Research Assistant" },
  { from: 1, title: "研究室新生", en: "New Member" },
];

export function titleForLevel(level) {
  return TITLES.find((t) => level >= t.from);
}

function emptyPlayer() {
  return { exp: 0, skills: Object.fromEntries(Object.keys(SKILLS).map((k) => [k, 0])) };
}

// The public view of the player: stored numbers + calculated level and title.
function describePlayer(player) {
  const { level, expIntoLevel, expForNext } = levelFromExp(player.exp);
  const { title, en } = titleForLevel(level);
  return { exp: player.exp, level, title, titleEn: en, expIntoLevel, expForNext, skills: player.skills };
}

// createStore() keeps all quest logic in one place.
// The file path is a parameter so tests can use a temporary file.
export function createStore(file) {
  function load() {
    let data;
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch {
      data = {}; // first start: no file yet
    }
    // Older files (phase 2) have no player yet: add the missing parts.
    data.quests ||= [];
    data.player ||= emptyPlayer();
    data.player.skills = { ...emptyPlayer().skills, ...data.player.skills };
    return data;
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

    getPlayer() {
      return describePlayer(load().player);
    },

    // Complete a quest and reward the player:
    // + quest.exp to the total EXP and + quest.exp to the quest's skill.
    // Returns { quest, player, leveledUp }, or null if the quest does not
    // exist or is already done (so EXP can never be earned twice).
    completeQuest(id) {
      const data = load();
      const quest = data.quests.find((q) => q.id === id);
      if (!quest || quest.done) return null;

      const levelBefore = levelFromExp(data.player.exp).level;
      quest.done = true;
      quest.doneAt = new Date().toISOString();
      data.player.exp += quest.exp;
      data.player.skills[quest.skill] += quest.exp;
      save(data);

      const player = describePlayer(data.player);
      return { quest, player, leveledUp: player.level > levelBefore };
    },

    // Deleting a quest never removes EXP that was already earned.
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
