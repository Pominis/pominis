# Word times for the sound: [{"w": word, "s": start s, "e": end s}, ...] read from the voice's WebVTT
# (assets/voice.vtt, written by OpenFilm's speech-to-text: a timestamp tag before each word, `<00:00:01.200>word `),
# or from assets/words.json in that same list form. Each word ends where the next one starts, or at its cue's end.
import json
import os
import re

_T = r"(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{3})"


def _sec(m, i=0):
    h, mi, s, ms = m.group(1 + i), m.group(2 + i), m.group(3 + i), m.group(4 + i)
    return int(h or 0) * 3600 + int(mi) * 60 + int(s) + int(ms) / 1000


def from_vtt(path):
    text = open(path, encoding="utf-8-sig").read().replace("\r\n", "\n")
    out = []
    for block in re.split(r"\n\s*\n", text):
        lines = block.strip().split("\n")
        k = next((i for i, l in enumerate(lines) if "-->" in l), None)
        if k is None:
            continue
        m = re.match(_T + r"\s*-->\s*" + _T, lines[k].strip())
        if not m:
            continue
        a, b = _sec(m), _sec(m, 4)
        payload = " ".join(lines[k + 1:])
        parts = re.split(r"<" + _T + r">", payload)
        # parts: [before, h, m, s, ms, word, h, m, s, ms, word, ...]
        items = []
        if parts[0].strip():
            items.append([a, parts[0]])
        for i in range(1, len(parts), 5):
            t = int(parts[i] or 0) * 3600 + int(parts[i + 1]) * 60 + int(parts[i + 2]) + int(parts[i + 3]) / 1000
            items.append([t, parts[i + 4]])
        for j, (t, raw) in enumerate(items):
            w = re.sub(r"<[^>]*>", "", raw).strip()
            if not w:
                continue
            e = items[j + 1][0] if j + 1 < len(items) else b
            out.append({"w": w, "s": round(t, 3), "e": round(max(t, e), 3)})
    return out


def load(root):
    """The voice's words, from assets/voice.vtt or assets/words.json under the project folder `root`."""
    for name in ("voice.vtt", "words.json"):
        p = os.path.join(root, "assets", name)
        if os.path.exists(p):
            return from_vtt(p) if name.endswith(".vtt") else json.load(open(p, encoding="utf-8"))
    raise FileNotFoundError("No assets/voice.vtt or assets/words.json: time the voice's words first (OpenFilm's speech-to-text on assets/voice.wav).")
