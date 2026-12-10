#!/usr/bin/env bash
# Commit data/ (if changed) and push, rebasing over anything pushed meanwhile
# (someone may have tracked a place while the run was going).
set -e
git config user.name "trip-radar-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add data
if git diff --cached --quiet; then echo "No changes."; exit 0; fi
git commit -m "$1 $(date -u +'%Y-%m-%d %H:%M') UTC"
for i in 1 2 3; do
  git pull --rebase -X theirs origin main && git push && exit 0
  sleep 5
done
exit 1
