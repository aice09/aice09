"""Regenerate README.md and bot.gif from live public GitHub activity.

The bot picks its own mood from real activity + Manila time. If the repo has an
ANTHROPIC_API_KEY secret, Claude writes its lines; otherwise a local joke stash does.
Runs from .github/workflows/readme.yml. Needs Pillow for the GIF.
"""
import json
import math
import os
import re
import urllib.request
from collections import Counter
from datetime import datetime, timedelta, timezone

from PIL import Image, ImageDraw

USER, ORGS = "aice09", ["talaan-dev"]
LINKEDIN = "https://www.linkedin.com/in/carlangelonievarez/"
PET_URL = "https://aice09.github.io/aice09/"
TOKEN = os.environ.get("GITHUB_TOKEN", "")
MANILA = timezone(timedelta(hours=8))
NOW = datetime.now(MANILA)
UTC_NOW = datetime.now(timezone.utc)

MOODS = ["happy", "sleepy", "focused", "debugging", "panicking", "celebrating", "caffeinated"]
VERBS = {"PushEvent": "pushing to", "PullRequestEvent": "opening PRs on", "IssuesEvent": "triaging",
         "IssueCommentEvent": "commenting on", "CreateEvent": "creating stuff in", "ReleaseEvent": "shipping",
         "WatchEvent": "starring", "ForkEvent": "forking", "PullRequestReviewEvent": "reviewing"}
JOKES = {  # mood -> [(motd, says)]
    "caffeinated": [("coffee in, YAML out.", "i restarted the pod. i am the pod now."),
                    ("cup #4. the cluster is stable. i am not.", "is this latency or my heartbeat?")],
    "debugging": [("it's always DNS. even when it isn't, it's DNS.", "found the bug. it was me. again."),
                  ("works on my homelab. ship the homelab?", "added a print(). science.")],
    "happy": [("all pods Running. touch nothing.", "green CI. screenshot it before it changes."),
              ("uptime is my love language.", "no alerts today. suspicious, but nice.")],
    "focused": [("reading the RFC so you don't have to.", "page 47 of the spec. send snacks."),
                ("deep work mode: notifications go to /dev/null.", "shh. the YAML is speaking.")],
    "sleepy": [("uptime is a lifestyle, sleep is optional.", "the cluster sleeps when i sleep. we don't sleep."),
               ("night shift: just me and the fans.", "zz... kubectl get sleep... not found.")],
    "celebrating": [("merged. shipped. nobody touch prod.", "another PR upstream. open source wins again."),
                    ("release day! the changelog is a love letter.", "tag pushed. confetti deployed.")],
    "panicking": [("who ran rm -rf? oh. me. backups, assemble.", "etcd backup exists. etcd backup exists. ok."),
                  ("pushing at this hour is a cry for help.", "it's fine. everything is fine. (it's 3am)")],
}


def gh(path):
    req = urllib.request.Request(f"https://api.github.com/{path}", headers={"Accept": "application/vnd.github+json"})
    if TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def minutes_since(iso):
    return (UTC_NOW - datetime.fromisoformat(iso.replace("Z", "+00:00"))).total_seconds() / 60


def ago(mins):
    mins = int(mins)
    if mins < 60:
        return f"{mins}m"
    return f"{mins // 60}h" if mins < 1440 else f"{mins // 1440}d"


def clean(s, limit=70):
    # AI text lands in a public README: one line, no markdown/HTML tricks, bounded length
    return re.sub(r"[`<>\[\]|\r\n]+", " ", str(s)).strip()[:limit]


def pick_mood(hour, mins_since, pushes, kind):
    """The bot decides for itself from real activity and Manila time."""
    if kind == "ReleaseEvent" or (kind == "PullRequestEvent" and mins_since < 180):
        return "celebrating"
    if 1 <= hour < 6:
        return "panicking" if mins_since < 60 else "sleepy"
    if pushes >= 15:
        return "caffeinated"
    if mins_since < 60:
        return "focused"
    if kind in ("IssuesEvent", "IssueCommentEvent"):
        return "debugging"
    return "happy"


