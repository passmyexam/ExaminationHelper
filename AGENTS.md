# Agent Instructions

"Tag" below means a tab in our team Google Doc "AI4Examination".

This is a friendly prompt from another owner of this project, please take care of the tag “Brainstorm” to understand what we want every time. And we will update our design here to let you understand what you need to do.

Please record any security vulnerabilities in the tag “security”, whatever the vulnerabilities are about the public key in our organization, any risks that others may see our source code and steal it or any frontend, backend and db’s vulnerabilities. We do not have enough tokens to deal with these now. But we must fix them to protect our copyrights in the future. Please record them in tag “security”.

Always create every new branch from “dev”. Use “dev” as the template for each branch. Exception: create publishing branches named “publish-YYYYMMDD” from “gh-pages”, not “dev”. They need no tag and merge only into “gh-pages” through a pull request.

## Branches and doc tags

1. One feature has one branch and one tag, with exactly the same name: `#<number>-<short-name>`, for example `#4-Answer-Check`. Use the next unused number across both branches and tags.
2. Before you start, check that both exist. If the tag is missing, create it in the doc. If the branch is missing, create it from “dev”. If you cannot open or edit the doc, stop and tell the user the exact tag name to create.
3. Read the matching tag before you write code. Before you open a pull request, update that tag with what changed, how to test it and what is still open.
4. Merge feature branches into “dev” through a pull request. Do not push directly to “main”, “dev” or “gh-pages”.
5. Tags that need no branch: “Start”, “Brainstorm”, “Task”, “security”, “#3-組織、部署與維運”, “Prompt 1 · 复习指令改写”, “Base LLM · 免费 API 与分块策略”, “实测问题与改进方案” and other notes. Branches that need no tag: “main”, “dev” and “gh-pages”.
6. Never rename or delete a branch or a tag without asking the user.
