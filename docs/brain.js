// The bot's brain, shared by the GitHub Action (scripts/refresh.mjs -> README bot.svg)
// and the pet page (docs/index.html, live in the visitor's browser).
// GitHub data in -> mood, line and an animated SVG out. No server needed.
export const USER = "aice09", ORG = "talaan-dev";
export const manilaHour = () => (new Date().getUTCHours() + 8) % 24;

export const COLORS = { happy: ["#5ec8c0", "#3fa39c"], sleepy: ["#9d8df1", "#7565c9"], focused: ["#6ea8fe", "#4a7fd0"],
  debugging: ["#f4a261", "#c97c3f"], panicking: ["#ef6f6c", "#c24b48"],
  celebrating: ["#f6c945", "#c9a12c"], caffeinated: ["#c08552", "#94633a"] };

export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
export const minsAgo = iso => (Date.now() - Date.parse(iso)) / 60000;
export const ago = m => (m < 60 ? `${Math.floor(m)}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`);

// Pure: GitHub data + Manila hour -> what the bot feels and says.
export function react({ events, bugs, prs }, hour) {
  const ev = events.filter(e => e.repo.name !== `${USER}/${USER}`).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  const repo = e => e.repo.name.split("/")[1];
  const rel = ev.find(e => e.type === "ReleaseEvent" && minsAgo(e.created_at) < 1440);
  if (rel) return { mood: "celebrating", says: `${repo(rel)} ${rel.payload.release?.tag_name ?? ""} shipped! party!`, id: `rel-${rel.id}` };
  const newBug = bugs.items.find(i => minsAgo(i.created_at) < 1440);
  if (newBug) return { mood: "panicking", says: `new bug: ${cut(newBug.title, 34)} (#${newBug.number})`, id: `bug-${newBug.id}` };
  const pr = ev.find(e => e.type === "PullRequestEvent" && minsAgo(e.created_at) < 360);
  if (pr) {
    const merged = pr.payload.pull_request?.merged;
    return { mood: "celebrating", says: `PR #${pr.payload.number} ${merged ? "merged" : pr.payload.action} on ${repo(pr)}!`, id: `pr-${pr.id}` };
  }
  const issue = ev.find(e => e.type === "IssuesEvent" && minsAgo(e.created_at) < 360);
  if (issue) return { mood: "debugging", says: `issue #${issue.payload.issue?.number} on ${repo(issue)}. on it.`, id: `iss-${issue.id}` };
  const push = ev.find(e => e.type === "PushEvent" && minsAgo(e.created_at) < 60);
  if (push && hour >= 1 && hour < 6) return { mood: "panicking", says: `pushing to ${repo(push)} at ${hour}am?!`, id: `push-${push.id}` };
  if (push) return { mood: "focused", says: `fresh commits on ${repo(push)}`, id: `push-${push.id}` };
  if (bugs.total_count > 0) return { mood: "debugging", says: `${bugs.total_count} open bug${bugs.total_count > 1 ? "s" : ""}. hunting them.`, id: `bugs-${bugs.total_count}` };
  if (hour >= 1 && hour < 6) return { mood: "sleepy", says: "carl is asleep. probably.", id: "sleep" };
  if (prs.total_count > 3) return { mood: "caffeinated", says: `${prs.total_count} open PRs. more coffee.`, id: `prs-${prs.total_count}` };
  return { mood: "happy", says: "all pods Running. touch nothing.", id: "happy" };
}

const greet = hour => (hour < 5 ? `up late too? it's ${hour || 12}am in manila` : `good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"} from manila`);

