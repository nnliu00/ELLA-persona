// Front-end logic for ELLA LAB.
//
// This file runs in the browser. Its main jobs are:
// 1. load the lab members and show who is in the lab right now,
// 2. let the student choose which member to talk to,
// 3. send messages to the server (with sessionId + memberId),
// 4. keep a separate conversation on screen for every member,
// 5. show the quest board (phase 2): add, complete and delete quests,
// 6. show the growth panel (phase 3): level, EXP bar and skill radar chart,
// 7. run a lab meeting (phase 4) and show the action plan.

// querySelector() finds an element in index.html using a CSS selector.
const form = document.querySelector("#chatForm");
const input = document.querySelector("#promptInput");
const sendButton = document.querySelector("#sendButton");
const conversation = document.querySelector("#conversation");
const portrait = document.querySelector("#personaPortrait");
const status = document.querySelector("#personaStatus");
const statusText = document.querySelector("#statusText");
const personaName = document.querySelector("#persona-name");
const personaMeta = document.querySelector("#personaMeta");
const personaSummary = document.querySelector("#personaSummary");
const newChatButton = document.querySelector("#newChatButton");
const memberList = document.querySelector("#memberList");
const labSummary = document.querySelector("#labSummary");
const questForm = document.querySelector("#questForm");
const questTitle = document.querySelector("#questTitle");
const questType = document.querySelector("#questType");
const questSkill = document.querySelector("#questSkill");
const questColumns = document.querySelector("#questColumns");
const questSummary = document.querySelector("#questSummary");
const playerLevel = document.querySelector("#playerLevel");
const playerTitle = document.querySelector("#playerTitle");
const expBar = document.querySelector("#expBar");
const expFill = document.querySelector("#expFill");
const expText = document.querySelector("#expText");
const growthToast = document.querySelector("#growthToast");
const radar = document.querySelector("#radar");
const meetingForm = document.querySelector("#meetingForm");
const meetingTopic = document.querySelector("#meetingTopic");
const meetingButton = document.querySelector("#meetingButton");
const meetingStatus = document.querySelector("#meetingStatus");
const meetingResult = document.querySelector("#meetingResult");

// Data that is loaded after the page starts.
let members = [];        // all lab members from /api/members
let current = null;      // the member the student is talking to
let isBusy = false;      // true while waiting for an answer
let questData = null;    // { quests, types, skills } from /api/quests
let knownQuestIds = null; // used to highlight quests that were just created

// Session memory: every browser tab has its own sessionId (see last homework).
// The server keeps a separate memory for each (sessionId, member) pair.
const SESSION_KEY = "ellaSessionId";
const CHATS_KEY = "ellaLabChats";
const MEMBER_KEY = "ellaLabMember";

let sessionId = sessionStorage.getItem(SESSION_KEY);
if (!sessionId) {
  sessionId = crypto.randomUUID();
  sessionStorage.setItem(SESSION_KEY, sessionId);
}

// chats keeps the messages shown on screen for each member:
// { senior: [{ author, text, type }], professor: [...] }
// It is saved in sessionStorage so a page reload keeps the conversations.
let chats = JSON.parse(sessionStorage.getItem(CHATS_KEY) || "{}");

function saveChats() {
  sessionStorage.setItem(CHATS_KEY, JSON.stringify(chats));
}

function scrollToLatest() {
  conversation.scrollTop = conversation.scrollHeight;
}

// Automatically grow the textarea as the user types, up to 140 px.
function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
}

