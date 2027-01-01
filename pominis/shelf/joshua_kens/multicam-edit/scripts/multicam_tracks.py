#!/usr/bin/env python3
"""按主时间基准生成多机位视频轨，或只读核验成片。只使用 Python 标准库。"""
import argparse
import json
import posixpath
import sys
from decimal import Decimal as D, InvalidOperation
from html import escape
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote

EPS = D("0.0005")


def require(ok, why):
    if not ok:
        raise ValueError(why)


def number(value):
    require(not isinstance(value, bool), "时间必须为秒数")
    x = D(str(value))
    require(x.is_finite() and abs(x) < D("1e10"), "时间超出有效范围")
    return x


def fmt(x):
    s = format(x, "f")
    return s.rstrip("0").rstrip(".") if "." in s else s


def key(path):
    return posixpath.normpath(unquote(path))


def camera_parts(camera, index):
    """将单文件或分段录制映射到主时间。区间左闭右开。"""
    require(isinstance(camera, dict), f"第 {index} 机位须提供文件或分段清单")
    if "parts" in camera:
        require(not any(k in camera for k in ("src", "duration", "offset")),
                f"第 {index} 机位使用分段时请逐段给出文件和时间")
    parts = camera.get("parts", [camera])
    require(isinstance(parts, list) and parts, f"第 {index} 机位缺少源文件")
    spans = []
    for part in parts:
        src = part["src"]
        require(isinstance(src, str) and src.strip() and not Path(unquote(src)).is_absolute()
                and not any(c in src for c in "#?\\\n\r") and ":" not in unquote(src).split("/")[0],
                "机位源须为相对于影片的本地文件，不带截取参数")
        shift = number(part.get("offset", 0))
        duration = number(part["duration"])
        first = number(part.get("from", -shift))
        last = number(part.get("until", duration - shift))
        require(0 <= first + shift < last + shift <= duration,
                f"第 {index} 机位的有效区间越过素材边界，{src}")
        spans.append((first, last, src, shift))
    spans.sort()
    require(all(x[1] <= y[0] for x, y in zip(spans, spans[1:])),
            f"第 {index} 机位的分段重叠，请核对偏移及起止时间")
    return spans


def compile_tracks(plan):
    cams = plan["cameras"]
    require(isinstance(cams, list) and len(cams) >= 2, "多机位剪辑至少需要两个机位")
    parts = [camera_parts(cam, j) for j, cam in enumerate(cams, 1)]
    owner = {}
    for j, spans in enumerate(parts, 1):
        for _, _, src, _ in spans:
            require(owner.setdefault(key(src), j) == j, f"同一文件被分给不同机位，{src}")
    t = number(plan.get("start", 0))
    shots = plan["shots"]
    require(t >= 0 and isinstance(shots, list) and shots, "成片起点须非负，剪辑表不能为空")
    banks = [[] for _ in cams]
    covers, ids = [], set()
    prefix = plan.get("prefix", "机位")
    group = 0
    for i, shot in enumerate(shots, 1):
        a, b, on = number(shot["in"]), number(shot["out"]), shot["show"]
        require(type(on) is int and 0 <= on <= len(cams) and b > a,
                f"第 {i} 段时间或轨号有误，显示轨号应在 0 至 {len(cams)} 之间")
        if on == 0:
            covers.append((t, t+b-a))
        # 一路开机、停录或换卡时，所有可用机位同时切分，不填假画面。
        edges = sorted({a, b} | {p for spans in parts for lo, hi, _, _ in spans
                                 for p in (lo, hi) if a < p < b})
        for k, (u, v) in enumerate(zip(edges, edges[1:]), 1):
            group += 1
            for j, spans in enumerate(parts, 1):
                hit = next(((src, off) for lo, hi, src, off in spans if lo <= u and v <= hi), None)
                if not hit:
                    require(on != j, f"第 {i} 段选中的第 {j} 轨在主时间 {fmt(u)} 至 {fmt(v)} 秒缺录，请换机位或修正同步点")
                    continue
                src, shift = hit
                name = f"{prefix}-{j}-{group:04}"
                if on == j and "id" in shot:
                    name = shot["id"]
                    require(isinstance(name, str) and name.strip(), "片段名不能为空")
                    if k > 1:
                        name += f"-{k}"
                require(name not in ids, f"片段名重复，{name}")
                ids.add(name)
                banks[j-1].append((src, u+shift, v+shift, t+u-a, on != j, name))
        t += b-a
    for j, bank in enumerate(banks, 1):
        require(bank, f"第 {j} 机位在所有保留区间都无画面，请核对偏移或机位清单")
    return banks, covers, t, group


