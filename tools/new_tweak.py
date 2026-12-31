#!/usr/bin/env python3
"""Create a new tweak folder from a small template.

Examples:
    python3 tools/new_tweak.py MyTweak
    python3 tools/new_tweak.py MyTweak --id com.yan.mytweak --name "My Tweak" --section "Home Screen"
"""

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def slug_id(folder: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "", folder.lower())
    return f"com.yan.{slug or 'tweak'}"


def main() -> int:
    parser = argparse.ArgumentParser(description="新建一个 jinsb 插件")
    parser.add_argument("folder", help="tweaks/ 下的目录名，例如 MyTweak")
    parser.add_argument("--id", dest="pkg_id", default=None, help="插件 id，默认 com.yan.<目录名小写>")
    parser.add_argument("--name", default=None, help="显示名称，默认用目录名")
    parser.add_argument("--author", default="Yan")
    parser.add_argument("--description", default="")
    parser.add_argument("--section", default="Tweaks", help="分类，例如 Home Screen / Lock Screen / Appearance")
    args = parser.parse_args()

    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]*", args.folder):
        print("错误：目录名只能用字母、数字、下划线和连字符", file=sys.stderr)
        return 1

    tweak_dir = ROOT / "tweaks" / args.folder
    if tweak_dir.exists():
        print(f"错误：{tweak_dir} 已经存在", file=sys.stderr)
        return 1

    pkg_id = args.pkg_id or slug_id(args.folder)
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]*[A-Za-z0-9]", pkg_id) or "." not in pkg_id:
        print(f"错误：id 必须是反向域名式，例如 com.yan.mytweak，当前是 {pkg_id!r}", file=sys.stderr)
        return 1

    tweak_dir.mkdir(parents=True)
    meta = {
        "id": pkg_id,
        "name": args.name or args.folder,
        "version": "1.0.0",
        "author": args.author,
        "description": args.description,
        "section": args.section,
        "prefs": [
            {"key": "enabled", "title": "Enabled", "kind": "switch", "default": True}
        ],
    }
    (tweak_dir / "package.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (tweak_dir / "tweak.js").write_text(
        f"""// {meta["name"]} - jinsb 插件
// 全局函数：cls / views / hook / pref / onPrefs / onSwitch / every / after / whenGone / log / device
// 用 pref("key") 读取 package.json 里定义的偏好；onSwitch 里恢复你改动过的东西。
let on = true;
function apply() {{
  if (!on || !pref("enabled")) return;
  // TODO: 在这里写插件逻辑
}}
apply();
onPrefs(apply);
onSwitch(state => {{ on = state; apply(); }});
""",
        encoding="utf-8",
    )

    source_icon = ROOT / "icon.png"
    if source_icon.is_file():
        shutil.copyfile(source_icon, tweak_dir / "icon.png")

    print(f"已创建 {tweak_dir}")
    print("接下来：")
    print("  1. 改 package.json 的 description / section / prefs")
    print("  2. 在 tweak.js 里写逻辑，换掉 icon.png")
    print("  3. 运行 python3 tools/make_source.py 重新构建 docs/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
