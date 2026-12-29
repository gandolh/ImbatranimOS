#!/bin/sh
# Takes away what install.sh put on this machine. The home, with everybody's files in it, goes only when you say so.
set -eu

ACCOUNT=imbatranim
MARK="imbatranimOS desktop"
HOME_DIR=/home/imbatranim
UNIT=/etc/systemd/system/imbatranim.service

die() {
  echo "uninstall.sh: $*" >&2
  exit 1
}

home='' yes=0 dry_run=0
while [ $# -gt 0 ]; do
  case "$1" in
    --keep-home) home=keep ;;
    --delete-home) home=delete ;;
    --yes) yes=1 ;;
    --dry-run) dry_run=1 ;;
    -h | --help) echo "usage: uninstall.sh [--keep-home | --delete-home] [--yes] [--dry-run]"; exit 0 ;;
    *) echo "uninstall.sh: unknown option $1" >&2; exit 2 ;;
  esac
  shift
done
[ "$dry_run" = 1 ] || [ "$(id -u)" = 0 ] || die "run this as root. --dry-run needs no root."

if [ ! -t 0 ]; then
  [ -n "$home" ] || die "no terminal to ask on. Say --keep-home or --delete-home"
  [ "$yes" = 1 ] || [ "$dry_run" = 1 ] || die "no terminal to ask on. Give: --yes"
fi
if [ -z "$home" ]; then
  printf 'Delete %s too, with every file, note and setting of the desktop? Type delete to do it, or press Enter to keep it: ' "$HOME_DIR"
  IFS= read -r answer || answer=''
  if [ "$answer" = delete ]; then home=delete; else home=keep; fi
fi

ours=0
if [ "$(getent passwd "$ACCOUNT" | cut -d: -f5)" = "$MARK" ]; then ours=1; fi
[ "$home" = keep ] || [ "$ours" = 1 ] || [ ! -e "$HOME_DIR" ] || die "install.sh didn't make the account $ACCOUNT, so its home stays. Say --keep-home"

echo "This will:"
echo "- stop the service, and remove $UNIT"
echo "- remove /opt/imbatranim and /etc/imbatranim"
if [ "$home" = delete ]; then echo "- DELETE $HOME_DIR and the account $ACCOUNT. No copy is kept."; else echo "- keep $HOME_DIR and the account $ACCOUNT that owns it"; fi
echo "It leaves what came from the distribution, and /nix if there is one."
[ "$dry_run" = 0 ] || exit 0
if [ "$yes" = 0 ]; then
  printf 'Go on? [y/N] '
  IFS= read -r answer || answer=''
  case "$answer" in y | Y | yes) ;; *) echo "Nothing was changed."; exit 1 ;; esac
fi

if [ -e "$UNIT" ]; then
  if [ -d /run/systemd/system ]; then systemctl stop imbatranim.service; fi
  systemctl disable --quiet imbatranim.service
  rm -f "$UNIT"
  if [ -d /run/systemd/system ]; then systemctl daemon-reload; fi
fi
rm -rf /opt/imbatranim /etc/imbatranim
if [ "$home" = delete ]; then
  rm -rf --one-file-system "$HOME_DIR"
  if [ "$ours" = 1 ]; then userdel "$ACCOUNT"; fi
fi
echo "Done."
