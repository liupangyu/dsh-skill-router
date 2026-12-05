# dsh-skill-router · DSH 技能总调度

> 技能、插件都装着放着，每次只把需要的那一个读进来。

给 DSH 一类支持 `SKILL.md` 技能的 AI 助手用的**总调度技能**。它让模型在每个任务开始前先判断“这是什么活”，然后**只读一个技能的 SKILL.md**（最多两个、先后读），其余技能不读、插件工具不调；闲聊直接回答，一个技能都不加载。

## 为什么需要它

技能装多了以后，模型常常“保险起见”把好几个技能的 SKILL.md 全读一遍。一个 SKILL.md 一两万字节，读几个就是几万 token，上下文很快塞满，会话越聊越卡、越聊越忘。

思路跟本地跑大模型一样：显存放不下的层先放在内存里，用到哪层才搬进显存。技能目录里只常驻每个技能的一行简介，真正要用的那一个才读全文。

## 特点

- **零配置可用**：自动扫描技能目录里每个技能的 `name` / `description`（可选 `keywords`）生成路由，新装的技能自动纳入。
- **可选 `routes.json`**：补你的口头说法、写第一步、写“不要读谁”、加纯插件路线、设“只在点名时用”的技能。
- **本地脚本，零联网、零模型调用**：`scripts/route.mjs` 只用 Node 标准库，只读技能目录、不写任何文件。
- **不碰开关**：不关插件、不卸技能、不改 DSH 设置。
- **上下文提醒**：长任务建议新开会话；上下文过 60% 提示压缩或新开，并给交接摘要模板。

> 它是**技能**（一套写给模型的规矩 + 辅助脚本），不是插件：管得住“读哪个技能”，管不住插件每一轮自己注入的提示词。详见 `references/05-plugins-and-commands.md`。

## 安装

1. 下载本仓库（Code → Download ZIP）或 Releases 里的 zip。
2. 把 `dsh-skill-router` 文件夹放进 DSH 的技能目录（通常是 `$DSH_HOME/skills/`），确保文件夹第一层就是 `SKILL.md`。
3. 完全退出 DSH 再打开，新开一个会话。随便派一件活，看它是不是先说“这活我用 xxx 技能”。

也可以用 DSH 自带的技能管理功能导入这个文件夹或 zip。

## 用法

平时不用管它：新会话里模型会先按它的规矩判断。想手动看路由结果：

```bash
node scripts/route.mjs route "写一段仙侠斗法的打斗提示词"
node scripts/route.mjs list      # 列出全部路线
node scripts/route.mjs check     # 核对 routes.json 点名的技能是否存在、哪些 description 太短
node scripts/route.mjs budget    # 每个技能多大、全读一遍要多少 token
node scripts/route.mjs selftest  # 自测
```

技能目录不在默认位置时加 `--dir 路径`，或者先设好 `DSH_HOME`。Windows 上 node 不在 PATH 时用 node.exe 的完整路径。

## 自定义 routes.json

在本技能根目录新建 `routes.json`（参考 `examples/routes.example.json`）：

```json
{
  "threshold": 2.5,
  "routes": [
    { "id": "fight", "skill": "fight-scene-prompts", "keywords": ["燃一点", "斗法"],
      "first_step": "按起势-压制-逆转-爆发-收招排燃点", "skip": ["video-prompt-writer"] },
    { "id": "web-search", "name": "上网查资料", "load": ["plugin:你的搜索插件"],
      "keywords": ["上网查", "搜一下"], "first_step": "直接调搜索工具，不读技能" }
  ],
  "named_only": ["只在点名时用的技能"],
  "chat": { "keywords": ["你好", "谢谢", "晚安"] }
}
```

字段说明见 `references/02-routes-json.md`。**你的 routes.json 是个人配置，不要提交到公开仓库。**

## 目录

```
SKILL.md                     给模型看的规矩（铁律、流程、分辨规则、上下文卫生、自检）
scripts/route.mjs            路由脚本
examples/routes.example.json routes.json 通用示例
references/                  打分细节、配置字段、description 写法、上下文卫生、插件与命令、示例、维护、排障
tests/                       自测用例和示例技能
```

## 许可

MIT