// Create one chat message using DOM elements rather than inserting raw HTML.
function createMessage({ author, text, type, thinking = false }) {
  const row = document.createElement("article");
  row.className = `message-row ${type}-message-row`;

  // Member messages include an avatar. User messages do not.
  if (type === "persona") {
    const avatar = document.createElement("img");
    avatar.className = "message-avatar";
    avatar.src = current.image;
    avatar.alt = "";
    row.appendChild(avatar);
  }

  const block = document.createElement("div");
  block.className = "message-block";

  const authorLabel = document.createElement("span");
  authorLabel.className = "message-author";
  authorLabel.textContent = author;

  const bubble = document.createElement("div");
  bubble.className = `message-bubble ${type === "persona" ? "persona-bubble" : "user-bubble"}`;
  if (thinking) bubble.classList.add("thinking-bubble");

  // textContent displays text safely without interpreting it as HTML.
  bubble.textContent = text;

  block.append(authorLabel, bubble);
  row.appendChild(block);
  conversation.appendChild(row);
  scrollToLatest();

  return { row, bubble };
}

// Show the greeting plus all saved messages of the current member.
function renderConversation() {
  conversation.replaceChildren();
  const greeting = current.inLab
    ? current.greeting
    : `（${current.name}現在不在研究室，訊息會傳到對方的手機。）\n${current.greeting}`;
  createMessage({ author: current.name, text: greeting, type: "persona" });
  for (const message of chats[current.id] || []) createMessage(message);
}

// Update the interface while a request is waiting for the AI response.
function setThinking(thinking) {
  isBusy = thinking;
  status.classList.toggle("is-thinking", thinking);
  statusText.textContent = thinking ? `${current.name}正在思考...` : current.inLab ? "在研究室" : "不在研究室";
  input.disabled = thinking;
  sendButton.disabled = thinking;
  memberList.querySelectorAll("button").forEach((button) => (button.disabled = thinking));
}

// Fill the big profile card with the selected member.
function showMemberProfile() {
  document.title = `ELLA LAB — ${current.role} ${current.name}`;
  personaName.textContent = `${current.role} ${current.name}`;
  personaMeta.textContent = `${current.role_en} · ${current.job}`;
  personaSummary.textContent = `${current.personality}。專長：${current.expertise}。`;
  portrait.src = current.image;
  portrait.alt = `${current.name} 的頭像`;
  input.placeholder = `跟${current.role} ${current.name}說些什麼...`;
  statusText.textContent = current.inLab ? "在研究室" : "不在研究室";
}

// Switch to another lab member.
function selectMember(id) {
  if (isBusy) return;
  current = members.find((m) => m.id === id) || members[0];
  sessionStorage.setItem(MEMBER_KEY, current.id);

  memberList.querySelectorAll(".member-card").forEach((card) => {
    const selected = card.dataset.id === current.id;
    card.classList.toggle("is-selected", selected);
    card.setAttribute("aria-selected", String(selected));
  });

  showMemberProfile();
  renderConversation();
  input.focus();
}

// Build one card per member in the lab panel.
function renderMemberList() {
  memberList.replaceChildren();

  for (const member of members) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = `member-card ${member.inLab ? "is-in-lab" : "is-away"}`;
    card.dataset.id = member.id;
    card.setAttribute("role", "tab");

    const avatar = document.createElement("img");
    avatar.className = "member-avatar";
    avatar.src = member.image;
    avatar.alt = "";

    const text = document.createElement("span");
    text.className = "member-text";

    const name = document.createElement("span");
    name.className = "member-name";
    const dot = document.createElement("span");
    dot.className = "member-dot";
    const role = document.createElement("span");
    role.className = "member-role";
    role.textContent = member.role;
    name.append(dot, member.name, role);

    const activity = document.createElement("span");
    activity.className = "member-activity";
    activity.textContent = member.activity;

    text.append(name, activity);
    card.append(avatar, text);
    card.addEventListener("click", () => selectMember(member.id));
    memberList.appendChild(card);
  }

  const here = members.filter((m) => m.inLab).map((m) => `${m.role}${m.name}`);
  labSummary.textContent = here.length ? `現在在研究室：${here.join("、")}` : "研究室現在沒有人";
}

// Load the lab members from our own Express server.
async function loadMembers() {
  const response = await fetch("/api/members");
  if (!response.ok) throw new Error("無法載入研究室成員。");
  members = await response.json();

  renderMemberList();
  // Select a member first: setThinking() needs to know who "current" is.
  selectMember(sessionStorage.getItem(MEMBER_KEY) || "ella");
  setThinking(false);
  input.focus();
}

