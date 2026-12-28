#!/bin/sh
# A separate copy of the project for one builder, on its own local branch, sharing the installed packages.
#   sh tests/ipad/workspace.sh orders      ->  /work/orders on branch ipad-orders
cd "$(dirname "$0")/../.." || exit 1
mkdir -p /work
git worktree add -q -B "ipad-$1" "/work/$1" HEAD || exit 1
cp -al node_modules "/work/$1/node_modules"
cp -al ipad/node_modules "/work/$1/ipad/node_modules"
echo "/work/$1"
