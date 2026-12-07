# AI Persona 2026 — Student Demo

This is the student starter project for the Creative Product Design course. It includes a working AI Persona named **Ella**, an OpenAI Agent, a small Express server, and a browser-based chat interface.

**Learning goal:** design an AI's behavior by changing its surrounding application, instructions, and context — without retraining the underlying language model.

## Homework: ELLA LAB — 虛擬研究室與遊戲化成長系統

> 這份計畫是在修改程式碼**之前**與 AI coding assistant 一起擬定的（Plan → README → Implement → Test → Push）。
> 本作業延續上一份作業的 session memory，把單一人格的 Ella 擴充成一間有多位成員的虛擬研究室。

### 1. 設計概念

ELLA LAB 結合 AI Persona、虛擬研究室與 RPG 遊戲化機制。使用者扮演研究室的學生，可以和教授、學長、學姊 Ella、同學交流；現實生活中的學習、工作、運動被轉化為任務，完成後獲得經驗值、等級與能力值，讓成長「看得見」。

> ELLA LAB — A place to learn, explore, and grow.

### 2. 設計目標

- 打破傳統 AI 助理單一人格的互動模式，透過不同角色提供多元觀點。
- 模擬真實研究室中的人際互動與知識交流。
- 將現實生活中的目標轉化為有趣的任務，並以遊戲化方式呈現成長歷程。
- 保留原有的 Persona、session memory、網頁介面與 API。

### 3. 研究室成員（AI Personas）

| 成員 | 檔案 | 個性 | 定位與專長 | 代表語句 |
| --- | --- | --- | --- | --- |
| 教授 Professor | `src/personas/professor.json` | 理性、嚴謹、批判性思考 | 研究顧問：分析研究方向、提出批判性意見、以提問引導而非直接給答案 | 「你的想法很有意思，但你有沒有足夠的證據支持這個假設？」 |
| 學長 Senior | `src/personas/senior.json` | 務實、直率、幽默 | 技術支援：解決程式問題、把複雜任務拆成步驟 | 「這個問題我之前也遇過，先不用想得太複雜，我教你一個方法。」 |
| **學姊 Ella** | `src/personas/001.json`（沿用原檔改寫） | 細心、溫和、有條理、善於觀察 | 生活與學習規劃者：安排行程、建立任務清單、調整任務量 | 「今天的事情好像有點多，我們先把最重要的三件事整理出來吧。」 |
| 同學 Lab Partner | `src/personas/partner.json` | 活潑、好奇、有創意 | 腦力激盪夥伴：創意發想、提出不同角度、發起小挑戰 | 「欸！我突然想到一個有點奇怪的點子，要不要試試看？」 |

**為什麼 Ella 是學姊：** 作業要求是做「Ella 的變化版」。Ella 保留原本的身分，但個性改為細心的規劃者，並成為整間研究室（ELLA LAB）的核心。

### 4. 功能範圍

**本次實作（MVP，分四個階段，每階段測試後各自 commit）**

| 階段 | 功能 | 說明 |
| --- | --- | --- |
| 1 | 研究室成員系統 | 四位成員各有 persona 與 Agent；進入研究室時依時間 + 隨機顯示誰在、正在做什麼（例如「教授正在閱讀論文」）。不在的成員也可以聯絡。每位成員有**各自的記憶**（記憶 key = `sessionId + memberId`）。 |
| 2 | 任務系統 | 每日 / 主線 / 支線任務；可手動新增，也可以在聊天中由角色透過 Agents SDK **tool**（`create_quest`）幫使用者建立任務。任務存在 `data/lab.json`，重開伺服器不會消失。 |
| 3 | EXP、等級與能力值 | 完成任務獲得 EXP 與對應能力值（知識、研究、創造、技術、行動、健康），以雷達圖呈現；等級稱號：Lv.1–5 研究室新生 → Lv.6–10 研究助理 → …。資料存在 `data/lab.json`，重開伺服器不會消失。 |
| 4 | 研究室會議 | 輸入一個問題，四位成員各自從專長提出觀點，最後由 Ella 統整成行動計畫（每次會議約 5 次 API 呼叫，所以放在最後）。 |

**未來規劃（不在本次範圍）：** 成就系統、角色熟悉度、研究室空間成長（Lab Evolution）、隨機 / 緊急任務。

