#!/usr/bin/env python3
"""只读提取 Word 正文与表格标记。输出为一个 JSON 对象，正文每段一行。"""
import argparse
import json
import re
import xml.etree.ElementTree as ET
from zipfile import ZipFile, BadZipFile

TIMECODE = re.compile(r"(?<!\d)\d{1,3}[:：]\d{2}(?:[:：]\d{2}){0,2}(?:[.,，]\d{1,3})?(?!\d)")
SPECIAL = {"tab": "\t", "br": "\n", "cr": "\n", "noBreakHyphen": "‑"}
MARK = {"yellow": "黄底", "ffff00": "黄底", "cyan": "青底", "00ffff": "青底",
        "blue": "蓝底", "0000ff": "蓝底", "darkblue": "蓝底", "000080": "蓝底"}


def part(doc, name, optional=False):
    path = "word/" + name + ".xml"
    if optional and path not in doc.namelist():
        return ET.Element(name)
    root = ET.fromstring(doc.read(path))
    # 使用文档根节点的命名空间，同时兼容严格版和过渡版 Word 文档。
    ns = root.tag.rpartition("}")[0] + "}"
    for node in root.iter():
        node.tag = node.tag.removeprefix(ns)
        node.attrib = {k.removeprefix(ns): v for k, v in node.attrib.items()}
    return root


def formatting(props):
    result = {}
    if props is not None:
        for key, tag, attr, theme in (("color", "color", "val", "themeColor"),
                                      ("highlight", "highlight", "val", ""),
                                      ("fill", "shd", "fill", "themeFill")):
            node = props.find(tag)
            if node is None:
                continue
            if node.get(attr):
                result[key] = node.get(attr)
            if theme:
                result[key + "Theme"] = node.get(theme)
    return result


def skip_branch(tag):
    # ElementTree 的扩展标签保留命名空间，只需比较本地标签名。
    return tag.rsplit("}", 1)[-1] in {"del", "moveFrom", "Fallback"}


def visible(node):
    if skip_branch(node.tag):
        return
    yield node
    for child in node:
        yield from visible(child)


def extract(source):
    with ZipFile(source) as doc:
        body = part(doc, "document").find("body")
        styles = part(doc, "styles", True)
        notes = part(doc, "comments", True)
    if body is None:
        raise ValueError("缺少 Word 正文")
    comments = {c.get("id"): "\n".join("".join(n.text or "" for n in visible(p) if n.tag == "t")
                                       for p in c.iter("p")) for c in notes.findall("comment")}
    index = {s.get("styleId"): s for s in styles.findall("style")}
    defaults = {s.get("type"): k for k, s in index.items() if s.get("default") in ("1", "true", "on")}

    def chain(key):
        seen, order = set(), []
        while key in index and key not in seen:
            seen.add(key)
            s = index[key]
            order.append(s)
            key = s.find("basedOn").get("val") if s.find("basedOn") is not None else None
        return order[::-1]

    active, result = set(), []

    def walk(node, base, row=None):
        tag = node.tag
        if skip_branch(tag):
            return
        if tag in ("commentRangeStart", "commentRangeEnd", "commentReference"):
            cid = node.get("id")
            if row is not None and cid not in row["comments"]:
                row["comments"].append(cid)
            if tag == "commentRangeStart":
                active.add(cid)
            elif tag == "commentRangeEnd":
                active.discard(cid)
            return
        if tag == "tc":
            base = dict(base, **formatting(node.find("tcPr")))
        if tag in ("p", "r"):
            base = base.copy()
            typ = "paragraph" if tag == "p" else "character"
            style = node.find(tag + "Pr/" + tag + "Style")
            for s in chain(style.get("val") if style is not None else defaults.get(typ)):
                if tag == "p":
                    base.update(formatting(s.find("pPr")))
                base.update(formatting(s.find("rPr")))
            base.update(formatting(node.find(tag + "Pr")))
            if tag == "p":
                row = {"n": len(result) + 1, "text": "", "timecodes": [], "runs": [], "comments": sorted(active)}
                result.append(row)
        if row is not None and (tag == "t" or tag in SPECIAL):
            text = (node.text or "") if tag == "t" else SPECIAL[tag]
            if not text:
                return
            attrs = {k: v for k, v in base.items() if v}
            marks = []
            if attrs.get("color", "").lower() in ("ff0000", "c00000", "red", "800000"):
                marks.append("红字")
            for k in ("highlight", "fill"):
                mark = MARK.get(attrs.get(k, "").lower())
                if mark and mark not in marks:
                    marks.append(mark)
            if marks:
                attrs["marks"] = marks
            if active:
                attrs["comments"] = sorted(active)
            runs = row["runs"]
            if runs and attrs == {k: v for k, v in runs[-1].items() if k != "text"}:
                runs[-1]["text"] += text
            else:
                runs.append(dict(attrs, text=text))
            row["text"] += text
            return
        for child in node:
            walk(child, base, row)

    walk(body, formatting(styles.find("docDefaults/rPrDefault/rPr")))
    for row in result:
        row["timecodes"] = TIMECODE.findall(row["text"])
        if not row["comments"]:
            row.pop("comments")
    return {"comments": comments, "paragraphs": result}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("docx", help="带颜色标记的剪辑稿")
    args = parser.parse_args()
    try:
        data = extract(args.docx)
    except (BadZipFile, OSError, KeyError, ET.ParseError, ValueError) as exc:
        parser.error(f"无法读取剪辑稿，{exc}")
    print('{"comments": ' + json.dumps(data["comments"], ensure_ascii=False) + ', "paragraphs": [')
    print(",\n".join(json.dumps(row, ensure_ascii=False) for row in data["paragraphs"]))
    print("]}")


if __name__ == "__main__":
    main()

