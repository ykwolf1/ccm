# CCM — Claude Code Capability Manager

> 一条命令安装、脚手架、管理 Claude Code 的能力（skills / agents / hooks / commands / plugins）。所有文件落到 `.claude/`，由 Claude Code 自动发现执行。
>
> A single CLI to install, scaffold, and manage Claude Code capabilities — skills, agents, hooks, commands, and plugins. Files land in `.claude/` where Claude Code auto-discovers them.

## 这是什么 / What it is

**CCM** = **C**laude Code **C**apability **M**anager。三个词，三个角色 / Three words, three roles:

| 词 Word | 角色 Role |
|---|---|
| **Claude Code** | 运行时。CCM 不替代它，只产出 Claude Code 原生能读的文件。 / The runtime. CCM doesn't replace it — just produces files it understands. |
| **Capability（能力）** | 统一抽象。skill、agent、hook、command、plugin 都按同一套方式安装、版本化、组合。 / The unified abstraction — install, version, and compose them the same way. |
| **Manager（管理）** | 动词。脚手架新能力、安装别人的成果、列出已有、干净卸载、诊断漂移。 / The verb — scaffold, install, list, remove cleanly, diagnose drift. |

## 为什么 / Why

从 *"我想到一个 skill"* 到 *"它在项目里跑起来了"* 之间，步骤太多 —— 手动建目录、写 frontmatter、改 `settings.json`、想名字、决定放哪儿。等它终于能跑，灵感已经凉了。

*The gap between "I thought of a skill" and "it's running in my project" is too wide. You hand-create a folder, write frontmatter, edit settings.json, pick a name... by the time it works, the inspiration is cold.*

CCM 把这件事压缩成一条命令 / CCM collapses it to one command:

```bash
ccm new skill summarize -d "Summarize long documents."
ccm install code-reviewer                # 从内置 registry / from built-in registry
ccm install github:you/awesome-skill     # 从 git URL / from a git URL
ccm install ./local-skill                # 从本地路径 / from a local path
```

就这些。Claude Code 下次扫描 `.claude/` 时自动发现新文件。

*That's it. Claude Code sees the new files on its next scan.*

## 安装 / Install

```bash
git clone https://github.com/ykwolf1/ccm.git
cd ccm
npm install
npm link        # 让 `ccm` 全局可用 / makes `ccm` available globally
```

需要 Node 18+。 / Requires Node 18+.

## 快速开始 / Quick start

```bash
cd ~/your-project

# 从内置 registry 安装 / install from the built-in registry
ccm install code-reviewer       # 一个审查 diff 的 skill
ccm install agent/explainer     # 一个解释代码的 agent
ccm install cleanup             # 一个清理项目的 slash command

# 脚手架你自己的 / scaffold your own
ccm new skill my-skill -d "Does the thing."
ccm new hook block-rm -E PreToolUse -M Bash
ccm new plugin my-bundle -d "A bundle to publish."

# 管理 / manage
ccm list                        # 按 kind 分组 / grouped by kind
ccm show skill code-reviewer    # manifest 条目 + 文件预览 / manifest entry + file preview
ccm doctor                      # 找出损坏 / 孤儿能力 / find broken/orphaned capabilities
ccm remove skill my-skill       # 删除文件 + settings.json 条目 + manifest / clean up
```

## 命令 / Commands

| 命令 | 作用 |
|---|---|
| `ccm new <kind> <name>` | 在 `.claude/` 脚手架一个新能力。kind：`skill` / `agent` / `command` / `hook` / `plugin`。 |
| `ccm install <source>` | 从 registry 短名、`kind/name`、git URL 或本地路径安装。 |
| `ccm list` | 按 kind 分组列出所有已装能力。 |
| `ccm show <kind> <name>` | manifest 条目 + 首个文件预览。 |
| `ccm remove <kind> <name>` | 删除文件、`settings.json` 条目、manifest 条目。 |
| `ccm doctor` | 检测丢失文件、损坏 hook、孤儿文件。 |

### 通用 flags

- `-s, --scope project|user` — 写到项目 `.claude/`（默认）或 `~/.claude/`
- `-f, --force` — 已存在时覆盖
- `-r, --rename <name>` — 安装时换名
- `-d, --description <text>` — 设置 frontmatter description
- `-E, --event <EventName>` — hook 事件（`PreToolUse`、`PostToolUse`、`Stop`、…）
- `-M, --matcher <pattern>` — hook 的 tool matcher（`Bash`、`Read`、…）

## 工作原理 / How it works

**原则**：CCM 是 *生产者*，不是 *运行时*。它只写符合 Claude Code 文档格式的文件。发现与执行仍归 Claude Code —— 不做重复的 dispatcher，不做 LLM 调用层，不需要同步。

*Principle: CCM is a producer, not a runtime. It writes files that match Claude Code's documented formats. Discovery and execution stay with Claude Code — no duplicate dispatcher, no LLM call layer, nothing to keep in sync.*