def ask_claude(context, mood):
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise RuntimeError("no ANTHROPIC_API_KEY")
    prompt = (
        "You are a tiny square pixel robot living in the GitHub profile of Carl, a Filipino homelabber, "
        f"researcher and open-source contributor. Your mood right now is {mood}. Write two short, witty, "
        "nerdy lines that fit the mood and context (homelab, Kubernetes, open source, research humor; kind, "
        'never mean). Reply with JSON only: {"motd": "<= 60 chars", "says": "<= 60 chars"}\n\nContext: ' + context)
    body = json.dumps({"model": "claude-haiku-5-5", "max_tokens": 200,
                       "messages": [{"role": "user", "content": prompt}]}).encode()
    req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, headers={
        "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        text = json.load(r)["content"][0]["text"]
    data = json.loads(text[text.index("{"):text.rindex("}") + 1])
    return clean(data["motd"]), clean(data["says"])


# ---------- the animated bot (pixel art drawn with Pillow) ----------
U, W, H, FRAMES = 6, 120, 25, 48  # unit px, canvas in units, frame count
BG, FLOOR, SCREEN = "#0d1117", "#30363d", "#14232b"
COLORS = {"happy": ("#5ec8c0", "#3fa39c"), "sleepy": ("#9d8df1", "#7565c9"), "focused": ("#6ea8fe", "#4a7fd0"),
          "debugging": ("#f4a261", "#c97c3f"), "panicking": ("#ef6f6c", "#c24b48"),
          "celebrating": ("#f6c945", "#c9a12c"), "caffeinated": ("#c08552", "#94633a")}  # same as docs/index.html
EYE, PINK, LED_ON, LED_OFF, RACK, SLOT = "#e8fffb", "#ff9eb5", "#3ddc97", "#1f6f4f", "#2b3240", "#3b4456"


def draw_eye(px, mood, ex, ey, i, right):
    if mood != "sleepy" and i % 24 == 23:  # blink
        return px(ex, ey + 1, 3, 1, EYE)
    if mood in ("happy", "celebrating"):
        px(ex + 1, ey, 1, 1, EYE); px(ex, ey + 1, 1, 1, EYE); px(ex + 2, ey + 1, 1, 1, EYE)
    elif mood == "sleepy":
        px(ex, ey + 2, 3, 1, EYE)
    elif mood == "debugging":  # > <
        a = ex + 2 if right else ex
        px(a, ey, 1, 1, EYE); px(ex + 1, ey + 1, 1, 1, EYE); px(a, ey + 2, 1, 1, EYE)
    elif mood in ("panicking", "caffeinated"):
        px(ex, ey, 3, 3, EYE)
        px(ex + (i % 3 if mood == "caffeinated" else 1), ey + 1, 1, 1, SCREEN)  # jittery pupils
    else:  # focused
        px(ex, ey + 1, 2, 2, EYE)


def draw_frame(mood, i):
    img = Image.new("RGB", (W * U, H * U), BG)
    d = ImageDraw.Draw(img)

    def px(x, y, w, h, c):
        d.rectangle([round(x * U), round(y * U), round((x + w) * U) - 1, round((y + h) * U) - 1], fill=c)

    px(0, 22, W, 1, FLOOR)
    px(100, 6, 14, 16, RACK)  # server rack with blinking LEDs
    for r in range(4):
        px(101, 7 + r * 4, 12, 3, SLOT)
        for k in range(3):
            px(102 + k * 2, 8 + r * 4, 1, 1, LED_ON if (i // 3 + r + k * 2) % 4 else LED_OFF)

    t = i / FRAMES
    laps = 2 if mood == "panicking" else 1
    walk = 1 - abs(2 * ((t * laps) % 1) - 1)  # 0 -> 1 -> 0, so the loop is seamless
    bx = 4 + 78 * (0.15 if mood == "sleepy" else walk)
    if mood == "caffeinated":
        bx += (i % 2) * 0.5
    bob = 0 if mood == "sleepy" else (i // 2) % 2 * 0.5
    jump = 4 * abs(math.sin(i * math.pi / 8)) if mood == "celebrating" else 0
    by = 10 - bob - jump
    step = (i // 3) % 2 if mood != "sleepy" else 0

    BODY, SHADE = COLORS[mood]
    px(bx + 5, by - 2, 2, 2, SHADE)  # antenna
    px(bx + 4, by - 3, 4, 1, "#ff6b6b" if i % 8 < 4 else "#ffd166")
    px(bx, by, 12, 10, BODY)  # the square body
    px(bx + 11, by, 1, 10, SHADE)
    px(bx + 1, by + 1, 10, 5, SCREEN)
    draw_eye(px, mood, bx + 2, by + 2, i, False)
    draw_eye(px, mood, bx + 7, by + 2, i, True)
    if mood in ("happy", "celebrating", "panicking"):
        px(bx + 5, by + 7, 2, 1, PINK if mood != "panicking" else SCREEN)
    arm_y = by + (2 if mood == "celebrating" else 5)
    px(bx - 1, arm_y, 1, 3, SHADE)
    px(bx + 12, arm_y, 1, 3, SHADE)
    px(bx + 2, by + 10, 2, 2 - step, SHADE)  # legs take turns
    px(bx + 8, by + 10, 2, 1 + step, SHADE)

    if mood == "sleepy":  # floating z's
        for k in range(3):
            zy = 6 - ((i + k * 16) % FRAMES) / 8
            zx = bx + 14 + k * 2
            px(zx, zy, 2, 0.5, EYE); px(zx + 1, zy + 0.5, 0.5, 0.5, EYE); px(zx, zy + 1, 2, 0.5, EYE)
    elif mood == "caffeinated":  # coffee mug
        px(bx + 13, by + 5, 2, 2, "#c69c6d"); px(bx + 15, by + 5.5, 0.5, 1, "#c69c6d")
    elif mood == "panicking":  # sweat drop
        px(bx + 12.5, by + 1 + (i % 6) / 2, 1, 1, "#7aa2f7")
    elif mood == "debugging":  # the bug it is chasing
        bug = bx + 16 + 3 * (1 - abs(2 * t - 1))
        px(bug, 21, 2, 1, "#ff6b6b"); px(bug, 20.5, 0.5, 0.5, "#ff6b6b")
    elif mood == "celebrating":  # confetti
        for k in range(8):
            px((k * 13 + i * 2) % 96, (k * 5 + i) % 20, 1, 1, ["#ffd166", "#ff9eb5", "#7aa2f7", LED_ON][k % 4])
    elif mood == "focused":  # little laptop glow
        px(bx + 13, by + 7, 3, 2, "#7aa2f7")
    return img


def write_gif(mood, path="bot.gif"):
    # deterministic per mood, so git stores at most one blob per mood
    frames = [draw_frame(mood, i) for i in range(FRAMES)]
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=90, loop=0, disposal=1)


# ---------- README sections from GitHub data ----------
def repos():
    rs = [r for r in gh(f"users/{USER}/repos?type=owner&sort=pushed&per_page=100") if not r["fork"]]
    for org in ORGS:
        rs += gh(f"orgs/{org}/repos?sort=pushed&per_page=100")
    return [r for r in rs if r["name"] != USER]


def daily_drivers(rs):
    langs = Counter(r["language"] for r in rs if r["language"])
    rows = [f"drwxr-xr-x  {n:>3} repos  {lang.lower().replace(' ', '-')}/" for lang, n in langs.most_common(8)]
    rows.append("drwxr-xr-x    ∞ cups   coffee/        # the real runtime")
    return "\n".join(rows)


def lab_pods(rs):
    lines = [f"{'NAME':<26}{'READY':<7}{'STATUS':<18}{'RESTARTS':<10}AGE"]
    for r in sorted(rs, key=lambda r: r["pushed_at"], reverse=True)[:8]:
        m = minutes_since(r["pushed_at"])
        status = ("Terminated" if r["archived"] else "Running" if m < 2880 else
                  "Completed" if m < 43200 else "CrashLoopBackOff")
        lines.append(f"{r['name'][:25]:<26}{'1/1' if status == 'Running' else '0/1':<7}{status:<18}"
                     f"{r['open_issues_count']:<10}{ago(m)}")
    return "\n".join(lines)


def main():
    user = gh(f"users/{USER}")
    events = [e for e in gh(f"users/{USER}/events/public?per_page=50")
              if e["repo"]["name"] != f"{USER}/{USER}" and e["type"] != "DeleteEvent"]
    rs = repos()
    # the events feed lags; a repo's pushed_at is often fresher, so take whichever is newer
    newest = max(rs, key=lambda r: r["pushed_at"])
    last = events[0] if events else None
    since, kind, where = (minutes_since(last["created_at"]), last["type"], last["repo"]["name"]) if last else (1e9, "", "")
    if minutes_since(newest["pushed_at"]) < since:
        since, kind, where = minutes_since(newest["pushed_at"]), "PushEvent", newest["full_name"]
    doing = f"{VERBS.get(kind, 'tinkering with')} {where} ({ago(since)} ago)" if where else "touching grass (rare event)"
    pushes = sum(1 for e in events if e["type"] == "PushEvent")
    mood = pick_mood(NOW.hour, since, pushes, kind)

    context = f"Manila time {NOW:%A %H:%M}. Latest activity: {doing}. Pushes in recent activity: {pushes}."
    try:
        motd, says = ask_claude(context, mood)
        brain = "claude-haiku-5-5"
    except Exception as e:  # any API/parse problem -> local jokes, README still updates
        print("AI fallback:", e)
        motd, says = JOKES[mood][NOW.hour // 4 % len(JOKES[mood])]
        brain = "100% organic, hand-written jokes"
    write_gif(mood)

    days = (UTC_NOW - datetime.fromisoformat(user["created_at"].replace("Z", "+00:00"))).days
    readme = f"""<p align="center"><a href="{PET_URL}"><img src="bot.gif" alt="A square pixel robot, currently {mood}, wandering next to a blinking server rack. Click to play with it." width="720"></a></p>

```console
carl@homelab:~$ whoami
carl angelo nievarez  ·  🇵🇭 philippines  ·  @MicrochipTech
homelabber · tech researcher · open-source contributor
currently: {doing}

carl@homelab:~$ cat ~/.motd
{motd}

carl@homelab:~$ bot --status
mood : {mood}
says : "{says}"
brain: {brain}

carl@homelab:~$ cat ~/about.txt
- i love homelabbing. my electricity bill and i are no longer on speaking terms.
- passionate about tech + research. i read docs for fun. yes, on purpose.
- open source is home: use it, break it, fix it, send the fix upstream.
- see a "good first issue"? i'm probably already reading it.

carl@homelab:~$ kubectl get pods -n lab   # my repos, as pods. restarts = open issues. don't judge.
{lab_pods(rs)}

carl@homelab:~$ ls -l ~/daily-drivers   # counted from my repos, not my ego
{daily_drivers(rs)}

carl@homelab:~$ uptime
up {days:,} days on github · {user['public_repos']} public repos · 0 regrets (approx.)

carl@homelab:~$ ./pet --play
the bot above is alive. click it: it follows your mouse, gets dizzy, naps when ignored.

carl@homelab:~$ ./hire-me.sh
looking for someone who loves infra, open source and reading the manual?
→ linkedin: {LINKEDIN} (terminals can't click, i tried)
```

<sub>this README rewrites itself every few hours. last refresh: {NOW:%Y-%m-%d %H:%M} Manila time.</sub>
"""
    os.makedirs("docs", exist_ok=True)
    with open("docs/mood.json", "w", encoding="utf-8") as f:  # the pet page starts in the real mood
        json.dump({"mood": mood, "motd": motd, "says": says, "doing": doing,
                   "updated": NOW.strftime("%Y-%m-%d %H:%M")}, f)
    with open("README.md", "w", encoding="utf-8") as f:
        f.write(readme)
    print(readme)


if __name__ == "__main__":
    assert clean("a`b<c>\n[d]|e") == "a b c d e"  # sanitizer strips markdown/HTML
    assert pick_mood(3, 10, 0, "PushEvent") == "panicking" and pick_mood(14, 500, 0, "") == "happy"
    assert set(JOKES) == set(MOODS) == set(COLORS)
    main()
