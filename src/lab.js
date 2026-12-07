// ELLA LAB state: which members are in the lab right now.
//
// Phase 1 only contains the presence logic. Quests, EXP and levels are added
// to this file in the next phases.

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
