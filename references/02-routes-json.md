# 02 routes.json 字段说明

`routes.json` 放在本技能根目录（和 SKILL.md 同级）。没有这个文件时，脚本只用自动扫描。也可以用 `--routes 路径` 指定别的文件。

**它是你自己的配置，不要提交到公开仓库**：里面通常有本机路径、私人习惯、只有你懂的说法。仓库里只放 `examples/routes.example.json` 这个通用示例。

## 顶层字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `version` | 字符串 | 自己记版本用，脚本不读 |
| `threshold` | 数字 | 判为任务的最低分，默认 2.5。闲聊老被误判就调高 |
| `routes` | 数组 | 路线列表，见下 |
| `named_only` | 字符串数组 | 只在用户点名时才用的技能（文件夹名或 name），不进自动路由 |
| `chat.keywords` | 字符串数组 | 闲聊信号词，命中且没有强信号时直接判 chat |

## 路线字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 建议 | 路线短名，脚本输出和自测用；不写就用 `skill` |
| `skill` | 否 | 绑定的技能（文件夹名或 name）。写了就会把该技能的 description 一起参与打分，并且该技能不再单独出现在自动扫描里 |
| `name` | 否 | 中文说明，也参与打分 |
| `keywords` | 否 | 用户的口头说法。最有用的字段 |
| `load` | 否 | 要加载的东西，如 `["skill:xxx"]`、`["plugin:xxx"]`、`[]`（什么都不加载，只给第一步）。不写时有 `skill` 就是 `skill:xxx` |
| `first_step` | 否 | 第一步做什么。不写时默认“只读该技能的 SKILL.md” |
| `skip` | 否 | 这条路线下明确不要读的技能（通常是容易混的那几个） |
| `notes` | 否 | 注意事项、分辨规则 |

## 例子

### 给已有技能补口头说法

```json
{ "id": "cleanup", "skill": "disk-cleanup", "keywords": ["盘满了", "爆红", "没空间"] }
```

### 纯插件路线（不读任何技能）

```json
{ "id": "web-search", "name": "上网查资料", "load": ["plugin:你的搜索插件"],
  "keywords": ["上网查", "搜一下", "官网"], "first_step": "直接调搜索工具；回答写清来源和日期" }
```

### 纯命令路线

```json
{ "id": "context", "name": "会话卡了", "load": [], "keywords": ["卡了", "转不动"],
  "first_step": "先 /context 看占比，过 60% 用 /dcp；还卡就新开会话" }
```

### 两个容易抢的技能

```json
{ "id": "storyboard", "skill": "novel-storyboard", "keywords": ["拆镜", "分镜", "台词表"],
  "skip": ["fight-scene-prompts"],
  "notes": "有小说原文要拆 → 这里；没有原文、只要一段打斗 → fight" }
```

## 校验

改完跑：

```
node scripts/route.mjs check
node scripts/route.mjs route "你常说的那句话"
```

`check` 会列出 routes.json 点名了但目录里没有的技能（`缺`），以及 description 太短、自动路由很难命中的技能（`提示`）。JSON 写错（多逗号、少引号）时脚本会直接报错，按报错行号改。
