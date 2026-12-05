// The bot's brain, shared by the GitHub Action (scripts/refresh.mjs -> README bot.svg)
// and the pet page (docs/index.html, live in the visitor's browser).
// GitHub data in -> mood, line and an animated SVG out. No server needed.
export const USER = "aice09", ORG = "talaan-dev";
export const manilaHour = () => (new Date().getUTCHours() + 8) % 24;

// ---------- looks and behaviours ----------
// A "look" is what the bot shows: any colour, a face, an effect, and what its body does. Nothing here is a
// closed list of moods: Gemini (in the Action) and Chrome's on-device AI (on the pet page) invent new looks,
// and normalize() below makes whatever they return safe to draw.
export const SCREEN = "#14232b", EYE = "#e8fffb";
// Eyes are 3x3 pixel bitmaps (row by row); "pupil" is a white eye whose pupil can move. Custom 9-bit strings work too.
export const EYES = { wide: "pupil", dot: "000010000", big: "111111111", ring: "111101111", happy: "010101000",
  sleepy: "000000111", closed: "000111000", debug: "100010100", angry: "100110111", sad: "001011111",
  dizzy: "101010101", heart: "101111010", star: "010111010", squint: "000111111", up: "111101000",
  cry: "111111010", sus: "000110000", wink: "000111000" };  // wink: left eye closed, right eye a dot
const MIRRORED = new Set(["debug", "angry", "sad", "sus"]);  // drawn flipped for the right eye
// Mouths are 4x2 pixel bitmaps. Custom 8-bit strings work too.
export const MOUTHS = { none: "00000000", smile: "10010110", open: "01100110", flat: "11110000", frown: "01101001", tiny: "01100000", wide: "11111111",
  smirk: "00010110", zigzag: "10100101", tongue: "11110010" };
// fire/steam/bubbles rise, snow/rain/confetti fall, glitch scrambles the body, rainbow cycles its colour, ghost fades it.
export const EFFECTS = ["none", "zzz", "hearts", "confetti", "sweat", "stars", "sparks", "notes", "question", "exclaim", "coffee", "bug", "laptop", "rain",
  "fire", "steam", "bubbles", "snow", "tears", "idea", "anger", "glitch", "rainbow", "ghost"];
// follow: chase the cursor · shy: stay near but keep a distance · flee: run from it · hide: go to the edge
// pace/zoom: rush back and forth · rack: go check the servers · dance: jump · nap/stay: don't move · wander: stroll
// sprint/tiptoe/hop/float: follow fast, slowly, hopping, or hovering · orbit: circle around the cursor
// peek: hide at the edge and pop out · bounce: jump on the spot · shake: tremble · sit · teleport: blink around
export const ACTIONS = ["follow", "shy", "stay", "wander", "flee", "hide", "rack", "pace", "zoom", "dance", "nap",
  "sprint", "tiptoe", "hop", "float", "orbit", "peek", "bounce", "shake", "sit", "teleport"];
// When a behaviour fits: greet (visitor arrives), near/far (where the cursor is), idle (nobody moving),
// hover (being petted), click, fast (cursor shaken), any.
export const WHENS = ["greet", "near", "far", "idle", "hover", "click", "fast", "any"];

// The looks for the rule-based moods from react(). Also the fallback when no AI is around.
export const LOOKS = {
  happy: { label: "happy", color: "#5ec8c0", eyes: "happy", mouth: "smile", effect: "none", action: "follow" },
  sleepy: { label: "sleepy", color: "#9d8df1", eyes: "sleepy", mouth: "none", effect: "zzz", action: "nap" },
  focused: { label: "focused", color: "#6ea8fe", eyes: "wide", mouth: "none", effect: "laptop", action: "follow" },
  debugging: { label: "debugging", color: "#f4a261", eyes: "debug", mouth: "flat", effect: "bug", action: "rack" },
  panicking: { label: "panicking", color: "#ef6f6c", eyes: "wide", mouth: "open", effect: "sweat", action: "pace" },
  celebrating: { label: "celebrating", color: "#f6c945", eyes: "happy", mouth: "smile", effect: "confetti", action: "dance" },
  caffeinated: { label: "caffeinated", color: "#c08552", eyes: "wide", mouth: "flat", effect: "coffee", action: "pace" },
};

