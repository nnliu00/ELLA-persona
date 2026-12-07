// Front-end logic for ELLA LAB.
//
// This file runs in the browser. Its main jobs are:
// 1. load the lab members and show who is in the lab right now,
// 2. let the student choose which member to talk to,
// 3. send messages to the server (with sessionId + memberId),
// 4. keep a separate conversation on screen for every member.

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

// Data that is loaded after the page starts.
let members = [];        // all lab members from /api/members
let current = null;      // the member the student is talking to
let isBusy = false;      // true while waiting for an answer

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
  setThinking(false);
  selectMember(sessionStorage.getItem(MEMBER_KEY) || "ella");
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

// The interface starts disabled because member data has not loaded yet.
input.disabled = true;
sendButton.disabled = true;

loadMembers().catch((error) => {
  statusText.textContent = "無法連線";
  labSummary.textContent = error.message;
});
