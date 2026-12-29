#!/bin/sh
# Checks install.sh and uninstall.sh by running them for real, as root, in a throwaway Debian 13 container: it makes and
# deletes the account and its home. It takes some minutes, for the build. How to start it is in infrastructure/README.md.
# A container has no systemd running, so the start of the service is the one step it can't see.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
[ -e /.dockerenv ] && [ "$(id -u)" = 0 ] && [ ! -d /run/systemd/system ] ||
  { echo "check-install.sh: only as root in a throwaway container: it deletes /home/imbatranim" >&2; exit 2; }
[ ! -e /home/imbatranim ] && [ ! -e /opt/imbatranim ] || { echo "check-install.sh: there is an install here already" >&2; exit 2; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failed=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; failed=1; }
same() { if [ "$2" = "$3" ]; then ok "$1"; else bad "$1: $2, not $3"; fi; }

# Everything that an install writes: kind, mode, owner, time, size, a link's target, and what is in it.
listing() {
  find /opt/imbatranim /etc/imbatranim /etc/systemd/system /home/imbatranim -printf '%y %m %u:%g %T@ %s %p %l\n' 2>/dev/null | sort
  find /opt/imbatranim /etc/imbatranim /etc/systemd/system /home/imbatranim -type f -exec sha256sum {} + 2>/dev/null | sort -k 2
  sha256sum /etc/passwd /etc/shadow /etc/group
  dpkg-query -W | sha256sum
  ls -A /var/tmp
}

# refuses NAME WORDS ARGUMENTS...: it ends with a failure that says WORDS, and nothing was written.
refuses() {
  name=$1 words=$2
  shift 2
  if sh "$here/install.sh" "$@" </dev/null >"$work/out" 2>&1; then bad "$name: it went on"
  elif ! grep -qF -- "$words" "$work/out"; then bad "$name: it said $(tail -n 1 "$work/out")"
  elif [ -e /opt/imbatranim ] || [ -e /etc/imbatranim ] || getent passwd imbatranim >"$work/who" && [ ! -s "$work/expected" ]; then bad "$name: it wrote something"
  else ok "$name"; fi
}
: >"$work/expected"

echo "--- what it refuses"
refuses "no answers and no terminal" "no terminal to ask on. Give: --listen --port --browser-port --url --yes"
refuses "every answer but the go-ahead" "Give: --yes" --listen 127.0.0.1 --port 8080 --browser-port 8081 --url http://localhost:8080
set -- --port 8080 --browser-port 8081 --yes
refuses "a name to listen on" "--listen takes an IP address" --listen localhost --url http://localhost:8080 "$@"
refuses "a second line in the address" "--url takes" --listen 127.0.0.1 --url "http://localhost
SETUP_TOKEN=mine" "$@"
refuses "a second line in the listen address" "--listen takes an IP address" --listen "127.0.0.1
PORT=1" --url http://localhost:8080 "$@"
refuses "an address with a path" "--url takes" --listen 127.0.0.1 --url https://desk.example.com/os "$@"
refuses "a port that needs root" "from 1024 to 65535" --listen 127.0.0.1 --url http://localhost --port 80 --browser-port 8081 --yes
refuses "one port for both" "two different ports" --listen 127.0.0.1 --url http://localhost --port 8080 --browser-port 8080 --yes
set -- --listen 127.0.0.1 --port 8080 --browser-port 8081 --url http://localhost:8080 --yes
echo expected >"$work/expected"
useradd --create-home imbatranim
refuses "an account that a person made" "this script didn't make it" "$@"
userdel -r imbatranim 2>/dev/null
useradd --no-create-home --comment "imbatranimOS desktop" --groups sudo imbatranim
refuses "its own account, once somebody gave it sudo" "is in other groups too" "$@"
userdel imbatranim
: >"$work/expected"
mkdir /home/imbatranim
refuses "a home that nobody owns up to" "is there already" "$@"
rmdir /home/imbatranim
sh "$here/install.sh" --dry-run "$@" </dev/null >"$work/out" 2>&1 && [ ! -e /opt/imbatranim ] && ! getent passwd imbatranim >/dev/null &&
  ok "a dry run says what it would do and does nothing" || bad "the dry run: $(tail -n 1 "$work/out")"