> 等級只代表系統內的參與與成長紀錄，不代表真實學術能力評價。

### 5. 架構

```
Browser (public/)                          Server (src/index.js)                    OpenAI
┌────────────────────────┐ GET /api/members  ┌──────────────────────────────┐
│ 研究室面板：成員+活動  │ ◀──────────────── │ 成員清單 + 今日在場狀態       │
│ 選擇成員聊天           │ POST /api/chat    │ memory: (session,member)→[]  │ ─▶ 該成員的 Agent
│ {prompt,sessionId,     │ ────────────────▶ │                              │     (可呼叫 create_quest)
│  memberId}             │                   │ src/lab.js                   │
│ 任務清單 / 完成任務    │ /api/quests       │  任務、EXP、等級、能力值      │
│ 等級條 + 雷達圖        │ GET /api/player   │  讀寫 data/lab.json           │
│ 研究室會議（階段 4）   │ POST /api/meeting │ 4 位成員 → Ella 統整          │ ─▶ 5 次 Agent run
└────────────────────────┘                   └──────────────────────────────┘
```

### 6. 檔案變更

| 檔案 | 變更 |
| --- | --- |
| `src/personas/*.json`, `public/assets/*.svg` | 新增教授、學長、同學與頭像；`001.json` 改寫為學姊 Ella。 |
| `src/agent.js` | 依成員建立 Agent；新增 `create_quest` tool；（階段 4）會議統整 Agent。 |
| `src/lab.js`（新） | 任務、EXP、等級、能力值的計算與 `data/lab.json` 存檔。 |
| `src/index.js` | `GET /api/members`；`/api/chat` 加 `memberId`；`/api/quests`（新增、列出、完成）；`GET /api/player`；（階段 4）`POST /api/meeting`。 |
| `public/index.html`, `app.js`, `style.css` | 研究室成員面板、任務清單、等級條與雷達圖、會議視窗。 |
| `scripts/test-lab.js`, `package.json` | `npm run test:lab` 自動測試。 |
| `.gitignore` | 加入 `data/`，個人任務資料不上傳 GitHub。 |

### 7. 測試計畫

| # | 測試 | 步驟 | 預期 |
| --- | --- | --- | --- |
| 1 | 等級計算（不需 API） | 完成數個任務，跨過升級門檻 | EXP、等級、能力值數字正確 |
| 2 | 角色差異 | 同一個問題分別問教授和學長 | 語氣與回答方向明顯不同（教授反問、學長給方法） |
| 3 | 成員記憶隔離 | 對學長說「我有隻狗叫 Cookie」，再問教授 | 教授不知道 |
| 4 | AI 建立任務 | 對 Ella 說「幫我排明天讀兩小時論文」 | 任務清單出現該任務 |
| 5 | 資料保存 | 重開伺服器後讀 `/api/player` | 等級與任務仍在 |
| 6 | 研究室會議（階段 4） | 提出一個專題問題 | 回傳四份觀點 + 一份 Ella 統整 |
| 7 | 回歸測試 | `npm run test:memory` | 仍然全部通過 |

### 8. 測試結果與除錯紀錄

#### 階段 1：研究室成員系統（2026-12-07）

以真實 OpenAI API 測試（先 `npm start`，再執行 `npm run test:lab` 與 `npm run test:memory`）：

| 測試 | 結果 | 證據 |
| --- | --- | --- |
| 在場邏輯 | PASS | 10:00 教授與 Ella 都在；20:00 教授下班；03:00 只剩 Ella。 |
| 成員清單 | PASS | `/api/members` 回傳四位成員、在場狀態與活動（例如「教授正在準備下週的課程」），不含隱藏的 `behavior_guidance`。 |
| 角色差異 | PASS | 同樣問「做一個幫助大學生早起的 app 當期末專題？」：教授反問「要幫哪一類大學生？用什麼證據判斷 App 有幫助？」；學長直接給 MVP 四個功能步驟與實作上的坑。 |
| 學長記得 | PASS | 對學長說狗叫 Cookie，再問，學長回答 Cookie。 |
| 教授不知道 | PASS | 同一個 session 問教授，教授回答「我不知道。」（成員記憶各自獨立） |
| 不存在的成員 | PASS | `memberId: "janitor"` 回傳 400。 |
| 回歸測試 | PASS | `npm run test:memory` 5/5 通過（沒有 `memberId` 時預設為 Ella）。 |

