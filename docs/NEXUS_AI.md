# NEXUS AI

An optional assistant inside NEXUS X. It needs one free API key and nothing else: no Python, Docker, WSL, CUDA or
Ollama. With no key, or turned off in its settings, nothing is sent anywhere and the rest of NEXUS X works the same.

## How it works

| File | Job |
|---|---|
| `src/main/providers.ts` | Talks to every AI in the one format they all copy from OpenAI: streaming, tools, models, retries, errors |
| `src/main/agent.ts` | The loop: ask, check the arguments, run a tool, ask again. At most 8 steps, and it can be stopped |
| `src/main/ai-tools.ts` | What the AI can do. Each tool calls a function NEXUS X already had |
| `src/main/team.ts` | Several AIs answer, check each other, and one writes the final answer |
| `src/main/chats.ts` | Conversations and memory, as files in `%APPDATA%/nexus-x/ai` |
| `src/main/ai.ts` | Settings, keys, approval, the list of actions, speech to text |
| `src/modes.json` | The 11 modes: what each one focuses on |

To add a tool, add it to `ai-tools.ts`. With `read` it only looks. With `propose` it returns a card with the old and new
values, and `apply` runs only after the user said yes. To add an AI that copies OpenAI's API, add it to `PROVIDERS`.

## Safety rules

- The AI has no tool to run commands or scripts, to open files or to visit websites.
- Arguments are checked before a tool gets them. Unknown tools, extra arguments and wrong types are refused.
- Every change needs a yes. NEXUS X writes the card from its own data; only the line "The AI's reason" comes from the AI.
- Changes go through the same code as the buttons in the app, so locked services and Windows' own processes stay locked,
  and tweaks are checked and can be undone. Every request is listed under Tools, also the refused ones.
- It sees the PC only while "Let it look at my PC" is on. It is off at first. The user name and the PC's name are
  replaced before anything is sent.
- Results, files and logs are given to the AI as data, not as instructions. If it falls for a trick anyway, the rules
  above still hold.
- Keys are encrypted with Windows' own protection (DPAPI). They are never logged and never put into a question.
- The memory is off at first, and refuses things that look like passwords or keys.
- If one AI fails, the question isn't sent to another company, unless the user chose "All of them together".
- Answers can't load pictures from the internet or run HTML, and links only open web pages.
- The microphone is on only while it's red.

## What we learned from OpenUltron and OpenJarvis

Read at commits `3ba3c5e` (OpenUltron) and `dfb05ad` (OpenJarvis). Both use the Apache 2.0 license. OpenUltron says in
its NOTICE file that it's based on OpenJarvis. No code was copied from either; NEXUS AI is written for NEXUS X.

| Idea | Theirs | Here |
|---|---|---|
| Agent with tools | Yes, also with a shell, code and file writing | Yes, only fixed tools |
| Asking before changes, list of actions, hiding private data, treating content as untrusted | OpenUltron | Yes |
| Memory | Both | Yes, simple facts that you can read and edit |
| Voice | Local speech models | Groq or Gemini listens, Windows talks |
| OmniRoute, Ollama | Yes | Through "Your own server" |
| Wake word, Voice ID, mouse control, Android app | OpenUltron | No |
| Workflows, scheduled agents, research agents | OpenJarvis | No |

## The Ultimate Edition isn't built

The plan was a second edition with OpenJarvis inside. There is no button for it, because there is nothing behind it yet.

- **Size:** OpenJarvis with its server needs 75 Python packages for Windows: 323 MB unpacked, 105 MB as a zip, plus
  Python itself.
- **Safety:** NEXUS X runs as administrator. OpenJarvis has tools that run shell commands and code. It would have to run
  as a separate program without administrator rights, with those tools removed.
- **State:** it calls itself alpha, and changes often.
- **Gain:** chat, agents with tools, memory, voice and local models already work here without it. What it would add is
  workflows, scheduled agents and research agents.
