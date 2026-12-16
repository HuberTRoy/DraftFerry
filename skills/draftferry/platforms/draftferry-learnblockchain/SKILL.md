---
name: draftferry-learnblockchain
description: 为登链社区准备中文 Markdown 技术文章，核对账号、分类和标签，通过已登录的浏览器发布并检查公开链接。
---

# 登链社区

遵循 [DraftFerry 分发流程](../../SKILL.md)。本站使用中文标题、正文与摘要。多平台分发遇到英文原稿时，单独准备中文版本，保留技术术语、代码和引用，核对译文后再使用。命令只检查标题和正文是否含汉字，不自动翻译。

在 DraftFerry 目录运行。默认只生成本地预览。浏览器使用本地配置的账号和 dotenv 中的 `DRAFTFERRY_LEARNBLOCKCHAIN_CDP_URL` 或 `CDP_URL`。

```sh
node platforms/draftferry-learnblockchain/scripts/publish.mjs --input artifacts/article-zh.md
```

用户明确要求公开发布后，指定站内分类、至少一个已有标签和准确的文章类型。可重复传入 `--tag`。AI 生成稿默认选“AI创作”。只有作者确认的原创稿使用“原创”。需注明原文的翻译、转载、规范链接、图片及私密草稿请在站内手动处理。

```sh
node platforms/draftferry-learnblockchain/scripts/publish.mjs --input artifacts/article-zh.md \
  --account Example --category 以太坊 --tag 以太坊 --type AI创作 --publish
```

返回 `pending_review` 表示作者后台显示审核中。返回 `public_unverified`，表示登录状态下已核对内容，匿名可见性待查。保留回执和文章地址，切勿重复提交。
