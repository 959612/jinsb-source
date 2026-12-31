# Yan's jinsb Source

一个可以直接托管的 [jinsb](https://github.com/34306/jinsb) 软件源脚手架。以后上架插件时，只需要在 `tweaks/` 里加目录、重新构建、推送，jinsb 里刷新源就能看到新插件或更新。

## 目录结构

```text
.
├── source.json            # 源名称、描述、图标
├── icon.png               # 源图标（建议 512×512 PNG）
├── tweaks/
│   └── Hello/             # 一个插件一个目录，Hello 是示例
│       ├── package.json   # 插件元数据和偏好设置定义
│       ├── tweak.js       # 插件脚本（运行在 SpringBoard 内）
│       └── icon.png       # 插件图标（可选，建议 512×512 PNG）
├── tools/
│   ├── make_source.py     # 校验并构建发布产物
│   ├── make_icons.py      # 图标缺失时生成占位图标（不会覆盖已有图标）
│   └── new_tweak.py       # 快速新建一个插件目录
├── .github/workflows/
│   └── pages.yml          # 推送到 main 后自动构建并发布到 GitHub Pages
└── docs/                  # 构建产物，托管这个目录（不要手改）
    ├── repo.json          # jinsb 实际读取的源索引
    ├── packages/          # 每个插件一个 JSON，脚本内嵌其中
    ├── icons/
    └── index.html         # 简单的源主页，会显示 repo.json 地址
```

注意：托管的是构建产物 `docs/`，不是源目录本身。直接把源目录地址给 jinsb 是无效的，因为里面没有 `repo.json`。

## 第一次上线（GitHub Pages）

1. 在 GitHub 新建一个公开仓库，把本目录全部文件推到 `main` 分支。
2. 仓库里带了 `.github/workflows/pages.yml`，推送后 GitHub Actions 会自动构建源并发布到 GitHub Pages，不需要再去 Settings 里手动开启。如果 Actions 被禁用，到仓库 **Settings → Pages** 把 Source 选为 **GitHub Actions**。
3. 等一两分钟，你的源地址就是：

   ```text
   https://<你的 GitHub 用户名>.github.io/<仓库名>/repo.json
   ```

   打开这个地址应该能看到 JSON；打开不带 `repo.json` 的目录地址会看到源主页，上面也写了完整源地址。
4. 在 iPhone 上打开 jinsb，进 **Sources** 页点 **+**，粘贴上面的 `repo.json` 地址（粘贴目录地址也可以，jinsb 会自动补上 `repo.json`）。

不用 GitHub 也可以：把 `docs/` 整个目录放到任意静态 HTTPS 空间（自己的服务器、Cloudflare Pages、Vercel 等），把其中 `repo.json` 的直链给 jinsb 即可。注意不要用 GitHub 网页版的 blob 链接，必须是能直接返回 JSON 的直链；也不要用 http，iOS 可能拦截。

## 上架一个新插件

```bash
python3 tools/new_tweak.py MyTweak --name "My Tweak" --section "Home Screen"
```

这会在 `tweaks/MyTweak/` 下生成 `package.json`、`tweak.js` 和一个占位图标。然后：

1. 改 `package.json`：填好 `description`，按需要加 `prefs`。
2. 在 `tweak.js` 里写逻辑，用 `pref("key")` 读取偏好（全局函数还有 `views` / `hook` / `onPrefs` / `onSwitch` / `every` / `whenGone` / `log` / `device`）。
3. 换掉 `icon.png`。
4. 构建并推送：

   ```bash
   python3 tools/make_source.py
   git add -A && git commit -m "Add MyTweak 1.0.0" && git push
   ```

### package.json 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `id` | 是 | 反向域名式唯一标识，如 `com.yan.mytweak`。**发布后不要改**，改了会被当成新插件 |
| `name` | 是 | 显示名称 |
| `version` | 是 | 点分数字，如 `1.0.0`。不要带 `-beta` 等后缀 |
| `author` | 否 | 作者名 |
| `description` | 否 | 插件介绍 |
| `section` | 否 | 分类，列表按它分组，如 `Home Screen`、`Lock Screen`、`Appearance` |
| `only` | 否 | 限制机型：只能填 `"duo"` 或 `"bar"`，不限制就不要写这一项 |
| `prefs` | 否 | 偏好设置数组，见下 |

`prefs` 每项包含 `key`、`title`、`kind`、`default`，`kind` 支持 switch / slider / text / choice / note：

```json
{"key": "enabled", "title": "Enabled", "kind": "switch", "default": true}
{"key": "message", "title": "Message", "kind": "text", "default": "Hello!"}
{"key": "size", "title": "Size", "kind": "slider", "min": 10, "max": 30, "step": 1, "default": 16}
```

## 更新已有插件

1. 改 `tweak.js`（和需要改的元数据）。
2. **提升 `package.json` 里的 `version`**，例如 `1.0.0` → `1.0.1`。不升版本，用户收不到更新提示。
3. 重新构建并推送：

   ```bash
   python3 tools/make_source.py
   git add -A && git commit -m "Update MyTweak to 1.0.1" && git push
   ```

用户在 jinsb 里刷新源后，就能看到新版本。

## 只校验不构建

```bash
python3 tools/make_source.py --check
```

会检查 id 格式、version 格式、id 是否重复、prefs 是否合法、脚本是否存在等问题。

## 注意事项

- **不要手改 `docs/` 里的文件**。`repo.json` 里每个插件都带了包文件的 sha256 校验和，手改包文件会导致校验失败、无法安装。任何改动都改源文件后重新运行构建脚本。
- 插件脚本会被完整内嵌进 `docs/packages/<id>-<version>.json`，转义和体积由构建脚本处理，不要手动拼接 JSON。
- 图标和包文件在 `repo.json` 里都是相对路径，所以整目录搬到别的域名也能直接用。
- `section` 写错只会分组不对，`only` 写错会让插件在不匹配的设备上被过滤掉，发布前最好在真机上核对一遍。
- 示例插件 `Hello` 不需要时直接删掉 `tweaks/Hello/` 再重新构建即可。
- 改源名称或描述：编辑根目录的 `source.json`，换源图标就替换根目录的 `icon.png`，然后重新构建。
