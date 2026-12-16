---
name: draftferry-teletype
description: Prepare a Markdown article, save a Teletype draft, or publish and verify an article on a specified Teletype blog through CDP.
---

# DraftFerry for Teletype

Follow the [DraftFerry workflow](../../SKILL.md). Use the English Teletype interface. The command reads the saved account and dotenv file from the local profile. Set `DRAFTFERRY_TELETYPE_CDP_URL` or use the shared `CDP_URL`.

Run from the DraftFerry directory. Omit both mode flags to prepare locally.

```sh
node platforms/draftferry-teletype/scripts/publish.mjs --account example --input artifacts/article.md --draft
```

The editor autosaves. The draft command opens publication settings to obtain the saved URL, then reopens the editor and checks the title, text, formatting and links. Use `--draft-url https://teletype.in/@example/editor/ID` to check an existing draft without overwriting it.

Use `--publish` only for an explicit request to publish publicly. Include the saved draft URL when continuing from a draft. The publisher uses the default article slug, checks public visibility and verifies the resulting article anonymously. After an interrupted run, check the blog, drafts and receipt under `artifacts/teletype/` before retrying.

Use text and links. Images, custom canonical URLs and editor formatting that fails verification require manual review.