// Built-in behaviours so every situation has a few options even before Gemini adds its own.
export const DEFAULT_BEHAVIORS = [
  { when: "greet", label: "excited", say: "a visitor! hi hi hi!", color: "#ffd166", eyes: "star", mouth: "open", effect: "sparks", action: "follow" },
  { when: "near", label: "curious", say: "what are you pointing at?", color: "#6ea8fe", eyes: "wide", mouth: "tiny", effect: "question", action: "follow" },
  { when: "near", label: "shy", say: "you're standing very close...", color: "#ff9eb5", eyes: "dot", mouth: "tiny", effect: "none", action: "shy" },
  { when: "near", label: "playful", say: "catch me if you can!", color: "#7ee081", eyes: "happy", mouth: "open", effect: "sparks", action: "zoom" },
  { when: "near", label: "aloof", say: "i'm busy. (i'm not.)", color: "#8b95a7", eyes: "closed", mouth: "flat", effect: "none", action: "stay" },
  { when: "far", label: "lonely", say: "wait, come back!", color: "#7aa2f7", eyes: "sad", mouth: "frown", effect: "rain", action: "follow" },
  { when: "far", label: "independent", say: "fine. i'll patrol on my own.", color: "#c3e88d", eyes: "dot", mouth: "flat", effect: "none", action: "wander" },
  { when: "far", label: "inspecting", say: "these blinkenlights need me.", color: "#f4a261", eyes: "debug", mouth: "flat", effect: "bug", action: "rack" },
  { when: "idle", label: "napping", say: "zz... wake me if prod breaks.", color: "#9d8df1", eyes: "sleepy", mouth: "none", effect: "zzz", action: "nap" },
  { when: "idle", label: "bored", say: "so... quiet in here.", color: "#8b95a7", eyes: "closed", mouth: "flat", effect: "none", action: "wander" },
  { when: "idle", label: "humming", say: "la la la, uptime song...", color: "#b388ff", eyes: "happy", mouth: "tiny", effect: "notes", action: "wander" },
  { when: "hover", label: "loved", say: "pets accepted. uptime +1.", color: "#ff9eb5", eyes: "heart", mouth: "smile", effect: "hearts", action: "stay" },
  { when: "hover", label: "ticklish", say: "hehe, that tickles!", color: "#5ec8c0", eyes: "happy", mouth: "open", effect: "sparks", action: "dance" },
  { when: "hover", label: "grumpy", say: "no touching the antenna!", color: "#ef6f6c", eyes: "angry", mouth: "frown", effect: "none", action: "flee" },
  { when: "click", label: "partying", say: "merged! shipped! confetti!", color: "#f6c945", eyes: "happy", mouth: "smile", effect: "confetti", action: "dance" },
  { when: "click", label: "startled", say: "ah! you poked me!", color: "#ef6f6c", eyes: "big", mouth: "open", effect: "exclaim", action: "flee" },
  { when: "click", label: "booped", say: "boop received.", color: "#ffd166", eyes: "star", mouth: "smile", effect: "sparks", action: "stay" },
  { when: "fast", label: "dizzy", say: "too fast. i can see packets.", color: "#b388ff", eyes: "dizzy", mouth: "wide", effect: "stars", action: "stay" },
  { when: "fast", label: "panicking", say: "who pushed to prod?!", color: "#ef6f6c", eyes: "wide", mouth: "open", effect: "sweat", action: "pace" },
  { when: "any", label: "thinking", say: "hmm. is it dns? it's dns.", color: "#6ea8fe", eyes: "ring", mouth: "flat", effect: "question", action: "stay" },
  { when: "any", label: "caffeinated", say: "coffee in, yaml out.", color: "#c08552", eyes: "wide", mouth: "flat", effect: "coffee", action: "pace" },
  { when: "greet", label: "bashful", say: "oh! a guest. i wasn't ready.", color: "#ffb3c6", eyes: "sus", mouth: "tiny", effect: "sweat", action: "peek" },
  { when: "greet", label: "showoff", say: "watch this. i can fly.", color: "#8be9fd", eyes: "star", mouth: "smirk", effect: "sparks", action: "float", size: 1.2 },
  { when: "near", label: "clingy", say: "where you go, i go.", color: "#ff79c6", eyes: "heart", mouth: "smile", effect: "hearts", action: "sprint" },
  { when: "near", label: "orbiting", say: "you are my control plane.", color: "#50fa7b", eyes: "wide", mouth: "smile", effect: "none", action: "orbit" },
  { when: "near", label: "sneaky", say: "shh. i'm not following you.", color: "#6272a4", eyes: "sus", mouth: "smirk", effect: "none", action: "tiptoe", size: 0.8 },
  { when: "near", label: "bouncy", say: "boing! boing! boing!", color: "#f1fa8c", eyes: "happy", mouth: "open", effect: "none", action: "hop" },
  { when: "far", label: "sulking", say: "i didn't want attention anyway.", color: "#6272a4", eyes: "squint", mouth: "frown", effect: "tears", action: "sit" },
  { when: "far", label: "glitching", say: "s-s-segfault in my feelings", color: "#bd93f9", eyes: "dizzy", mouth: "zigzag", effect: "glitch", action: "teleport" },
  { when: "far", label: "daydreaming", say: "one day i'll run on bare metal...", color: "#8be9fd", eyes: "up", mouth: "tiny", effect: "bubbles", action: "float" },
  { when: "idle", label: "meditating", say: "ommm... five nines... ommm.", color: "#b8f2e6", eyes: "closed", mouth: "smile", effect: "none", action: "float", size: 0.9 },
  { when: "idle", label: "overheating", say: "who turned off the fans?", color: "#ff7043", eyes: "squint", mouth: "wide", effect: "fire", action: "shake" },
  { when: "idle", label: "frozen", say: "brr. the cold aisle is cold.", color: "#cfe8ff", eyes: "dot", mouth: "zigzag", effect: "snow", action: "shake" },
  { when: "idle", label: "invisible", say: "you can't see me. i'm a daemon.", color: "#e8fffb", eyes: "closed", mouth: "none", effect: "ghost", action: "wander" },
  { when: "hover", label: "melting", say: "aaah, right on the heat sink...", color: "#ffb86c", eyes: "squint", mouth: "tongue", effect: "steam", action: "sit" },
  { when: "hover", label: "proud", say: "yes. admire me.", color: "#f6c945", eyes: "wink", mouth: "smirk", effect: "sparks", action: "stay", size: 1.3 },
  { when: "click", label: "furious", say: "who approved that click?!", color: "#ff5555", eyes: "angry", mouth: "zigzag", effect: "anger", action: "bounce" },
  { when: "click", label: "inspired", say: "idea! let's rewrite it in rust.", color: "#f1fa8c", eyes: "star", mouth: "open", effect: "idea", action: "hop" },
  { when: "click", label: "vanishing", say: "poof. gone. try again.", color: "#bd93f9", eyes: "wink", mouth: "smirk", effect: "sparks", action: "teleport" },
  { when: "fast", label: "seasick", say: "please. stop. the. cursor.", color: "#a8e6a1", eyes: "dizzy", mouth: "zigzag", effect: "bubbles", action: "sit" },
  { when: "fast", label: "racing", say: "oh it's a race? it's a race!", color: "#ff79c6", eyes: "angry", mouth: "smirk", effect: "fire", action: "sprint" },
  { when: "any", label: "fabulous", say: "today i am every colour.", color: "#ff79c6", eyes: "star", mouth: "smile", effect: "rainbow", action: "dance" },
  { when: "any", label: "tiny", say: "i shrank. don't step on me.", color: "#50fa7b", eyes: "big", mouth: "tiny", effect: "none", action: "tiptoe", size: 0.6 },
  { when: "any", label: "mighty", say: "behold: horizontal scaling.", color: "#ffb86c", eyes: "angry", mouth: "smirk", effect: "none", action: "stay", size: 1.6 },
];

