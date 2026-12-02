#!/usr/bin/env bash
# Point git at the repo's tracked hooks.
set -e
cd "$(git rev-parse --show-toplevel)"
git config core.hooksPath .githooks
echo "hooks installed: core.hooksPath=.githooks"
