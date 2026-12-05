# 08 排障

## DSH 新会话不先用它

- 确认文件夹在 DSH 的技能目录里（通常是 `$DSH_HOME/skills/dsh-skill-router/`），里面第一层就是 SKILL.md。
- 完全退出 DSH（托盘图标也退出）再打开，新开会话。旧会话不会重新扫描技能。
- 新会话第一句直接说：“先用 dsh-skill-router 判断该用哪个技能”。
- 它是规矩不是开关：模型偶尔会跳过它。跳过时提醒一句即可。

## 路由判得不准

- 先跑 `node scripts/route.mjs route "那句话"` 看分数和命中词。
- 命中词全是无关的字对：调高 `threshold`，或把这类词加进 `chat.keywords`。
- 该命中的没命中：给目标技能加 keywords（routes.json 或 SKILL.md frontmatter）。
- 两个技能抢：见 01 的“怎么调”。

## 脚本跑不起来

| 报错 | 原因 | 办法 |
|---|---|---|
| `node` 不是内部或外部命令 | node 不在 PATH | 用 node.exe 的完整路径 |
| `SyntaxError` / `Cannot use import` | Node 版本太旧 | 换 Node 18 以上 |
| `Unexpected token` 在 routes.json | JSON 写错 | 按报错位置改：多余的逗号、少的引号 |
| `技能目录：…（0 个技能）` | 目录不对 | 用 `--dir` 指定，或设好 `DSH_HOME` |
| 中文乱码 | 终端编码 | Windows cmd 先 `chcp 65001` |

## 上下文还是很大

本技能只管技能读取。开局就很大时，看 04 的“怎么知道开局固定开销有多大”——多半是插件每轮注入的内容或工具定义，要在对应插件/预设里处理。