// ---------- the SVG ----------
export function svg(s) {
  const [B, S] = COLORS[s.mood];
  const r = (x, y, w, h, c, cls = "") => `<rect x="${x * 6}" y="${y * 6}" width="${w * 6}" height="${h * 6}" fill="${c}"${cls ? ` class="${cls}"` : ""}/>`;
  const eyes = (ex, right) => ({
    happy: r(ex + 1, 2, 1, 1, "#e8fffb") + r(ex, 3, 1, 1, "#e8fffb") + r(ex + 2, 3, 1, 1, "#e8fffb"),
    celebrating: r(ex + 1, 2, 1, 1, "#e8fffb") + r(ex, 3, 1, 1, "#e8fffb") + r(ex + 2, 3, 1, 1, "#e8fffb"),
    sleepy: r(ex, 4, 3, 1, "#e8fffb"),
    debugging: r(right ? ex + 2 : ex, 2, 1, 1, "#e8fffb") + r(ex + 1, 3, 1, 1, "#e8fffb") + r(right ? ex + 2 : ex, 4, 1, 1, "#e8fffb"),
    panicking: r(ex, 2, 3, 3, "#e8fffb") + r(ex + 1, 3, 1, 1, "#14232b", "spin"),
    caffeinated: r(ex, 2, 3, 3, "#e8fffb") + r(ex + 1, 3, 1, 1, "#14232b", "jit"),
    focused: r(ex, 2, 3, 3, "#e8fffb") + r(ex + 2, 3, 1, 1, "#14232b"),
  })[s.mood];
  const extras = {
    sleepy: [0, 1, 2].map(k => `<text class="z" style="animation-delay:${k}s" x="${84 + k * 10}" y="-4" fill="#e8fffb" font-size="16">z</text>`).join(""),
    celebrating: [...Array(14)].map((_, k) => `<rect class="conf" style="animation-delay:${(k % 7) * .2}s" x="${(k * 37) % 120 - 30}" y="-40" width="6" height="6" fill="${["#ffd166", "#ff9eb5", "#7aa2f7", "#3ddc97"][k % 4]}"/>`).join(""),
    panicking: r(12.5, 1, 1, 1, "#7aa2f7", "drop") + r(-2, -4, 1, 1, "#ffd166", "star") + r(13, -4, 1, 1, "#ffd166", "star s2"),
    caffeinated: r(13, 5, 2, 2, "#c69c6d") + r(15, 5.5, .5, 1, "#c69c6d"),
    focused: r(13, 7, 3, 2, "#7aa2f7"),
    debugging: `<g class="bug">${r(17, 11, 2, 1, "#ff6b6b")}${r(17, 10.5, .5, .5, "#ff6b6b")}</g>`,
    happy: r(1, 7, 1, 1, "#ff9eb5") + r(10, 7, 1, 1, "#ff9eb5"),
  }[s.mood];
  const mouth = ["happy", "celebrating"].includes(s.mood) ? r(5, 7, 2, 1, "#ff9eb5") : s.mood === "panicking" ? r(5, 7, 2, 2, "#14232b") : "";
  const armY = s.mood === "celebrating" ? 2 : 5;
  const walk = { sleepy: "none", panicking: "walk 2.4s ease-in-out infinite alternate", caffeinated: "walk 3s linear infinite alternate" }[s.mood] ?? "walk 6s ease-in-out infinite alternate";
  const hello = `hi there! ${greet(s.hour)}`;
  const bubbleW = Math.max(hello.length, s.says.length) * 8.6 + 28;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="190" viewBox="0 0 720 190" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" shape-rendering="crispEdges">
<style>
.bot{animation:${walk}}.body{animation:bob .5s steps(2) infinite${s.mood === "celebrating" ? ",jump .8s ease-out infinite" : ""}}
.blink{animation:blink 4s infinite;transform-box:fill-box;transform-origin:center}
.led{animation:led 1s steps(1) infinite}.l2{animation-delay:.3s}.l3{animation-delay:.6s}
.ant{animation:ant 1s steps(1) infinite}.z{animation:z 3s linear infinite;opacity:0}
.conf{animation:conf 1.4s linear infinite}.drop{animation:drop .8s linear infinite}
.star{animation:star 1s steps(4) infinite}.s2{animation-delay:.5s}.jit{animation:jit .2s steps(2) infinite}
.spin{animation:spin .8s steps(4) infinite}.bug{animation:bug 1.5s ease-in-out infinite alternate}
.m1{animation:say 8s infinite}.m2{animation:say 8s infinite 4s;opacity:0}
@keyframes walk{from{transform:translateX(0)}to{transform:translateX(440px)}}
@keyframes bob{50%{transform:translateY(-3px)}}@keyframes jump{50%{transform:translateY(-24px)}}
@keyframes blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@keyframes led{50%{fill:#1f6f4f}}@keyframes ant{50%{fill:#ffd166}}
@keyframes z{0%{opacity:0;transform:translate(0,0)}20%{opacity:1}100%{opacity:0;transform:translate(14px,-30px)}}
@keyframes conf{from{transform:translateY(0)}to{transform:translateY(150px)}}
@keyframes drop{from{transform:translateY(0);opacity:1}to{transform:translateY(18px);opacity:0}}
@keyframes star{25%{transform:translate(12px,-6px)}50%{transform:translate(48px,0)}75%{transform:translate(12px,6px)}}
@keyframes jit{50%{transform:translateX(-6px)}}@keyframes spin{25%{transform:translateX(-6px)}50%{transform:translate(-6px,6px)}75%{transform:translateY(6px)}}
@keyframes bug{to{transform:translateX(24px)}}
@keyframes say{0%,45%{opacity:1}50%,100%{opacity:0}}
</style>
<rect width="720" height="190" rx="10" fill="#0d1117"/>
<rect x="0" y="162" width="720" height="4" fill="#30363d"/>
<g transform="translate(626,30)">
  <rect width="78" height="132" fill="#2b3240"/>
  ${[0, 1, 2, 3, 4].map(k => `<rect x="6" y="${8 + k * 24}" width="66" height="16" fill="#3b4456"/><rect class="led l${(k % 3) + 1}" x="12" y="${14 + k * 24}" width="6" height="4" fill="${s.mood === "debugging" ? "#ffd166" : "#3ddc97"}"/><rect class="led l${((k + 1) % 3) + 1}" x="22" y="${14 + k * 24}" width="6" height="4" fill="#3ddc97"/>`).join("")}
</g>
<g class="bot"><g transform="translate(30,90)"><g class="body">
  ${r(5, -2, 2, 2, S)}${r(4, -3, 4, 1, "#ff6b6b", "ant")}
  ${r(0, 0, 12, 10, B)}${r(11, 0, 1, 10, S)}${r(1, 1, 10, 5, "#14232b")}
  <g class="blink">${eyes(2, false)}${eyes(7, true)}</g>${mouth}
  ${r(-1, armY, 1, 3, S)}${r(12, armY, 1, 3, S)}${r(2, 10, 2, 2, S)}${r(8, 10, 2, 2, S)}
  ${extras}
</g></g></g>
<g transform="translate(14,14)">
  <rect width="${bubbleW}" height="34" rx="8" fill="#1e2430" stroke="${B}" stroke-width="2" shape-rendering="auto"/>
  <text class="m1" x="14" y="22" font-size="14" fill="#e6edf3">${esc(hello)}</text>
  <text class="m2" x="14" y="22" font-size="14" fill="#e6edf3">${esc(s.says)}</text>
</g>
<text x="14" y="184" font-size="12" fill="#8b95a7">mood: ${s.mood} · open PRs: ${s.prs} · bugs: ${s.bugs} · last: ${esc(s.last)} · click me to play</text>
</svg>`;
}


// Fetch what the bot reacts to. token is optional (the Action passes one; browsers go without).
export async function loadState(token) {
  const headers = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  // no-cache: browsers revalidate with ETags, and GitHub doesn't count 304s against the rate limit
  const gh = async path => {
    const r = await fetch(`https://api.github.com/${path}`, { headers, cache: "no-cache" });
    if (!r.ok) throw new Error(`github ${path}: ${r.status}`);
    return r.json();
  };
  const q = s => encodeURIComponent(`${s} user:${USER} org:${ORG}`);
  const [mine, org, bugs, prs] = await Promise.all([
    gh(`users/${USER}/events/public?per_page=50`), gh(`orgs/${ORG}/events?per_page=50`),
    gh(`search/issues?q=${q("is:issue is:open label:bug")}&sort=created&per_page=5`),
    gh(`search/issues?q=${q("is:pr is:open")}&per_page=1`)]);
  const events = [...mine, ...org];
  const last = events.filter(e => e.repo.name !== `${USER}/${USER}`).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
  const hour = manilaHour();
  return { ...react({ events, bugs, prs }, hour), hour, bugs: bugs.total_count, prs: prs.total_count,
    last: last ? `${last.repo.name} ${ago(minsAgo(last.created_at))} ago` : "quiet", lastEvent: last ?? null,
    at: new Date().toISOString() };
}

// ---------- chat that works in every browser, no server ----------
// The visitor's message is matched to a topic; the pet replies with a line for that topic and acts.
// Gemini rewrites these lines in the Action (scripts/refresh.mjs); the ones here are the fallback.
// Order matters: the first matching topic wins.
export const TOPICS = [
  { id: "hire", re: /\b(hire|hiring|job|recruit|contact|linkedin|resume|cv|email|reach)\b/, action: "dance", mood: "celebrating", fixed: true,
    lines: ["hire carl! linkedin.com/in/carlangelonievarez", "he's great. linkedin.com/in/carlangelonievarez"] },
  { id: "help", re: /\b(help|commands?|what can you do|how do i)\b/, action: "stay", mood: "happy", fixed: true,
    lines: ["try: hi, who is carl, dance, come here, go away, nap", "ask about carl, his projects, the homelab, or coffee"] },
  { id: "mean", re: /\b(stupid|dumb|hate|ugly|bad bot|shut up|useless|idiot)\b/, action: "flee", mood: "panicking",
    lines: ["rude! i'm telling the server rack.", "my feelings are stored in etcd, and you hurt them."] },
  { id: "flee", re: /\b(go away|shoo|leave|run|boo|scram|get out)\b/, action: "flee", mood: "panicking",
    lines: ["aaah! running!", "ok ok, i'm going, i'm going!"] },
  { id: "follow", re: /\b(follow|come|here|chase|walk with)\b/, action: "follow", mood: "happy",
    lines: ["coming! wait for me.", "following you like a log tail."] },
  { id: "sleep", re: /\b(sleep|nap|night|tired|tulog|rest|bed)\b/, action: "nap", mood: "sleepy",
    lines: ["good idea. entering standby...", "zz... wake me if prod breaks."] },
  { id: "dance", re: /\b(dance|party|celebrate|yay|woo+|jump)\b/, action: "dance", mood: "celebrating",
    lines: ["deploying confetti!", "this is my merge dance!"] },
  { id: "coffee", re: /\b(coffee|kape|caffeine|espresso|barako)\b/, action: "wander", mood: "caffeinated",
    lines: ["coffee in, yaml out.", "one more cup and i can see packets."] },
  { id: "status", re: /\b(status|github|doing|busy|news|update|latest|what'?s up|sup)\b/, action: "stay", mood: null, lines: [] },  // answered from live GitHub state
  { id: "homelab", re: /\b(homelab|kubernetes|k8s|cluster|servers?|rack|argo|grafana|prometheus|pods?)\b/, action: "rack", mood: "debugging",
    lines: ["let me check the rack. yep, still blinking.", "bare metal, argo cd and too many usb nics."] },
  { id: "projects", re: /\b(projects?|talaan|repos?|build|built|lazy-?carl|plm|pinasbus|code|rust|open.?source)\b/, action: "stay", mood: "focused",
    lines: ["talaan: ldap + scim in rust, with time travel.", "talaan, lazy-carl, plm, pinasbus. he's busy."] },
  { id: "carl", re: /\b(carl|owner|creator|who made|aice|your human|your boss)\b/, action: "stay", mood: "happy",
    lines: ["carl: homelabber, researcher, open-source fan.", "my human. builds infra, reads rfcs for fun."] },
  { id: "who", re: /\b(who are you|what are you|your name|are you (a |an )?(bot|robot|ai|real))\b/, action: "stay", mood: "happy",
    lines: ["i'm carl's homelab pet. square, proud, caffeinated.", "a tiny robot who guards the server rack."] },
  { id: "joke", re: /\b(joke|funny|laugh|pun)\b/, action: "wander", mood: "happy",
    lines: ["it's always dns. that's the joke. and the truth.", "why did the pod cross the node? it was evicted."] },
  { id: "love", re: /\b(love|cute|good (bot|boy|girl|job)|nice|thanks?|thank you|salamat|awesome|cool|adorable)\b/, action: "follow", mood: "happy",
    lines: ["aww. uptime +1.", "you're my favourite visitor today."] },
  { id: "greet", re: /\b(hi+|hello+|hey+|yo|kumusta|kamusta|good (morning|afternoon|evening)|howdy|greetings)\b/, action: "follow", mood: "happy",
    lines: ["hi human! welcome to the lab.", "hello! mind the cables."] },
];
export const UNKNOWN = ["i'm a small bot. try 'help'?", "that went over my antenna. ask about carl?", "hmm. have you tried turning it off and on again?"];

// Pure: visitor text -> topic. Returns null when nothing matches.
export const matchTopic = text => TOPICS.find(t => t.re.test(String(text).toLowerCase())) ?? null;
