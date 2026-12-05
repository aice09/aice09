"""Regenerate README.md: live GitHub activity + an AI-picked bot mood and motd.

Runs from .github/workflows/readme.yml. Uses GitHub Models with the workflow's
GITHUB_TOKEN; if that fails for any reason it falls back to a local joke list.
"""
import json
import os
import random
import re
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone

USER = "aice09"
TOKEN = os.environ.get("GITHUB_TOKEN", "")
MANILA = timezone(timedelta(hours=8))
NOW = datetime.now(MANILA)

FACES = {  # mood -> (head, arms) of the ASCII bot
    "happy":       ("[^_^]", "/|___|\\"),
    "sleepy":      ("[-_-]", " |___| zZ"),
    "focused":     ("[o_o]", "/|___|\\"),
    "debugging":   ("[>_<]", "\\|___|/"),
    "panicking":   ("[O_O]", "\\|___|/ !!"),
    "celebrating": ("\\[^o^]/", " |___|"),
    "caffeinated": ("[@_@]", "/|___|\\ c[_]"),
}
VERBS = {"PushEvent": "pushing to", "PullRequestEvent": "opening PRs on", "IssuesEvent": "triaging",
         "IssueCommentEvent": "commenting on", "CreateEvent": "creating stuff in", "ReleaseEvent": "shipping",
         "WatchEvent": "starring", "ForkEvent": "forking", "PullRequestReviewEvent": "reviewing"}
FALLBACK = [
    ("caffeinated", "coffee in, YAML out.", "i restarted the pod. i am the pod now."),
    ("debugging", "it's always DNS. even when it isn't, it's DNS.", "found the bug. it was me. again."),
    ("happy", "all pods Running. touch nothing.", "green CI. screenshot it before it changes."),
    ("focused", "reading the RFC so you don't have to.", "page 47 of the spec. send snacks."),
    ("sleepy", "uptime is a lifestyle, sleep is optional.", "the cluster sleeps when i sleep. we don't sleep."),
    ("celebrating", "merged. shipped. nobody touch prod.", "another PR upstream. open source wins again."),
    ("panicking", "who ran rm -rf? oh. me. backups, assemble.", "etcd backup exists. etcd backup exists. ok."),
]


def gh(path):
    req = urllib.request.Request(f"https://api.github.com/{path}",
                                 headers={"Accept": "application/vnd.github+json"})
    if TOKEN:
        req.add_header("Authorization", f"Bearer {TOKEN}")
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def ago(iso):
    mins = int((datetime.now(timezone.utc) - datetime.fromisoformat(iso.replace("Z", "+00:00"))).total_seconds() // 60)
    if mins < 60:
        return f"{mins}m ago"
    return f"{mins // 60}h ago" if mins < 1440 else f"{mins // 1440}d ago"


def clean(s, limit=70):
    # AI text lands in a public README: one line, no markdown/HTML tricks, bounded length
    s = re.sub(r"[`<>\[\]|\r\n]+", " ", str(s)).strip()
    return s[:limit]


def ask_ai(context):
    prompt = (
        "You are a tiny pixel robot living in the GitHub profile of Carl, a Filipino homelabber, "
        "researcher and open-source contributor. Given the context, pick your mood and write two short, "
        "witty, nerdy lines (homelab, Kubernetes, open source, research humor; kind, never mean). "
        f"Moods allowed: {', '.join(FACES)}. Reply with JSON only: "
        '{"mood": "...", "motd": "<= 60 chars", "says": "<= 60 chars"}\n\nContext: ' + context
    )
    body = json.dumps({"model": "openai/gpt-4o-mini", "temperature": 1.0,
                       "messages": [{"role": "user", "content": prompt}]}).encode()
    req = urllib.request.Request("https://models.github.ai/inference/chat/completions", data=body, headers={
        "Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json",
        "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read().decode()
            print("AI raw:", r.status, r.geturl(), r.headers.get("Content-Type"), raw[:300])
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read()[:300]!r}")
    text = json.loads(raw)["choices"][0]["message"]["content"]
    data = json.loads(text[text.index("{"):text.rindex("}") + 1])
    assert data["mood"] in FACES, data["mood"]
    return data["mood"], clean(data["motd"]), clean(data["says"])


def main():
    user = gh(f"users/{USER}")
    events = [e for e in gh(f"users/{USER}/events/public?per_page=50") if e["repo"]["name"] != f"{USER}/{USER}" and e["type"] != "DeleteEvent"]
    last = events[0] if events else None
    doing = (f"{VERBS.get(last['type'], 'tinkering with')} {last['repo']['name']} ({ago(last['created_at'])})"
             if last else "touching grass (rare event)")
    pushes = sum(1 for e in events if e["type"] == "PushEvent")
    days = (NOW - datetime.fromisoformat(user["created_at"].replace("Z", "+00:00"))).days

    context = f"Manila time {NOW:%A %H:%M}. Latest activity: {doing}. Pushes in recent activity: {pushes}."
    try:
        mood, motd, says = ask_ai(context)
        brain = "gpt-4o-mini via GitHub Models"
    except Exception as e:  # any API/parse problem -> local jokes, README still updates
        print("AI fallback:", e)
        mood, motd, says = random.choice(FALLBACK)
        brain = "offline joke stash (AI was napping)"
    head, arms = FACES[mood]

    readme = f"""```console
carl@homelab:~$ whoami
carl angelo nievarez  ·  🇵🇭 philippines  ·  @MicrochipTech
homelabber · tech researcher · open-source contributor · professional YAML whisperer
currently: {doing}

carl@homelab:~$ cat ~/.motd
{motd}

carl@homelab:~$ bot --status
   {head:<13} mood : {mood}
  {arms:<14} says : "{says}"
   d   b         brain: {brain}

carl@homelab:~$ cat ~/about.txt
- i love homelabbing. my electricity bill and i are no longer on speaking terms.
- passionate about tech + research. i read docs for fun. yes, on purpose.
- open source is home: use it, break it, fix it, send the fix upstream.
- see a "good first issue"? i'm probably already reading it.

carl@homelab:~$ kubectl get lab
NAME          STATUS              NOTES
argocd        Synced              git push is my deploy button
prometheus    Watching            sees everything, judges silently
grafana       Pretty              dashboards nobody asked for
keycloak      Guarding            single sign-on, single point of drama
etcd-backup   Nightly             because i learned the hard way
usb-nics      It's complicated    work at 10 Mb/s, sulk at 100

carl@homelab:~$ ls ~/daily-drivers
rust/  go/  typescript/  python/  powershell/  kubernetes/  helm/
argocd/  prometheus/  grafana/  cloudflare/  claude-code/  coffee/

carl@homelab:~$ uptime
up {days:,} days on github · {user['public_repos']} public repos · 0 regrets (approx.)
```

<sub>this README rewrites itself every few hours. last refresh: {NOW:%Y-%m-%d %H:%M} Manila time.</sub>
"""
    with open("README.md", "w", encoding="utf-8") as f:
        f.write(readme)
    print(readme)


if __name__ == "__main__":
    assert clean("a`b<c>\n[d]|e") == "a b c d e"  # self-check: sanitizer strips markdown/HTML
    main()