// Send one message to the selected member and display the response.
async function submitPrompt() {
  const prompt = input.value.trim();
  if (!prompt || isBusy || !current) return;

  // Remember which member this message belongs to, even if the UI changes.
  const member = current;
  const history = (chats[member.id] ||= []);

  const userMessage = { author: "你", text: prompt, type: "user" };
  history.push(userMessage);
  saveChats();
  createMessage(userMessage);

  input.value = "";
  resizeInput();
  setThinking(true);

  const thinkingMessage = createMessage({ author: member.name, text: "思考中...", type: "persona", thinking: true });

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // sessionId + memberId tell the server which memory to use.
      body: JSON.stringify({ prompt, sessionId, memberId: member.id }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Chat request failed.");

    thinkingMessage.bubble.classList.remove("thinking-bubble");
    thinkingMessage.bubble.textContent = data.response;
    history.push({ author: member.name, text: data.response, type: "persona" });
    saveChats();

    // The member may have created a quest with the create_quest tool.
    await loadQuests();
  } catch (error) {
    thinkingMessage.bubble.classList.remove("thinking-bubble");
    thinkingMessage.bubble.textContent = `抱歉，我現在沒辦法回覆。${error.message}`;
  } finally {
    setThinking(false);
    input.focus();
    scrollToLatest();
  }
}

// Start a new conversation with the CURRENT member only:
// the server forgets this member's memory, other members keep theirs.
async function startNewConversation() {
  if (isBusy || !current) return;

  try {
    await fetch("/api/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId, memberId: current.id }),
    });
  } catch {
    // If the reset request fails, the screen is still cleared below.
  }

  chats[current.id] = [];
  saveChats();
  renderConversation();
  input.focus();
}

newChatButton.addEventListener("click", startNewConversation);

// ---------------------------------------------------------------------------
// Quest board (phase 2)
// ---------------------------------------------------------------------------

