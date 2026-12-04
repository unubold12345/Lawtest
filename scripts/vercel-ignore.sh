#!/bin/bash
# Vercel "Ignored Build Step" (vercel.json → ignoreCommand).
# Exit 0 = skip this build. Exit 1 = build. Anything uncertain builds.
#
# Skips: every branch except main, and pushes to main that change only documentation
# (*.md, .env.example, .gitignore).

ref="${VERCEL_GIT_COMMIT_REF:-}"
if [ -n "$ref" ] && [ "$ref" != "main" ]; then
  echo "skip: branch '$ref' is not main"
  exit 0
fi

# Compare with the last successful deployment when Vercel names it and the clone has it;
# otherwise with the previous commit.
base="${VERCEL_GIT_PREVIOUS_SHA:-}"
if [ -z "$base" ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  base="HEAD^"
fi
if ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  echo "build: no earlier commit to compare with"
  exit 1
fi

changed="$(git diff --name-only "$base" HEAD)" || { echo "build: git diff failed"; exit 1; }
if [ -z "$changed" ]; then
  echo "build: no changed files found"
  exit 1
fi

while IFS= read -r file; do
  case "$file" in
    *.md | .env.example | .gitignore) ;;
    *) echo "build: $file changed"; exit 1 ;;
  esac
done <<< "$changed"

echo "skip: only documentation changed"
exit 0