**Manifest 即真理源**：每次 install / new 都在 `.claude/.ccm-manifest.json` 里记录一条 / every install/scaffold records an entry:

```json
{
  "id": "skill:code-reviewer",
  "kind": "skill",
  "name": "code-reviewer",
  "scope": "project",
  "source": "registry:skills/code-reviewer",
  "installedAt": "2026-07-06T15:05:41.037Z",
  "files": ["skills/code-reviewer/SKILL.md"],
  "settingsHookPath": null
}
```

`ccm remove` 和 `ccm doctor` 依赖它做干净清理与漂移检测。

**策略模式**：每种 kind（`skill` / `agent` / `command` / `hook` / `plugin`）实现同一套 `KindStrategy` 接口 —— `resolvePaths` / `validate` / `scaffold` / `install` / `uninstall` / `detectConflict`。新增一个 kind 等于加一个文件。

**Hook 写入走严谨的合并流程**：读 `settings.json` → 解析 → 如果损坏，备份到 `settings.json.ccm-bak.{timestamp}` 并从空开始（绝不"猜"修复）→ 定位到正确的 `(event, matcher, command)` 组 → 同 command 时 `--force` 才覆盖，否则拒绝 → 原子写回。幂等：重复安装同一条 hook 是 no-op。

## 内置 registry / Built-in registry

CCM 自带一组精选能力，位于 `src/registry/`。直接 clone 后随意扩展 / ships with a small set of curated capabilities under `src/registry/`. Clone and extend freely:

- `skills/code-reviewer` — 审查当前 diff 的 bug / 风格 / 安全。
- `skills/git-pr` — 从当前分支的提交与 diff 起草 PR。
- `agents/explainer` — 用大白话解释不熟悉的代码。
- `commands/cleanup` — 安全清理构建产物。

新增自己的能力：往 `src/registry/<kind>s/` 丢一个文件夹/文件即可，无需注册 —— `ccm install <name>` 自动发现。

## 项目结构 / Project layout

```
ccm/
├── bin/
│   ├── ccm.mjs             # 启动器（解析本地 tsx）/ launcher (resolves local tsx)
│   └── ccm.ts              # CLI wiring (commander)
├── src/
│   ├── commands/           # new, install, list, show, remove, doctor
│   ├── kinds/              # 每个 kind 一个 strategy 文件 / one strategy file per kind
│   │   ├── types.ts        # KindStrategy interface
│   │   ├── skill.ts
│   │   ├── agent.ts
│   │   ├── command.ts
│   │   ├── hook.ts
│   │   └── plugin.ts
│   ├── lib/
│   │   ├── paths.ts        # scope → .claude/ 解析 / resolution
│   │   ├── manifest.ts     # .ccm-manifest.json 读写 / read/write
│   │   ├── settings.ts     # settings.json 合并 + 备份 + 移除 / merge + backup + remove
│   │   ├── discover.ts     # 扫描目录找能力 / scan a dir for capabilities
│   │   ├── registry.ts     # 内置 registry 查询 / built-in registry lookup
│   │   ├── git.ts          # clone 到临时目录 / clone to temp
│   │   ├── render.ts       # {{name}} 模板 / template
│   │   └── validate.ts     # 名称 + frontmatter 校验 / validation
│   └── registry/           # 内置能力（兼作模板）/ built-in capabilities (also templates)
└── tests/                  # vitest，60+ 测试，tmp.dir 隔离 / 60+ tests, tmp.dir isolated
```

## 设计边界 / Design constraints

CCM 的范围有意收窄 / CCM is intentionally narrow:

- **不做新 runtime。** Claude Code 已经发现 `.claude/`，重造就是重复劳动。
- **不做 LLM 调用。** CCM 不和 Claude 对话，它只写文件。
- **不做远程 registry。** `ccm install` 只解析内置目录、git URL、本地路径。（未来加 `ccm config set registry <url>` 即可启用远程 registry，无需改代码 —— 解析接口已经留好。）
- **不做 Windows 原生。** Bash 脚本假设 Unix-like shell。Windows 用户走 WSL。
- **不支持 JSONC。** `settings.json` 必须是纯 JSON。如果你的文件有注释、`JSON.parse` 失败，CCM 会备份后从空开始，绝不"猜"格式。

## 贡献 / Contributing

欢迎 PR。代码约 2.5k 行 TypeScript，全类型覆盖，vitest 覆盖每个命令和棘手的 lib 路径（settings 合并、manifest、hook 安装/卸载）。

*PRs welcome. The codebase is ~2.5k lines of fully-typed TypeScript, with vitest covering every command and the trickier lib paths (settings merge, manifest, hook install/uninstall).*

```bash
git clone https://github.com/ykwolf1/ccm.git
cd ccm
npm install
npm test             # 跑测试套件 / run the suite
npm run typecheck    # tsc --noEmit
```

往内置 registry 加新能力：在 `src/registry/<kind>s/<name>/` 下放一个文件夹。测试套件和 `ccm install <name>` 会自动发现它。

## License

MIT — 见 [LICENSE](./LICENSE)。