const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const hexOf = c => "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const lum = c => (Array.isArray(c) ? c : rgbOf(c)).reduce((s, v, i) => s + v * [0.299, 0.587, 0.114][i], 0);
export const shade = h => hexOf(rgbOf(h).map(v => v * 0.75));

// Anything an AI returns goes through here before it is drawn or shown on a public page:
// unknown values fall back to `base`, text is one bounded line, colours must be real hex and visible on the dark screen.
export function normalize(b, base = LOOKS.happy) {
  b = b && typeof b === "object" ? b : {};
  const text = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const num = (v, d, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || d));
  let color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color.toLowerCase() : base.color;
  if (lum(color) < 70) color = hexOf(rgbOf(color).map(v => v + (255 - v) * 0.45));  // too dark to see: lighten
  return {
    label: text(b.label, 18).toLowerCase().replace(/[^a-z0-9 '-]/g, "").trim() || base.label, say: text(b.say, 70), color,
    eyes: Object.hasOwn(EYES, b.eyes) || /^[01]{9}$/.test(b.eyes) ? b.eyes : base.eyes,
    mouth: Object.hasOwn(MOUTHS, b.mouth) || /^[01]{8}$/.test(b.mouth) ? b.mouth : base.mouth,
    effect: EFFECTS.includes(b.effect) ? b.effect : base.effect,
    action: ACTIONS.includes(b.action) ? b.action : base.action,
    when: WHENS.includes(b.when) ? b.when : "any",
    speed: num(b.speed, 1, 0.3, 1.8), secs: num(b.secs, 8, 3, 20), size: num(b.size, 1, 0.6, 1.6),
  };
}
export const eyeBits = (eyes, right) => {
  if (eyes === "wink" && right) return EYES.dot;
  const bits = EYES[eyes] ?? eyes;
  return right && MIRRORED.has(eyes) ? bits.match(/.{3}/g).map(r => [...r].reverse().join("")).join("") : bits;
};
export const mouthBits = mouth => MOUTHS[mouth] ?? mouth;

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

// ---------- the SVG (README bot) ----------
export function svg(s) {
  const L = normalize(s.look, LOOKS[s.mood] ?? LOOKS.happy);
  const B = L.color, S = shade(B), ink = lum(B) > 140 ? SCREEN : EYE;
  const r = (x, y, w, h, c, cls = "") => `<rect x="${x * 6}" y="${y * 6}" width="${w * 6}" height="${h * 6}" fill="${c}"${cls ? ` class="${cls}"` : ""}/>`;
  const bitmap = (bits, w, x, y, c) => [...bits].map((v, i) => (v === "1" ? r(x + (i % w), y + Math.floor(i / w), 1, 1, c) : "")).join("");
  const eye = (ex, right) => {
    const bits = eyeBits(L.eyes, right);
    if (bits !== "pupil") return bitmap(bits, 3, ex, 2, EYE);
    return r(ex, 2, 3, 3, EYE) + r(ex + 1, 3, 1, 1, SCREEN, L.effect === "sweat" ? "spin" : L.effect === "coffee" ? "jit" : "");
  };
  const float = (ch, color) => [0, 1, 2].map(k => `<text class="z" style="animation-delay:${k}s" x="${84 + k * 10}" y="-4" fill="${color}" font-size="16">${ch}</text>`).join("");
  const stars = r(-2, -4, 1, 1, "#ffd166", "star") + r(13, -4, 1, 1, "#ffd166", "star s2");
  const fall = colors => [...Array(14)].map((_, k) => `<rect class="conf" style="animation-delay:${(k % 7) * .2}s" x="${(k * 37) % 120 - 30}" y="-40" width="6" height="6" fill="${colors[k % colors.length]}"/>`).join("");
  const extras = {
    none: "", zzz: float("z", EYE), hearts: float("♥", "#ff9eb5"), notes: float("♪", "#b388ff"),
    question: float("?", "#ffd166"), exclaim: float("!", "#ffd166"),
    confetti: fall(["#ffd166", "#ff9eb5", "#7aa2f7", "#3ddc97"]), rain: fall(["#7aa2f7"]),
    sweat: r(12.5, 1, 1, 1, "#7aa2f7", "drop") + stars, stars, sparks: stars,
    coffee: r(13, 5, 2, 2, "#c69c6d") + r(15, 5.5, .5, 1, "#c69c6d"),
    laptop: r(13, 7, 3, 2, "#7aa2f7"),
    bug: `<g class="bug">${r(17, 11, 2, 1, "#ff6b6b")}${r(17, 10.5, .5, .5, "#ff6b6b")}</g>`,
    fire: float("^", "#ff9a3c"), steam: float("~", EYE), bubbles: float("o", "#8be9fd"), idea: float("*", "#ffd166"), anger: float("#", "#ff5555"),
    snow: fall([EYE]), tears: r(3, 5, 1, 1, "#7aa2f7", "drop") + r(8, 5, 1, 1, "#7aa2f7", "drop"),
  }[L.effect] ?? "";  // glitch, rainbow and ghost change the body itself (classes below)
  const still = ["stay", "nap", "dance", "hide", "peek", "bounce", "shake", "sit", "teleport"].includes(L.action);
  const fast = ["pace", "zoom", "flee", "sprint"].includes(L.action), jumps = ["dance", "bounce", "hop"].includes(L.action);
  const walk = still ? "none" : `walk ${fast ? 2.4 : L.action === "tiptoe" ? 12 : 6}s ease-in-out infinite alternate`;
  const bodyFx = [L.effect === "rainbow" ? "hue 3s linear infinite" : "", L.effect === "glitch" || L.action === "shake" ? "jit .15s steps(2) infinite" : ""].filter(Boolean);
  const legs = L.action === "sit" ? "" : r(2, 10, 2, 2, S) + r(8, 10, 2, 2, S);
  const armY = L.action === "dance" ? 2 : 5;
  const hello = `hi there! ${greet(s.hour)}`;
  const bubbleW = Math.max(hello.length, s.says.length) * 8.6 + 28;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="190" viewBox="0 0 720 190" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" shape-rendering="crispEdges">
<style>
.bot{animation:${walk}}.body{animation:${["bob .5s steps(2) infinite", jumps ? "jump .8s ease-out infinite" : "", ...bodyFx].filter(Boolean).join(",")}${L.effect === "ghost" ? ";opacity:.45" : ""}}
@keyframes hue{to{filter:hue-rotate(360deg)}}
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
  ${[0, 1, 2, 3, 4].map(k => `<rect x="6" y="${8 + k * 24}" width="66" height="16" fill="#3b4456"/><rect class="led l${(k % 3) + 1}" x="12" y="${14 + k * 24}" width="6" height="4" fill="${L.effect === "bug" ? "#ffd166" : "#3ddc97"}"/><rect class="led l${((k + 1) % 3) + 1}" x="22" y="${14 + k * 24}" width="6" height="4" fill="#3ddc97"/>`).join("")}
</g>
<g class="bot"><g transform="translate(${30 + 36 * (1 - L.size)},${90 + 72 * (1 - L.size)}) scale(${L.size})"><g class="body">
  ${r(5, -2, 2, 2, S)}${r(4, -3, 4, 1, "#ff6b6b", "ant")}
  ${r(0, 0, 12, 10, B)}${r(11, 0, 1, 10, S)}${r(1, 1, 10, 5, SCREEN)}
  <g class="blink">${eye(2, false)}${eye(7, true)}</g>${bitmap(mouthBits(L.mouth), 4, 4, 7, ink)}
  ${r(-1, armY, 1, 3, S)}${r(12, armY, 1, 3, S)}${legs}
  ${extras}
</g></g></g>
<g transform="translate(14,14)">
  <rect width="${bubbleW}" height="34" rx="8" fill="#1e2430" stroke="${B}" stroke-width="2" shape-rendering="auto"/>
  <text class="m1" x="14" y="22" font-size="14" fill="#e6edf3">${esc(hello)}</text>
  <text class="m2" x="14" y="22" font-size="14" fill="#e6edf3">${esc(s.says)}</text>
</g>
<text x="14" y="184" font-size="12" fill="#8b95a7">feeling: ${esc(L.label)} · open PRs: ${s.prs} · bugs: ${s.bugs} · last: ${esc(s.last)} · click me to play</text>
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
