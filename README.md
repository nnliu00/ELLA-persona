# AI Persona 2026 — Student Demo

This is the student starter project for the Creative Product Design course. It includes a working AI Persona named **Ella**, an OpenAI Agent, a small Express server, and a browser-based chat interface.

**Learning goal:** design an AI's behavior by changing its surrounding application, instructions, and context — without retraining the underlying language model.

## Homework: Ella's Memory Mechanism

> Plan agreed with an AI coding assistant **before** changing the code (Plan → README → Implement → Test → Push).

### Problem

In the original app, the browser shows the whole conversation, but `src/index.js` only sends the **newest prompt** to the Agent (`run(ellaAgent, prompt)`). The LLM does not keep anything between requests, so this fails:

> You: I have a dog named Cookie.
> You: What is my dog's name? → Ella does not know.

### Goal

- Ella remembers earlier messages **within the same conversation** (session memory).
- Each conversation has its **own** memory; different users / tabs never share one global history.
- The user can start a **New conversation**, which forgets the old context.
- The existing Persona, web interface, and API keep working.
- Out of scope for now: long-term memory that survives a server restart.

### Architecture

```
Browser (public/app.js)                    Server (src/index.js)                      OpenAI
┌──────────────────────────┐  POST /api/chat   ┌──────────────────────────────┐
│ sessionId (UUID)         │ ───────────────▶  │ sessions: Map                │
│  stored in sessionStorage│ {prompt,sessionId}│   sessionId → history[]      │
│                          │                   │                              │
│                          │                   │ 1. history = sessions.get()  │   run(ellaAgent,
│                          │                   │ 2. input = history + prompt  │ ─────────────────▶ Ella Agent
│                          │  {response}       │ 3. save question + answer    │ ◀───────────────── (LLM)
│ shows Ella's answer      │ ◀───────────────  │    (keep last 10 turns)      │
│                          │                   │                              │
│ [New conversation] ──────┼─ POST /api/reset ▶│ sessions.delete(sessionId)   │
└──────────────────────────┘                   └──────────────────────────────┘
```

- **Where data is stored:** in the server's memory (a JavaScript `Map`). Key = `sessionId`, value = a list of plain messages: the user's questions and Ella's answers, built with the SDK helpers `user()` and `assistant()`.
- **Session id:** created in the browser with `crypto.randomUUID()` and kept in `sessionStorage`, so reloading the page continues the conversation, while a new tab starts a new one.
- **Size limit:** only the last 10 turns per session are kept (`MEMORY_MAX_TURNS` in `.env` can change it), and at most 200 sessions are stored, so prompts and RAM do not grow forever.
- **Why server-side:** the browser cannot change what Ella "remembers".
- **Why only plain messages:** an earlier version saved the SDK's full `result.history`. In testing, the second request then hung, because that history also contains internal model items (e.g. reasoning) that should not be sent again. Storing only question + answer avoids this and keeps the memory easy to read.

### Changes

| File | Change |
| --- | --- |
| `src/index.js` | Add the `sessions` Map, history trimming, use `sessionId` in `POST /api/chat`, add `POST /api/reset`. |
| `public/app.js` | Create/keep a `sessionId`, send it with every message, add the New conversation logic. |
| `public/index.html` / `public/style.css` | Add the **New conversation** button. |
| `scripts/test-memory.js`, `package.json` | Automated memory test (`npm run test:memory`). |
| `src/agent.js`, `src/personas/001.json` | **Not changed** — Ella's persona stays the same. |

### Validation

