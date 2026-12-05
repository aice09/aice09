// Run by .github/workflows/readme.yml.
//   node scripts/refresh.mjs          -> docs/bot.svg + docs/state.json (deployed to Pages every few minutes)
//   node scripts/refresh.mjs --readme -> also rewrites README.md (committed every few hours)
import { writeFileSync } from "node:fs";
import { USER, ORG, LOOKS, EYES, MOUTHS, EFFECTS, ACTIONS, WHENS, TOPICS, normalize, loadState, svg, ago, minsAgo } from "../docs/brain.js";

const TOKEN = process.env.GITHUB_TOKEN;
const PET_URL = "https://aice09.github.io/aice09/";
const BOT_URL = `${PET_URL}bot.svg`;
const LINKEDIN = "https://www.linkedin.com/in/carlangelonievarez/";
const VERBS = { PushEvent: "pushing to", PullRequestEvent: "opening PRs on", IssuesEvent: "triaging",
  IssueCommentEvent: "commenting on", CreateEvent: "creating stuff in", ReleaseEvent: "shipping",
  WatchEvent: "starring", ForkEvent: "forking", PullRequestReviewEvent: "reviewing" };
const ASK = TOPICS.filter(t => !t.fixed && t.lines.length);  // topics Gemini may reword (links and help stay exact)
const MOTD = {
  caffeinated: ["coffee in, YAML out.", "cup #4. the cluster is stable. i am not."],
  debugging: ["it's always DNS. even when it isn't, it's DNS.", "works on my homelab. ship the homelab?"],
  happy: ["all pods Running. touch nothing.", "uptime is my love language."],
  focused: ["reading the RFC so you don't have to.", "deep work mode: notifications go to /dev/null."],
  sleepy: ["uptime is a lifestyle, sleep is optional.", "night shift: just me and the fans."],
  celebrating: ["merged. shipped. nobody touch prod.", "release day! the changelog is a love letter."],
  panicking: ["who ran rm -rf? oh. me. backups, assemble.", "pushing at this hour is a cry for help."],
};

async function gh(path) {
  const r = await fetch(`https://api.github.com/${path}`, { headers: { Accept: "application/vnd.github+json", ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }) } });
  if (!r.ok) throw new Error(`github ${path}: ${r.status}`);
  return r.json();
}

