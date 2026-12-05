# 06 完整示例

下面的技能名都是通用示例（和 tests/fixtures/skills 里的一致），换成你自己装的技能即可。

## 示例 1：拆小说

用户：把这本书第 2 章拆成分镜，原文在 原文/第2章.txt

判断：有小说原文、要拆镜 → novel-storyboard。
（脚本：`route "把这本书第2章拆成分镜"` → storyboard / novel-storyboard）

回复：这活我用 novel-storyboard 来拆，先照原文逐段拆。
动作：只读 novel-storyboard/SKILL.md → 只读第 2 章这一个文件 → 开拆。
不做：不读 fight-scene-prompts、video-prompt-writer；不调搜索、git、生图。

## 示例 2：小说里的打斗戏要更燃

用户：第 15 到 20 镜是打架，写燃一点。

判断：主线还是拆镜（已经读过），打斗那几镜再加 fight-scene-prompts。
动作：读 fight-scene-prompts/SKILL.md 里排燃点那一节，只改第 15～20 镜。novel-storyboard 不再读一遍。

## 示例 3：中途问别的

用户（拆到一半）：C 盘爆红了怎么办？

判断：disk-cleanup，另一件事。
回复：先说结论：这个会话在拆镜，清理磁盘建议新开会话做；要的话我现在只说步骤。
动作：用户同意在这里做 → 只读 disk-cleanup/SKILL.md。不顺手读别的。

## 示例 4：闲聊

用户：你今天怎么这么乖

判断：chat。直接回答，一个技能都不读。

## 示例 5：卡了

用户：怎么这么卡

判断：context。
动作：建议 `/context` 看哪块大 → 过 60% 就 `/dcp` → 还在 70% 以上就建议新开会话，给交接摘要：

```
用 novel-storyboard 继续。
项目目录：漫剧/第2章
已经做完：第 1～22 镜
下一步：第 23 镜起继续
注意：照原文逐段拆，不改编
```

## 示例 6：查资料

用户：这个模型现在还免费吗？

判断：web-search（纯插件路线）。直接调搜索工具，不读任何技能；回答写清来源和日期。

## 示例 7：点名

用户：用 secret-tool 把测试数据重置了

判断：用户点名 → 用 secret-tool，即使它在 `named_only` 里。按 secret-tool 自己的规矩先确认范围再动手。

## 示例 8：拿不准

用户：帮我弄个视频

判断：太宽，可能是普通视频提示词，也可能是打斗。问一句：“是要风景/产品这类普通视频，还是打斗燃战？”——不要两个技能都读。