echo "--- the first install"
sh "$here/install.sh" "$@" </dev/null >"$work/first" 2>&1 || { cat "$work/first"; exit 1; }
listing >"$work/after-first"
same "the account can't sign in: its password" "$(getent shadow imbatranim | cut -d: -f2)" "!"
same "the account can't sign in: the day it ended" "$(getent shadow imbatranim | cut -d: -f8)" 1
same "the account is in no other group" "$(id -Gn imbatranim)" imbatranim
same "nobody else enters the home" "$(stat -c '%a %U' /home/imbatranim)" "700 imbatranim"
same "nobody but root reads the settings" "$(stat -c '%a %U' /etc/imbatranim/imbatranim.env)" "600 root"
same "the desktop can't write to its own program" "$(find /opt/imbatranim \( ! -user root -o -perm /022 \) ! -type l -print -quit)" ""
same "the service starts with the machine" "$(readlink /etc/systemd/system/multi-user.target.wants/imbatranim.service)" /etc/systemd/system/imbatranim.service
same "the setup token has 32 letters" "$(sed -n 's/^SETUP_TOKEN=//p' /etc/imbatranim/imbatranim.env | tr -d '0-9a-f' | wc -c) $(sed -n 's/^SETUP_TOKEN=//p' /etc/imbatranim/imbatranim.env | wc -c)" "1 33"

echo "--- the second"
sh "$here/install.sh" --yes </dev/null >"$work/second" 2>&1 || { cat "$work/second"; exit 1; }
listing >"$work/after-second"
if diff "$work/after-first" "$work/after-second" >"$work/diff"; then ok "changes nothing ($(wc -l <"$work/after-first") lines)"; else bad "changed something:"; head -n 20 "$work/diff"; fi
grep -qx "Nothing was new." "$work/second" && ok "and says so" || bad "doesn't say that nothing was new"

echo "--- another answer, beside a line of one's own"
echo "TRUST_PROXY=true" >>/etc/imbatranim/imbatranim.env
before=$(grep SETUP_TOKEN= /etc/imbatranim/imbatranim.env)
sh "$here/install.sh" --port 8090 --yes </dev/null >"$work/third" 2>&1 || { cat "$work/third"; exit 1; }
same "the settings" "$(grep -v '^#' /etc/imbatranim/imbatranim.env | sort | tr '\n' ' ')" \
  "BROWSER_PROXY_PORT=8081 FRONTEND_URL=http://localhost:8080 LISTEN_ADDRESS=127.0.0.1 PORT=8090 $before TRUST_PROXY=true "

echo "--- the uninstall"
echo "dear world" >/home/imbatranim/letter.txt
if sh "$here/uninstall.sh" --yes </dev/null >"$work/out" 2>&1; then bad "it went on without a word about the home"; else ok "asks about the home"; fi
sh "$here/uninstall.sh" --keep-home --yes </dev/null >"$work/out" 2>&1 || { cat "$work/out"; exit 1; }
same "keeps the home" "$(cat /home/imbatranim/letter.txt) $(stat -c %U /home/imbatranim)" "dear world imbatranim"
same "leaves nothing else" "$(ls -d /opt/imbatranim /etc/imbatranim /etc/systemd/system/imbatranim.service /etc/systemd/system/multi-user.target.wants/imbatranim.service 2>/dev/null)" ""
sh "$here/uninstall.sh" --delete-home --yes </dev/null >"$work/out" 2>&1 || { cat "$work/out"; exit 1; }
same "deletes the home and the account when told to" "$(ls -d /home/imbatranim 2>/dev/null) $(getent passwd imbatranim)" " "

[ "$failed" = 0 ] && echo "All good." || echo "Something failed."
exit "$failed"
