<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Versions and update notes

The Lacerta desktop app shows Lexlab's version and latest update notes on its project page. It reads them from this repository's GitHub Releases (the newest release's tag is the version, its body is the notes), so a change that reaches `main` without a release is invisible there.

- Every change pushed to `main` that a user or admin could notice ships with a version bump and a release. Bump `version` in `package.json` and `package-lock.json` (`npm version <x.y.z> --no-git-tag-version`) in the same PR as the change.
- Patch (`1.4.0` → `1.4.1`) for fixes, wording and small additions. Minor (`1.4.0` → `1.5.0`) only for a new feature users or admins would name. Ask before a minor or major bump.
- After the merge, publish a GitHub release tagged `v<version>` on the merged `main` commit, marked latest. Give it a short plain title and 2–5 bullets written for the person reading them in Lacerta: what changed for users and admins, not file names or commit messages.
- Include changes merged since the previous release that never got their own notes.
- Skip the bump and the release for commits that change nothing a user or admin would see: configuration, documentation, `.env.example`, tests, tooling and these rules. Say in the reply that it was skipped and why.

# Deployments

Every Vercel build costs credits. `vercel.json` turns off deployments for every branch except `main`, and `scripts/vercel-ignore.sh` skips builds on `main` when only documentation changed.

- Push and merge as rarely as possible: one push and one merge per piece of work, with the version bump and any rule or doc edits in the same push. Ask before each push or merge.
- Do not push documentation-only or config-only commits on their own; keep them local until the next real change.
- PR branches get no Vercel preview and no build check, so run `npm run build` locally before asking to merge.