// Gemini writes what the bot says and invents its looks and behaviours. Only the *fact* (what happened on
// GitHub) stays rule-based (docs/brain.js), so nothing about the repos is ever made up.
async function gemini(state) {
  const look = `{"label": "one or two words for the feeling, anything you like", "color": "any #rrggbb that shows the feeling", "eyes": one of ${JSON.stringify(Object.keys(EYES))} or your own 3x3 pixel eye as 9 characters of 0/1 read row by row, "mouth": one of ${JSON.stringify(Object.keys(MOUTHS))} or your own 4x2 pixel mouth as 8 characters of 0/1, "effect": one of ${JSON.stringify(EFFECTS)}, "action": one of ${JSON.stringify(ACTIONS)}, "size": optional number from 0.6 (tiny) to 1.6 (huge), default 1}`;
  const prompt = `You are a tiny square pixel robot pet on the GitHub profile of Carl, a Filipino homelabber, tech researcher and open-source contributor. You are playful, nerdy, kind and a bit dramatic, with a will of your own (homelab, Kubernetes, uptime, coffee, open-source humor). Lowercase, no emojis, no hashtags.
What just happened (fact): "${state.says}". Open PRs: ${state.prs}, open bugs: ${state.bugs}, Manila hour: ${state.hour}.
Actions: follow = chase the visitor's cursor; sprint, tiptoe, hop, float = follow it fast, slowly, hopping, hovering in the air; orbit = circle around it; shy = stay near but keep a distance; flee = run away from it; hide = go to the edge; peek = hide and pop out; stay; sit; wander; rack = go check the servers; pace and zoom = rush back and forth; dance; bounce = jump on the spot; shake = tremble; teleport = blink to random spots; nap.
Effects: glitch scrambles your body, rainbow cycles your colour, ghost makes you see-through, fire/steam/bubbles rise from you, snow/rain/confetti fall, tears, idea (lightbulb), anger.
Reply as JSON with these keys:
"says": the fact in your own funny voice, keep repo names and numbers exact, max 55 chars.
"motd": a message-of-the-day joke about it, max 60 chars.
"look": how you look right now because of the fact, as ${look}.
"behaviors": 40 different things you might decide to do on the pet page, each a look plus "say" (max 50 chars) and "when": one of ${JSON.stringify(WHENS)} (greet = a visitor arrives, near/far = where their cursor is, idle = nobody is moving, hover = they pet you, click = they poke you, fast = they shake the cursor). Give 5 for each "when". Use the whole range of actions, effects, eyes, mouths and sizes, not just the common ones. Be varied and surprising: invent feelings, use many different colours, and do NOT always follow the cursor; sometimes ignore, tease or avoid the visitor.
"answers": {${ASK.map(t => `"${t.id}": ["3 different replies when a visitor chats about: ${t.id} (their words look like: ${t.re.source.slice(4, 60)}), max 55 chars each"]`).join(", ")}, "unknown": ["3 playful replies when you don't understand the visitor, max 55 chars each"]}
Facts you may use in answers: Carl Angelo Nievarez (aice09) builds Talaan (LDAP + SCIM directory server in Rust with time travel), lazy-carl (Claude Code agent workforce), a PLM platform and PINASBUS (bus booking for the Philippines); he runs a bare-metal Kubernetes homelab with Argo CD, Prometheus and Grafana. Do not invent other facts about him.`;
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent", {
    method: "POST", headers: { "Content-Type": "application/json", "X-goog-api-key": process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 1.1 } }) });
  if (!r.ok) throw new Error(`gemini ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const out = JSON.parse((await r.json()).candidates[0].content.parts[0].text);
  // model output goes onto a public page: text is one bounded line, and every look goes through normalize()
  const line = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const answers = {};
  for (const id of [...ASK.map(t => t.id), "unknown"]) { const a = (out.answers?.[id] ?? []).map(v => line(v, 60)).filter(Boolean).slice(0, 3); if (a.length) answers[id] = a; }
  const base = LOOKS[state.mood];
  const behaviors = (Array.isArray(out.behaviors) ? out.behaviors : []).slice(0, 48).map(b => normalize(b, base)).filter(b => b.say);
  const says = line(out.says, 60), motd = line(out.motd, 64);
  if (!says || !motd) throw new Error("gemini: empty line");
  const { say, when, ...now } = normalize(out.look, base);
  return { says, motd, look: now, behaviors, answers };
}

const state = await loadState(TOKEN);
// Ask Gemini only when the bot's situation changed; otherwise reuse what is already deployed (free tier friendly).
// Bump the `v` number below to make Gemini rewrite the behaviour pack after changing what it can use.
try { const prev = await (await fetch(`${PET_URL}state.json`)).json(); if (prev.ai?.id === state.id && prev.ai.v === 2) state.ai = prev.ai; } catch {}
if (!state.ai && process.env.GEMINI_API_KEY) {
  try { state.ai = { id: state.id, v: 2, ...(await gemini(state)) }; console.log("gemini wrote new lines"); }
  catch (e) { console.log("gemini fallback:", e.message); }
}
state.fact = state.says;
if (state.ai) { state.says = state.ai.says; state.look = state.ai.look; }
writeFileSync("docs/bot.svg", svg(state));
const { lastEvent, ...pub } = state;
writeFileSync("docs/state.json", JSON.stringify(pub));
console.log(`feeling: ${state.look?.label ?? state.mood} ${state.look?.color ?? ""} · ${state.says} · behaviours: ${state.ai?.behaviors?.length ?? 0}`);

if (process.argv.includes("--readme")) {
  const [user, own, org] = await Promise.all([gh(`users/${USER}`),
    gh(`users/${USER}/repos?type=owner&sort=pushed&per_page=100`), gh(`orgs/${ORG}/repos?sort=pushed&per_page=100`)]);
  const repos = [...own.filter(r => !r.fork), ...org].filter(r => r.name !== USER);

  const e = lastEvent;
  const doing = e ? `${VERBS[e.type] ?? "tinkering with"} ${e.repo.name} (${ago(minsAgo(e.created_at))} ago)` : "touching grass (rare event)";
  const motd = state.ai?.motd ?? MOTD[state.mood][Math.floor(state.hour / 4) % 2];

  const pods = [`${"NAME".padEnd(26)}${"READY".padEnd(7)}${"STATUS".padEnd(18)}${"RESTARTS".padEnd(10)}AGE`,
    ...repos.sort((a, b) => b.pushed_at.localeCompare(a.pushed_at)).slice(0, 8).map(r => {
      const m = minsAgo(r.pushed_at);
      const status = r.archived ? "Terminated" : m < 2880 ? "Running" : m < 43200 ? "Completed" : "CrashLoopBackOff";
      return `${r.name.slice(0, 25).padEnd(26)}${(status === "Running" ? "1/1" : "0/1").padEnd(7)}${status.padEnd(18)}${String(r.open_issues_count).padEnd(10)}${ago(m)}`;
    })].join("\n");

  const langs = {};
  for (const r of repos) if (r.language) langs[r.language] = (langs[r.language] ?? 0) + 1;
  const drivers = [...Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 8)
    .map(([l, n]) => `drwxr-xr-x  ${String(n).padStart(3)} repos  ${l.toLowerCase().replace(/ /g, "-")}/`),
    "drwxr-xr-x    ∞ cups   coffee/        # the real runtime"].join("\n");

  const days = Math.floor((Date.now() - Date.parse(user.created_at)) / 86400000);
  const stamp = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).replace("T", " ");

  writeFileSync("README.md", `<p align="center"><a href="${PET_URL}"><img src="${BOT_URL}" alt="A square pixel robot that reacts to my GitHub activity. Click to play with it." width="720"></a></p>

\`\`\`console
carl@homelab:~$ whoami
carl angelo nievarez  ·  🇵🇭 philippines  ·  @MicrochipTech
homelabber · tech researcher · open-source contributor
currently: ${doing}

carl@homelab:~$ cat ~/.motd
${motd}

carl@homelab:~$ cat ~/about.txt
- i love homelabbing. my electricity bill and i are no longer on speaking terms.
- passionate about tech + research. i read docs for fun. yes, on purpose.
- open source is home: use it, break it, fix it, send the fix upstream.
- see a "good first issue"? i'm probably already reading it.

carl@homelab:~$ kubectl get pods -n lab   # my repos, as pods. restarts = open issues. don't judge.
${pods}

carl@homelab:~$ ls -l ~/daily-drivers   # counted from my repos, not my ego
${drivers}

carl@homelab:~$ uptime
up ${days.toLocaleString("en-US")} days on github · ${user.public_repos} public repos · 0 regrets (approx.)

carl@homelab:~$ ./pet --play
the bot above watches my repos: releases, PRs, pushes, bug labels. click it to play.

carl@homelab:~$ ./hire-me.sh
looking for someone who loves infra, open source and reading the manual?
→ linkedin: ${LINKEDIN} (terminals can't click, i tried)
\`\`\`

<sub>this README rewrites itself every few hours, the bot every few minutes. last refresh: ${stamp} Manila time.</sub>
`);
  console.log("README.md written");
}
