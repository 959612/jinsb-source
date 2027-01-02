#!/usr/bin/env python3
"""Build a jinsb tweak source.

Reads the authoring layout:
    source.json
    icon.png
    tweaks/<Name>/package.json
    tweaks/<Name>/tweak.js
    tweaks/<Name>/icon.png        (optional)

Writes the hosting layout that jinsb actually reads:
    repo.json
    packages/<id>-<version>.json  (metadata + embedded script + prefs)
    icons/...
    index.html
    .nojekyll

Usage:
    python3 tools/make_source.py [source_dir] [output_dir]
    python3 tools/make_source.py --check [source_dir]

Defaults: source_dir = repository root, output_dir = <source_dir>/docs
(the folder GitHub Pages can serve directly from the main branch).
"""

import argparse
import hashlib
import html
import json
import re
import shutil
import sys
from pathlib import Path

ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9.-]*[A-Za-z0-9]$")
VERSION_RE = re.compile(r"^\d+(\.\d+)*$")
PREF_TYPES = {"switch", "text", "slider", "choice", "note"}
ONLY_VALUES = {"duo", "bar"}
META_FIELDS = ("id", "name", "version", "author", "description", "section", "only", "app")


class SourceError(Exception):
    pass


def load_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise SourceError(f"缺少文件：{path}")
    except json.JSONDecodeError as e:
        raise SourceError(f"JSON 格式错误：{path}（{e}）")


def validate_prefs(prefs, where: str):
    if prefs is None:
        return []
    if not isinstance(prefs, list):
        raise SourceError(f"{where}: prefs 必须是数组")
    seen = set()
    for pref in prefs:
        if not isinstance(pref, dict):
            raise SourceError(f"{where}: prefs 每一项必须是对象")
        key = pref.get("key")
        ptype = pref.get("kind")
        if ptype == "note":
            if "title" not in pref:
                raise SourceError(f"{where}: note prefs 需要 title")
            continue
        if not key or not isinstance(key, str):
            raise SourceError(f"{where}: prefs 每一项都要有 key")
        if key in seen:
            raise SourceError(f"{where}: prefs 的 key 重复：{key}")
        seen.add(key)
        if ptype not in PREF_TYPES:
            raise SourceError(
                f"{where}: prefs[{key}] 的 kind 只能是 switch / text / slider / choice / note，当前是 {ptype!r}"
            )
        if "title" not in pref:
            raise SourceError(f"{where}: prefs[{key}] 缺少 title")
        if ptype == "choice" and not pref.get("options"):
            raise SourceError(f"{where}: choice prefs[{key}] 需要 options")
        if ptype == "slider":
            lo, hi, default = pref.get("min"), pref.get("max"), pref.get("default")
            if not all(isinstance(v, (int, float)) for v in (lo, hi, default)):
                raise SourceError(f"{where}: slider prefs[{key}] 需要数字型的 min / max / default")
            if lo >= hi or not (lo <= default <= hi):
                raise SourceError(f"{where}: slider prefs[{key}] 的 min / max / default 范围不对")
    return prefs


def collect(source_dir: Path):
    source = load_json(source_dir / "source.json")
    if not isinstance(source, dict) or not source.get("name"):
        raise SourceError("source.json 至少要有 name")

    tweaks_dir = source_dir / "tweaks"
    if not tweaks_dir.is_dir():
        raise SourceError(f"缺少插件目录：{tweaks_dir}")

    packages = []
    seen_ids = {}
    for tweak_dir in sorted(p for p in tweaks_dir.iterdir() if p.is_dir()):
        meta = load_json(tweak_dir / "package.json")
        where = f"tweaks/{tweak_dir.name}/package.json"
        if not isinstance(meta, dict):
            raise SourceError(f"{where}: 内容必须是 JSON 对象")

        for field in ("id", "name", "version"):
            if not meta.get(field):
                raise SourceError(f"{where}: 缺少必填字段 {field}")

        pkg_id = str(meta["id"])
        if not ID_RE.match(pkg_id) or "." not in pkg_id:
            raise SourceError(
                f"{where}: id 必须是反向域名式（字母、数字、点、连字符），例如 com.yan.hello，当前是 {pkg_id!r}"
            )
        if pkg_id in seen_ids:
            raise SourceError(f"插件 id 重复：{pkg_id}（{seen_ids[pkg_id]} 和 {tweak_dir.name}）")
        seen_ids[pkg_id] = tweak_dir.name

        version = str(meta["version"])
        if not VERSION_RE.match(version):
            raise SourceError(
                f"{where}: version 只能是点分数字，例如 1.0.0，不要带 -beta 之类后缀，当前是 {version!r}"
            )

        only = meta.get("only")
        if only is not None and only not in ONLY_VALUES:
            raise SourceError(f"{where}: only 只能是 \"duo\" 或 \"bar\"，不需要限制机型就删掉这一项")

        script_path = tweak_dir / "tweak.js"
        if not script_path.is_file():
            raise SourceError(f"缺少插件脚本：{script_path}")
        script = script_path.read_text(encoding="utf-8")
        if not script.strip():
            raise SourceError(f"插件脚本是空的：{script_path}")

        icon_path = tweak_dir / "icon.png"
        packages.append(
            {
                "meta": {k: meta[k] for k in META_FIELDS if meta.get(k) is not None},
                "prefs": validate_prefs(meta.get("prefs"), where),
                "script": script,
                "icon_path": icon_path if icon_path.is_file() else None,
                "dir_name": tweak_dir.name,
            }
        )

    if not packages:
        raise SourceError("tweaks/ 下面还没有任何插件")

    packages.sort(key=lambda p: (p["meta"].get("section", ""), p["meta"]["name"].lower(), p["meta"]["id"]))
    return source, packages