**結果：`test:lab` 6/6、`test:memory` 5/5 通過。**

#### 階段 2：任務系統（2026-12-07）

| 測試 | 結果 | 證據 |
| --- | --- | --- |
| 任務資料（不需 API） | PASS | 每日任務 = 10 EXP；同一任務不能完成兩次；空白標題被拒絕；刪除後清單為空（使用暫存檔，不動 `data/lab.json`）。 |
| 任務 API | PASS | `POST /api/quests` 回傳 201；完成後 `done: true`；再完成一次回傳 404；`type: "boss"` 回傳 400；刪除回傳 200。 |
| AI 建立任務 | PASS | 對 Ella 說「幫我建立一個每日任務：明天讀兩小時論文」→ Ella 呼叫 `create_quest`，任務板出現「明天讀兩小時論文（daily, knowledge, 由 ella 建立）」。 |
| 階段 1 回歸 | PASS | 前 6 項（在場邏輯、成員清單、角色差異、成員記憶隔離、不存在成員）仍全部通過。 |

**結果：`test:lab` 9/9 通過。**

#### 階段 3：EXP、等級與能力值（2026-12-07）

| 測試 | 結果 | 證據 |
| --- | --- | --- |
| EXP 與等級（不需 API） | PASS | 完成每日（10）+ 支線（20）+ 每日（10）= 40 EXP：Lv.1 → Lv.1 → **Lv.2 ↑**；知識力 10、研究力 20、健康力 10；稱號 Lv.1 研究室新生、Lv.6 研究助理、Lv.11 初階研究員、Lv.41 研究室核心成員。 |
| 重開後仍保存 | PASS | 用同一個檔案建立新的 store（等同伺服器重開），EXP 與能力值仍在。 |
| 玩家 API | PASS | `GET /api/player` 回傳等級、稱號與六項能力（目前 Lv.1 研究室新生，0 EXP）。 |
| 不影響真實資料 | — | 測試不會在伺服器上完成任務，自己的 EXP 不被測試改變；任務 API 改測「完成不存在的任務 → 404」。 |
| 階段 1–2 回歸 | PASS | 前面 9 項仍全部通過。 |

**結果：`test:lab` 12/12 通過。**

#### 階段 4：研究室會議（2026-12-07）

| 測試 | 結果 | 證據 |
| --- | --- | --- |
| 空白主題 | PASS | `topic: "   "` 回傳 400。 |
| 四位成員發言 | PASS | 主題「四週內做幫助大學生早起的 app」：教授質疑「幫助早起」不夠明確、不宜宣稱能改善作息；學長評估四週可行並排出每週工作；Ella 排出四週時程；Momo 提出「校園晨間地圖、組隊累積晨光點數」的遊戲化點子。 |
| Ella 統整 | PASS | 結構化輸出：一段結論 + 4 個每週步驟 + 3 個建議任務（例如「訪談 5 位同學，找出早起最常見的阻礙」main / research），類型與能力都是合法值。 |
| 階段 1–3 回歸 | PASS | 前 12 項仍全部通過。 |

**結果：`test:lab` 13/13 通過。**

**觀察：** 這次會議的 4 個步驟負責人都是「你」，Ella 沒有把步驟分配給教授、學長或 Momo。之後可以在統整指示中要求「依成員專長分配負責人」。

#### 除錯紀錄

| # | 步驟 | 預期 | 實際 | 證據 → 修正 |
| --- | --- | --- | --- | --- |
| 1 | `npm start` 後在 VS Code 內建瀏覽器開啟 | 顯示研究室與 Ella 的對話 | 面板顯示 `Cannot read properties of null (reading 'inLab')`，下方卡在「載入中...」 | `loadMembers()` 先呼叫 `setThinking(false)`，但它要讀 `current.inLab`，此時還沒選擇成員 → 改成先 `selectMember()` 再 `setThinking(false)` |
| 2 | PowerShell 執行 `npm start` | 啟動伺服器 | `PSSecurityException / UnauthorizedAccess` | PowerShell 執行原則擋住 `npm.ps1` → 改用 `npm.cmd start`（與程式無關） |

---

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