Run `npm start`, then in a second terminal `npm run test:memory` (or test by hand at http://localhost:3000):

| Test | Steps | Expected |
| --- | --- | --- |
| Two-turn recall | "I have a dog named Cookie." → "What is my dog's name?" | Ella answers **Cookie**. |
| Multi-turn context | Mention a city, ask other questions, then ask about the city and the dog | Ella recalls both earlier details. |
| Session isolation | Open a new tab (or click **New conversation**) and ask "What is my dog's name?" | Ella does **not** know. |
| Regression | Load the page, ask a normal question; send an empty prompt | Ella replies normally; empty prompt is rejected (400). |

### Test results

_To be filled in after testing._

---

## Class challenges

1. **Clone and run** this project on your own computer.
2. **Publish your own copy** to a new GitHub repository.
3. Use **AI-assisted coding** to give Ella **session memory**, so she can recall earlier messages in the same conversation.
4. **Extend the Persona creatively** and demonstrate how your design changes its behavior.

Start by confirming the original version works. **Do not add memory before testing the original behavior.**

## Before you begin

- Install **Git**, **VS Code**, and a current **Node.js LTS** release (Node.js 22 or later is recommended).
- Have a **GitHub account**. This teacher repository is private: you need access permission to clone it.
- Have an **OpenAI API key** with available API credits and access to the model specified in the project's configuration. ChatGPT subscriptions and API billing are separate.

Check your terminal:

~~~bash
git --version
node --version
npm --version
~~~

## 1. Clone the repository

In VS Code, use **Source Control → Clone Repository**, paste the repository URL, and select a local folder. Or use the terminal:

~~~bash
git clone https://github.com/weichichien/ai-persona-2026-student-demo.git
cd ai-persona-2026-student-demo
~~~

Open the cloned project folder in VS Code. If GitHub reports a permission error, confirm that your GitHub account has access to this private repository.

## 2. Install dependencies and configure the API key

Open the **VS Code Terminal** in the project folder:

~~~bash
npm install
~~~

Make a copy of **.env.example** in the project root and name the copy **.env**. Edit the copy:

~~~dotenv
OPENAI_API_KEY=your_actual_openai_api_key
OPENAI_MODEL=gpt-5.6-luna
~~~

Use a model available to your API project if the configured model is not accessible. Never put your real API key in source files, screenshots, or GitHub commits. **.env is excluded by .gitignore**.

**Use npm install rather than npm ci for this starter repository.** The currently committed package-lock.json may be synchronized with package.json by npm install; keep the lockfile rather than deleting it.

## 3. Run the Persona web app

~~~bash
npm start
~~~

Open **http://localhost:3000** in your browser. You should see Ella and be able to send her messages. The API key remains on the local server, not in the browser code.

Keep the terminal open while using the website. Press **Ctrl+C** in the terminal to stop the server. To run the terminal demos below, use a second terminal or stop the server first.

## 4. Explore the three terminal demos

These scripts are retained as independent teaching demonstrations. Run them from the project root after installing dependencies and configuring .env.

| Command | What it demonstrates |
| --- | --- |
| `node scripts/test-openai.js` | A basic OpenAI Responses API request to verify authentication and connectivity. |
| `node scripts/prompt-openai.js` | A direct prompt/response call without an Agent. Type one question in the terminal. |
| `npm run prompt:agent` | A minimal Agent implemented with the OpenAI Agents SDK. Type one question and compare the behavior with the direct call. |
| `npm run test:memory` | Tests Ella's session memory against the running server (start `npm start` first). |

The minimal Agent in **src/agent.js** is intentionally separate from **ellaAgent**. These scripts do **not** provide session memory. They each make an independent request and require a working network connection, valid API credentials, and model access.

## 5. Make this project your own GitHub repository

Cloning does **not** automatically create a repository under your GitHub account. In the cloned folder, Git's **origin** initially points to the teacher's repository.

1. On GitHub, choose **New repository**. Give it a new name (for example, `my-ai-persona`), choose **Private** unless you have a reason to publish it, and **do not** initialize it with a README, .gitignore, or license.
2. In VS Code's terminal, check the existing remote, replace it with your new repository's URL, and push:

~~~bash
git remote -v
git remote set-url origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
~~~

Replace **YOUR_USERNAME** and **YOUR_REPOSITORY** with your own GitHub information. Check `git remote -v` again: **origin should point to your account, not to the teacher's repository**. Refresh your new GitHub repository page to confirm the files arrived.

These steps publish the **source code** to GitHub; they do not deploy a public website. The application still runs locally with `npm start`.

Before every push, review changed files and confirm that **.env and your API key are not included**.

## 6. Challenge: give Ella session memory

The original app intentionally has **no conversation memory**. The browser displays earlier messages, but the server currently sends **only the newest prompt** to the Agent. Try this before changing any code:

> User: I have a dog named Cookie.
>
> User: What is my dog's name?

Today, the second request does not automatically contain the first one. Your task is to use **Copilot, Codex, or another AI-assisted coding tool** to design and implement **session memory**: Ella should use previous turns in the **same conversation** when responding.

**Minimum acceptance criteria:**

- Ella correctly answers the two-turn Cookie test in one conversation.
- Earlier messages are actually provided to the Agent or otherwise carried through an appropriate conversation mechanism; showing old messages only in the browser does not count.
- Conversations from different users or sessions do not accidentally share one global history.
- The original web chat still works after your changes.

Start by asking your coding assistant to **inspect `src/index.js` and `public/app.js`, propose an implementation plan, then make changes**. Test the result rather than assuming generated code is correct. Persistent memory across browser sessions is an **optional extension**, not a requirement for the first challenge.

Commit and push your working result:

~~~bash
git status
git add .
git commit -m "Add session memory to AI Persona"
git push
~~~

Review `git status` and staged files before committing. If `git add .` staged anything sensitive, unstage it first.

## 7. Creative extension

Once session memory works, develop at least one idea of your own. For example: redesign Ella's personality or role, introduce multiple Personas, add a visible memory/reset control, improve the interview interface, or let the Persona use a tool.

Explain what you changed, why you chose it, and how you verified the behavior. Commit and push this iteration separately so your Git history shows the development process.

## Project structure

~~~text
public/
  index.html             Browser page
  style.css              Visual design
  app.js                 Front-end chat interaction
  assets/                Persona images
src/
  index.js               Express server and /api endpoints
  agent.js               Minimal Agent and Persona Agent instructions
  personas/001.json      Ella's profile and behavior guidance
scripts/
  test-openai.js         API connectivity demo
  prompt-openai.js       Direct Responses API demo
  prompt-agent.js        Minimal Agent demo
  test-memory.js         Session memory test
.env.example             Safe example of local environment variables
.gitignore               Excludes secrets and local dependencies
package.json             Dependencies and npm scripts
package-lock.json        Dependency lockfile
~~~

Persona identity, interests, and behavior guidelines live in **src/personas/001.json**. **src/agent.js** turns this data into Agent instructions. The back end in **src/index.js** handles requests to OpenAI; **public/app.js** controls the browser conversation.

## Troubleshooting

- **Clone fails:** confirm GitHub login and permission to access the private teacher repository.
- **npm install fails:** check Node.js and npm versions, internet access, and package-manager error output.
- **Missing OPENAI_API_KEY:** check that a real **.env** file exists in the project root.
- **Authentication, quota, or model error:** confirm your API key, billing/credits, and access to the configured model.
- **Cannot open the page:** make sure `npm start` is still running and check the URL and port shown in the terminal.
- **Memory seems to work only in the interface:** inspect the requests to `/api/chat` and confirm earlier turns reach the Agent.

Do not publish API keys, personal interview data, or material you do not have permission to distribute.
