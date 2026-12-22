<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Rules for autonomous agents (Paperclip / CI workers)

Applies to any agent opening PRs here without a human watching.

- One task per PR. Branch `chore|fix|feat/<issue>-<slug>`. Never push to `main`.
- Run `corepack pnpm test` and `corepack pnpm build` before opening the PR. Quote the result in the PR body.
- Never touch: `.github/workflows/**`, `src/db/migrations/**`, `wrangler.toml*`, secrets, `.env*`, or anything under `src/lib/tax/` (tax maths is test-first, human-reviewed).
- Never commit personal data, account/database IDs or receipt images (public repo).
- **Merge rule:** an agent may merge its own PR only if the diff is docs-only (`*.md`, `docs/**`, `wiki/**`, `CHANGELOG.md` text) AND all required checks are green. Use `gh pr merge --squash --auto`. Any other change: open the PR and stop; a human merges.
- If unsure, stop and say what you need. Do not guess on tax or money behaviour.