// Small helper: call the quest API and return the JSON answer.
async function questRequest(url, options = {}) {
  const response = await fetch(url, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Quest request failed.");
  return data;
}

// Who created the quest: "你" or the member's role and name.
function creatorLabel(createdBy) {
  if (createdBy === "you") return "你";
  const member = members.find((m) => m.id === createdBy);
  return member ? `${member.role} ${member.name}` : createdBy;
}

function createQuestItem(quest) {
  const item = document.createElement("li");
  item.className = `quest-item${quest.done ? " is-done" : ""}`;
  if (knownQuestIds && !knownQuestIds.has(quest.id)) item.classList.add("is-new");

  const text = document.createElement("div");
  const name = document.createElement("span");
  name.className = "quest-name";
  name.textContent = quest.title;
  const meta = document.createElement("span");
  meta.className = "quest-meta";
  meta.textContent = `${questData.skills[quest.skill]} · +${quest.exp} EXP · 由${creatorLabel(quest.createdBy)}建立`;
  text.append(name, meta);

  const actions = document.createElement("div");
  actions.className = "quest-actions";

  if (!quest.done) {
    const doneButton = document.createElement("button");
    doneButton.type = "button";
    doneButton.textContent = "完成";
    doneButton.addEventListener("click", async () => {
      const result = await questRequest(`/api/quests/${quest.id}/complete`, { method: "POST" });
      showReward(result);
      await loadQuests();
    });
    actions.appendChild(doneButton);
  }

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "刪除";
  deleteButton.setAttribute("aria-label", `刪除任務 ${quest.title}`);
  deleteButton.addEventListener("click", async () => {
    await questRequest(`/api/quests/${quest.id}`, { method: "DELETE" });
    await loadQuests();
  });
  actions.appendChild(deleteButton);

  item.append(text, actions);
  return item;
}

// Draw one column per quest type (daily, side, main). Open quests first.
function renderQuests() {
  questColumns.replaceChildren();

  for (const [type, info] of Object.entries(questData.types)) {
    const column = document.createElement("div");
    column.className = "quest-column";
    const title = document.createElement("h3");
    title.textContent = `${info.label}（+${info.exp} EXP）`;
    const list = document.createElement("ul");

    const quests = questData.quests
      .filter((q) => q.type === type)
      .sort((a, b) => Number(a.done) - Number(b.done));

    if (!quests.length) {
      const empty = document.createElement("li");
      empty.className = "quest-empty";
      empty.textContent = "還沒有任務";
      list.appendChild(empty);
    }
    quests.forEach((quest) => list.appendChild(createQuestItem(quest)));

    column.append(title, list);
    questColumns.appendChild(column);
  }

  const open = questData.quests.filter((q) => !q.done).length;
  const done = questData.quests.length - open;
  questSummary.textContent = `進行中 ${open} 個 · 已完成 ${done} 個`;
  knownQuestIds = new Set(questData.quests.map((q) => q.id));
}

async function loadQuests() {
  try {
    questData = await questRequest("/api/quests");
    renderQuests();
  } catch (error) {
    questSummary.textContent = error.message;
  }
}

// ---------------------------------------------------------------------------
// Growth panel (phase 3)
// ---------------------------------------------------------------------------

const SVG_NS = "http://www.w3.org/2000/svg";

function svgElement(name, attributes) {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

// Draw a hexagon radar chart: one axis per skill.
// The outer ring is the highest skill (at least 50), so the shape stays readable.
function drawRadar(skills, labels) {
  radar.replaceChildren();
  const keys = Object.keys(labels);
  const cx = 130;
  const cy = 122;
  const radius = 82;
  const max = Math.max(50, ...Object.values(skills));

  // Point on axis i at a fraction (0..1) of the radius. Start at the top.
  const point = (i, fraction) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / keys.length;
    return [cx + Math.cos(angle) * radius * fraction, cy + Math.sin(angle) * radius * fraction];
  };
  const polygon = (fractions) => fractions.map((f, i) => point(i, f).join(",")).join(" ");

  for (const ring of [0.25, 0.5, 0.75, 1]) {
    radar.appendChild(svgElement("polygon", { class: "grid", points: polygon(keys.map(() => ring)) }));
  }
  keys.forEach((key, i) => {
    const [x, y] = point(i, 1);
    radar.appendChild(svgElement("line", { class: "axis", x1: cx, y1: cy, x2: x, y2: y }));
    const [lx, ly] = point(i, 1.22);
    const label = svgElement("text", { class: "label", x: lx, y: ly + 4, "text-anchor": "middle" });
    label.textContent = `${labels[key]} ${skills[key]}`;
    radar.appendChild(label);
  });
  radar.appendChild(svgElement("polygon", { class: "area", points: polygon(keys.map((k) => skills[k] / max)) }));
}

function renderPlayer(player, labels) {
  playerLevel.textContent = `Lv.${player.level}`;
  playerTitle.textContent = player.title;
  expFill.style.width = `${(player.expIntoLevel / player.expForNext) * 100}%`;
  expBar.setAttribute("aria-valuemax", player.expForNext);
  expBar.setAttribute("aria-valuenow", player.expIntoLevel);
  expText.textContent = `${player.expIntoLevel} / ${player.expForNext} EXP（總計 ${player.exp} EXP）`;
  drawRadar(player.skills, labels);
}

async function loadPlayer() {
  try {
    const player = await questRequest("/api/player");
    renderPlayer(player, player.skillLabels);
  } catch (error) {
    expText.textContent = error.message;
  }
}

// Show what a completed quest earned, and celebrate a level-up.
function showReward({ quest, player, leveledUp }) {
  const skill = questData.skills[quest.skill];
  growthToast.textContent = leveledUp
    ? `升級了！Lv.${player.level} ${player.title} 🎉（+${quest.exp} EXP、${skill} +${quest.exp}）`
    : `完成「${quest.title}」：+${quest.exp} EXP、${skill} +${quest.exp}`;
  renderPlayer(player, questData.skills);
}

// Fill the two drop-downs once, from the labels the server sends.
function fillQuestOptions() {
  for (const [value, info] of Object.entries(questData.types)) questType.add(new Option(info.label, value));
  for (const [value, label] of Object.entries(questData.skills)) questSkill.add(new Option(label, value));
}

questForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = questTitle.value.trim();
  if (!title) return;
  try {
    await questRequest("/api/quests", {
      method: "POST",
      body: JSON.stringify({ title, type: questType.value, skill: questSkill.value }),
    });
    questTitle.value = "";
    await loadQuests();
  } catch (error) {
    questSummary.textContent = error.message;
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitPrompt();
});