def write_json(path: Path, data) -> bytes:
    raw = (json.dumps(data, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    path.write_bytes(raw)
    return raw


def build(source_dir: Path, output_dir: Path):
    source, packages = collect(source_dir)

    # Only clear the paths this tool owns, so pointing it at a shared
    # folder does not delete unrelated files.
    output_dir.mkdir(parents=True, exist_ok=True)
    for name in ("repo.json", "index.html", ".nojekyll"):
        target = output_dir / name
        if target.is_file():
            target.unlink()
    for name in ("packages", "icons"):
        target = output_dir / name
        if target.is_dir():
            shutil.rmtree(target)
    (output_dir / "packages").mkdir()
    (output_dir / "icons").mkdir()

    repo = {
        "name": source["name"],
        "description": source.get("description", ""),
    }

    source_icon = source_dir / str(source.get("icon") or "icon.png")
    if source_icon.is_file():
        shutil.copyfile(source_icon, output_dir / "icons" / "source.png")
        repo["icon"] = "icons/source.png"

    entries = []
    for pkg in packages:
        meta = dict(pkg["meta"])
        if pkg["icon_path"] is not None:
            icon_rel = f"icons/{meta['id']}.png"
            shutil.copyfile(pkg["icon_path"], output_dir / icon_rel)
            meta["icon"] = icon_rel

        package_data = dict(meta)
        package_data["script"] = pkg["script"]
        package_data["prefs"] = pkg["prefs"]

        file_rel = f"packages/{meta['id']}-{meta['version']}.json"
        raw = write_json(output_dir / file_rel, package_data)

        entry = dict(meta)
        entry["file"] = file_rel
        entry["sha256"] = hashlib.sha256(raw).hexdigest()
        entries.append(entry)

    repo["packages"] = entries
    write_json(output_dir / "repo.json", repo)
    (output_dir / ".nojekyll").write_text("", encoding="utf-8")
    (output_dir / "index.html").write_text(render_index(repo), encoding="utf-8")
    return repo


def render_index(repo) -> str:
    items = "\n".join(
        "      <li><strong>{}</strong> {} — {}</li>".format(
            html.escape(str(p["name"])),
            html.escape(str(p["version"])),
            html.escape(str(p.get("description", ""))),
        )
        for p in repo["packages"]
    )
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>{html.escape(str(repo["name"]))}</title>
  <style>
    body {{ font-family: -apple-system, system-ui, sans-serif; margin: 2rem auto; max-width: 42rem; padding: 0 1rem; line-height: 1.6; }}
    code {{ background: #f2f2f2; padding: .15rem .4rem; border-radius: .35rem; word-break: break-all; }}
  </style>
</head>
<body>
  <h1>{html.escape(str(repo["name"]))}</h1>
  <p>{html.escape(str(repo.get("description", "")))}</p>
  <p>在 jinsb 的 Sources 页点 +，粘贴这个地址添加本源：</p>
  <p><code id="repo-url">repo.json</code></p>
  <h2>插件</h2>
  <ul>
{items}
  </ul>
  <script>
    document.getElementById("repo-url").textContent =
      new URL("repo.json", window.location.href).href;
  </script>
</body>
</html>
"""


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="构建 jinsb 软件源")
    parser.add_argument("source_dir", nargs="?", default=".", help="源目录（默认当前目录）")
    parser.add_argument("output_dir", nargs="?", default=None, help="输出目录（默认 <源目录>/docs）")
    parser.add_argument("--check", action="store_true", help="只校验，不生成文件")
    args = parser.parse_args(argv)

    source_dir = Path(args.source_dir).resolve()
    output_dir = Path(args.output_dir).resolve() if args.output_dir else source_dir / "docs"

    try:
        if args.check:
            source, packages = collect(source_dir)
            print(f"校验通过：{source['name']}，共 {len(packages)} 个插件")
            for pkg in packages:
                meta = pkg["meta"]
                print(f"  - {meta['name']} {meta['version']} ({meta['id']})")
            return 0

        repo = build(source_dir, output_dir)
    except SourceError as e:
        print(f"错误：{e}", file=sys.stderr)
        return 1

    print(f"构建完成：{repo['name']}，共 {len(repo['packages'])} 个插件")
    for entry in repo["packages"]:
        print(f"  - {entry['name']} {entry['version']} ({entry['id']})")
    print(f"输出目录：{output_dir}")
    print("把这个目录托管到任意静态 HTTPS 空间后，在 jinsb 里添加其中的 repo.json 地址即可。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