def emit(banks):
    for bank in banks:
        print("<section>")
        for src, a, b, at, off, name in bank:
            hide = " disabled" if off else ""
            print(f'  <video id="{escape(name)}" src="{escape(src)}#t={fmt(a)},{fmt(b)}" at="{fmt(at)}" muted{hide}></video>')
        print("</section>")


class Tracks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tracks = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "section":
            self.tracks.append((d, []))
        if tag in ("video", "img", "iframe", "audio", "track"):
            if d.get("id"):
                require(d["id"] not in self.ids, "影片中片段名重复，" + d["id"])
                self.ids.add(d["id"])
            self.tracks[-1][1].append((tag, d))


def check_covers(upper, covers):
    """只核对上层有明确时间范围的画面。透明度、构图等仍需预览。"""
    ranges = []
    for attrs, clips in upper:
        if "hidden" in attrs:
            continue
        for tag, c in clips:
            if tag not in ("video", "img", "iframe") or "disabled" in c:
                continue
            trim = c.get("src", "").partition("#t=")[2].split("&")[0]
            if "," not in trim:
                continue
            start, end = trim.split(",", 1)
            if not end:
                continue
            at, speed = number(c.get("at", 0)), number(c.get("speed", 1))
            require(speed > 0, "插入素材速度须为正数")
            ranges.append((at, at + (number(end) - number(start or 0)) / speed))
    ranges.sort()
    for start, end in covers:
        pos = start
        for a, b in ranges:
            if a > pos + EPS or pos >= end:
                break
            pos = max(pos, b)
        require(pos >= end - EPS, f"成片 {fmt(pos)} 秒所有机位停用，未核实上层画面覆盖。请补入镜头或明确其出点")


def verify(banks, covers, film):
    parser = Tracks()
    parser.feed(film.read_text(encoding="utf-8"))
    files = {key(clip[0]) for bank in banks for clip in bank}
    hits = [(n, d, clips) for n, (d, clips) in enumerate(parser.tracks)
            if any(tag == "video" and key(c["src"].split("#")[0]) in files for tag, c in clips)]
    require(len(hits) == len(banks), f"预期 {len(banks)} 条机位轨，发现 {len(hits)} 条，请检查漏轨或自动合并的旧轨")
    for j, ((_, attrs, clips), bank) in enumerate(zip(hits, banks), 1):
        require("hidden" not in attrs and len(clips) == len(bank), f"第 {j} 机位轨被隐藏或片段数不符")
        for i, ((tag, c), (src, x, y, t, off, _)) in enumerate(zip(clips, bank), 1):
            label = f"第 {j} 机位轨第 {i} 段"
            path, _, trim = c.get("src", "").partition("#t=")
            require(tag == "video" and key(path) == key(src) and trim, label+"文件、轨序或截取范围不符")
            require(("disabled" in c) == off and "muted" in c and "reverse" not in c
                    and number(c.get("speed", 1)) == 1, label+"启用状态、原声或速度不符")
            a, b = map(number, trim.split("&")[0].split(","))
            require(all(abs(delta) <= EPS for delta in (a-x, b-y, number(c.get("at", 0))-t)),
                    label+"源时间或时间线位置不符")
    if covers:
        check_covers(parser.tracks[:hits[0][0]], covers)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("plan", help="剪辑表 JSON，用 - 从标准输入读取")
    cli.add_argument("--check", type=Path, metavar="FILM", help="核对机位轨和插入画面区间，不输出轨道")
    args = cli.parse_args()
    try:
        raw = sys.stdin.read() if args.plan == "-" else Path(args.plan).read_text(encoding="utf-8-sig")
        banks, covers, end, count = compile_tracks(json.loads(raw, parse_float=D))
        if args.check:
            verify(banks, covers, args.check)
            print(f"通过，{len(banks)} 个机位，共 {count} 组，结束于 {fmt(end)} 秒")
        else:
            emit(banks)
    except (KeyError, InvalidOperation, OSError, ValueError, TypeError, IndexError) as err:
        cli.error(f"无法生成或核验多机位轨，{err}")


if __name__ == "__main__":
    main()