input.addEventListener("input", resizeInput);

// Enter sends a message. Shift + Enter keeps the normal newline behavior.
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

// ---------------------------------------------------------------------------
// Lab meeting (phase 4)
// ---------------------------------------------------------------------------

// Small helper to create an element with a class and text.
function el(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderMeeting({ opinions, summary }) {
  meetingResult.replaceChildren();

  // Four opinion cards, one per member.
  const grid = el("div", "meeting-opinions");
  for (const opinion of opinions) {
    const member = members.find((m) => m.id === opinion.memberId);
    const card = el("article", "opinion-card");
    const head = el("div", "opinion-head");
    const avatar = el("img");
    avatar.src = member?.image || "";
    avatar.alt = "";
    head.append(avatar, `${opinion.role} ${opinion.name}`);
    card.append(head, el("p", "opinion-text", opinion.text));
    grid.appendChild(card);
  }

  // Ella's summary: short text, ordered action plan, suggested quests.
  const box = el("section", "meeting-summary");
  box.append(el("h3", "", "Ella 的會議結論"), el("p", "opinion-text", summary.summary));

  const plan = el("ol");
  for (const item of summary.actionPlan) {
    const li = el("li", "", `${item.step} `);
    li.appendChild(el("span", "meeting-owner", `（${item.owner}）`));
    plan.appendChild(li);
  }
  box.appendChild(plan);

  if (summary.suggestedQuests.length) {
    const quests = el("div", "suggested-quests");
    for (const quest of summary.suggestedQuests) {
      const typeLabel = questData?.types[quest.type]?.label || quest.type;
      const button = el("button", "", `＋ ${quest.title}（${typeLabel}）`);
      button.type = "button";
      button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          await questRequest("/api/quests", { method: "POST", body: JSON.stringify(quest) });
          button.textContent = `✓ 已加入：${quest.title}`;
          await loadQuests();
        } catch (error) {
          button.disabled = false;
          meetingStatus.textContent = error.message;
        }
      });
      quests.appendChild(button);
    }
    box.append(el("p", "meeting-owner", "建議任務（點一下加入任務板）："), quests);
  }

  meetingResult.append(grid, box);
}

meetingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const topic = meetingTopic.value.trim();
  if (!topic || meetingButton.disabled) return;

  meetingButton.disabled = true;
  meetingStatus.textContent = "會議進行中...四位成員正在發言，接著由 Ella 統整。";
  meetingResult.replaceChildren();

  try {
    const response = await fetch("/api/meeting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Lab meeting failed.");
    renderMeeting(data);
    meetingStatus.textContent = `會議結束：「${topic.slice(0, 30)}${topic.length > 30 ? "…" : ""}」`;
  } catch (error) {
    meetingStatus.textContent = `會議沒有成功：${error.message}`;
  } finally {
    meetingButton.disabled = false;
  }
});

// The interface starts disabled because member data has not loaded yet.
input.disabled = true;
sendButton.disabled = true;

loadMembers()
  .then(loadQuests)
  .then(loadPlayer)
  .then(() => questData && fillQuestOptions())
  .catch((error) => {
    statusText.textContent = "無法連線";
    labSummary.textContent = error.message;
  });
