#!/bin/sh
set -e

: "${DB_PATH:=/home/imbatranim/.imbatranim/db.sqlite}"
: "${NOTES_DIR:=/home/imbatranim/notes}"
: "${CONFIGS_DIR:=/home/imbatranim/.imbatranim/configs}"

mkdir -p "$(dirname "$DB_PATH")" "$NOTES_DIR" "$CONFIGS_DIR"

if [ -n "${XDG_RUNTIME_DIR:-}" ]; then
  mkdir -p "$XDG_RUNTIME_DIR" && chmod 0700 "$XDG_RUNTIME_DIR" ||
    echo "entrypoint: cannot prepare XDG_RUNTIME_DIR=$XDG_RUNTIME_DIR; Linux apps won't start" >&2
fi

if [ -n "${NIX_STATE_HOME:-}" ] && [ ! -e "$NIX_STATE_HOME/profiles/imbatranim-base" ]; then
  echo "entrypoint: the Nix base profile is missing from /nix; Linux apps will have no fonts or locales. Recreate the Nix volume to get it from the image." >&2
fi

exec "$@"
