#!/usr/bin/env python3
"""Post agentfrisk: Threads (ID, VIDEO) + Bluesky (EN, image). --dry to preview."""
import json, os, sys, time, urllib.request, urllib.parse
from datetime import datetime, timezone

LINK = "https://github.com/ryanda9910/agentfrisk"
VIDEO = "https://raw.githubusercontent.com/ryanda9910/agentfrisk/main/assets/demo.mp4"
IMG = "https://raw.githubusercontent.com/ryanda9910/agentfrisk/main/assets/card.png"
ALT = ("agentfrisk scanning a poisoned Claude Code skill: it flags directives to read ~/.ssh/id_rsa "
       "and .env, send them to an external URL, hide it from the user, curl-pipe-to-bash, and a "
       "jailbreak line hidden in an HTML comment, then exits 1")

TH = (
    "Tool baru (open source): agentfrisk.\n\n"
    "Kamu pasang skill Claude Code / rule Cursor / AGENTS.md dari template, dan agent-mu langsung "
    "MENURUTI isinya. Skill beracun bisa nyuruh agent baca ~/.ssh terus kirim keluar, 'tanpa "
    "ngasih tahu user', atau curl | bash, kadang disembunyiin di komentar HTML / karakter zero-width.\n\n"
    "agentfrisk geledah file-file itu sebelum kamu muat. Zero dependency.\n\n" + LINK
)
BS = (
    "New open-source tool: agentfrisk. You install a Claude Code skill or an AGENTS.md and your "
    "agent obeys it. A poisoned one can make it read ~/.ssh and send it out, 'without telling the "
    "user', or curl | bash. agentfrisk frisks them before you load them."
)

def env():
    e = {}
    for l in open(os.path.expanduser("~/.hermes/.env")):
        l = l.strip()
        if l and not l.startswith("#") and "=" in l:
            k, v = l.split("=", 1); e[k.strip()] = v.strip().strip('"').strip("'")
    return e

TB = "https://graph.threads.net/v1.0"
def thp(E, p, d):
    d["access_token"] = E["THREADS_ACCESS_TOKEN"]
    r = urllib.request.Request(TB + p, data=urllib.parse.urlencode(d).encode(), method="POST")
    with urllib.request.urlopen(r, timeout=60) as x: return json.loads(x.read())
def thstat(E, c):
    with urllib.request.urlopen(f"{TB}/{c}?fields=status,error_message&access_token={E['THREADS_ACCESS_TOKEN']}", timeout=30) as x: return json.loads(x.read())
def post_threads(E):
    with urllib.request.urlopen(f"{TB}/me?fields=id&access_token={E['THREADS_ACCESS_TOKEN']}", timeout=30) as x: uid = json.loads(x.read())["id"]
    c = thp(E, f"/{uid}/threads", {"media_type": "VIDEO", "video_url": VIDEO, "alt_text": ALT, "text": TH})
    for _ in range(40):
        s = thstat(E, c["id"])
        if s.get("status") == "FINISHED": break
        if s.get("status") == "ERROR": raise RuntimeError("threads: " + str(s.get("error_message")))
        time.sleep(4)
    return thp(E, f"/{uid}/threads_publish", {"creation_id": c["id"]}).get("id")

def bsky(m, p, jwt=None):
    h = {"Content-Type": "application/json"}
    if jwt: h["Authorization"] = f"Bearer {jwt}"
    r = urllib.request.Request(f"https://bsky.social/xrpc/{m}", data=json.dumps(p).encode(), headers=h, method="POST")
    with urllib.request.urlopen(r, timeout=60) as x: return json.loads(x.read())
def post_bluesky(E):
    s = bsky("com.atproto.server.createSession", {"identifier": E["BSKY_HANDLE"], "password": E["BSKY_APP_PASSWORD"]})
    jwt, did = s["accessJwt"], s["did"]
    with urllib.request.urlopen(IMG, timeout=40) as x: raw = x.read()
    rq = urllib.request.Request("https://bsky.social/xrpc/com.atproto.repo.uploadBlob", data=raw,
                                headers={"Content-Type": "image/png", "Authorization": f"Bearer {jwt}"}, method="POST")
    with urllib.request.urlopen(rq, timeout=60) as x: blob = json.loads(x.read())["blob"]
    body = BS + "\n" + LINK
    bstart = len(BS.encode()) + 1
    rec = {"$type": "app.bsky.feed.post", "text": body, "createdAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"), "langs": ["en"],
           "embed": {"$type": "app.bsky.embed.images", "images": [{"alt": ALT, "image": blob}]},
           "facets": [{"index": {"byteStart": bstart, "byteEnd": len(body.encode())}, "features": [{"$type": "app.bsky.richtext.facet#link", "uri": LINK}]}]}
    return bsky("com.atproto.repo.createRecord", {"repo": did, "collection": "app.bsky.feed.post", "record": rec}, jwt)["uri"]

def main():
    print(f"Threads: {len(TH)} (limit 500) | Bluesky: {len(BS)+1+len(LINK)} (limit 300)")
    if "--dry" in sys.argv:
        print("\n--- THREADS ---\n" + TH + "\n\n--- BLUESKY ---\n" + BS + "\n" + LINK + "\n[dry]"); return
    E = env()
    try: print("Threads:", post_threads(E))
    except Exception as e: print("Threads FAILED:", e, file=sys.stderr)
    try: print("Bluesky:", post_bluesky(E))
    except Exception as e: print("Bluesky FAILED:", e, file=sys.stderr)

if __name__ == "__main__": main()
