## Context limit

Context limit: stop working before this session reaches 150k tokens. Aim to stop by about 130k. Finish one plan step at a time. Before starting a step, judge whether it will fit. If it may not, or you cannot tell how much context is used, stop at the next safe point. Before stopping, update PROGRESS.md with what works, what is unfinished, the exact next action, and any running servers or uncommitted files. Then tell me to open a new session. Keep long output out of the chat, and use sub-agents for large reads.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
