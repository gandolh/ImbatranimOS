#!/bin/sh
# Installs imbatranimOS as a systemd service, built from this checkout. For Debian 13 and Ubuntu 26.04 on x86_64.
# It asks everything first, prints what it will do, and then runs alone. Running it again changes what is new and
# nothing else, so it is the update too. It installs neither Docker nor Nix.
set -eu

ACCOUNT=imbatranim
MARK="imbatranimOS desktop"
HOME_DIR=/home/imbatranim
PREFIX=/opt/imbatranim
SETTINGS_DIR=/etc/imbatranim
SETTINGS=$SETTINGS_DIR/imbatranim.env
UNIT=/etc/systemd/system/imbatranim.service
PACKAGES="ca-certificates curl xz-utils bzip2 git python3 make g++ libvips-tools dbus-daemon shared-mime-info"
# What the build reads, as infrastructure/Dockerfile copies it.
SOURCES=".npmrc package.json package-lock.json turbo.json apps packages vendor/domutils-compat marketplace infrastructure/entrypoint.sh"
# nobody:nogroup. The build runs what packages from npm bring, so it is neither root nor the desktop's account.
BUILDER=65534

here=$(cd "$(dirname "$0")" && pwd)
src=$(cd "$here/../.." && pwd)

usage() {
  cat <<'TEXT'
usage: install.sh [--url URL] [--listen ADDRESS] [--port PORT] [--browser-port PORT] [--yes] [--dry-run]

  --url URL            the address people open, such as http://localhost:8080 or https://desk.example.com
  --listen ADDRESS     which of this machine's addresses it answers on: 127.0.0.1, another one, or * for all
  --port PORT          the desktop's port
  --browser-port PORT  the Browser app's port
  --yes                don't ask before it starts
  --dry-run            print what it would do, and stop. Needs no root

What isn't given is asked. An earlier install's answers are kept. Without a terminal every answer must be
given or kept, and --yes too.
TEXT
}

die() {
  echo "install.sh: $*" >&2
  exit 1
}

# --- The answers -----------------------------------------------------------------------------------------------------

url='' listen='' port='' browser_port='' yes=0 dry_run=0
while [ $# -gt 0 ]; do
  case "$1" in
    --url | --listen | --port | --browser-port)
      [ $# -ge 2 ] && [ -n "$2" ] || { echo "install.sh: $1 needs a value" >&2; exit 2; }
      case "$1" in
        --url) url=$2 ;;
        --listen) listen=$2 ;;
        --port) port=$2 ;;
        --browser-port) browser_port=$2 ;;
      esac
      shift ;;
    --yes) yes=1 ;;
    --dry-run) dry_run=1 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "install.sh: unknown option $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

[ "$dry_run" = 1 ] || [ "$(id -u)" = 0 ] || die "run this as root (it makes an account and a service). --dry-run needs no root."

# An earlier install's answer, or nothing.
kept() {
  [ -r "$SETTINGS" ] || return 0
  sed -n "s/^$1=//p" "$SETTINGS" | tail -n 1
}
: "${url:=$(kept FRONTEND_URL)}" "${listen:=$(kept LISTEN_ADDRESS)}"
: "${port:=$(kept PORT)}" "${browser_port:=$(kept BROWSER_PROXY_PORT)}"

# ask NAME QUESTION DEFAULT: puts the answer into $answer.
missing=''
ask() {
  if [ ! -t 0 ]; then
    missing="$missing $1"
    answer=$3
    return
  fi
  printf '%s [%s]: ' "$2" "$3"
  IFS= read -r answer || die "no answer"
  [ -n "$answer" ] || answer=$3
}
[ -n "$listen" ] || { ask --listen "Which address of this machine should it answer on? 127.0.0.1 is this machine alone, * is all" 127.0.0.1; listen=$answer; }
[ -n "$port" ] || { ask --port "The desktop's port" 8080; port=$answer; }
[ -n "$browser_port" ] || { ask --browser-port "The Browser app's port" 8081; browser_port=$answer; }
[ -n "$url" ] || { ask --url "The address people will open" "http://localhost:$port"; url=$answer; }
if [ ! -t 0 ] && [ "$yes" = 0 ] && [ "$dry_run" = 0 ]; then missing="$missing --yes"; fi
[ -z "$missing" ] || die "no terminal to ask on. Give:$missing"

# Each is checked letter by letter first: they go into a file that systemd reads line by line.
case "$listen" in
  '*') ;;
  *[!0-9A-Fa-f.:]*) die "--listen takes an IP address or *, not \"$listen\"" ;;
  *.*.*.* | *:*) ;;
  *) die "--listen takes an IP address or *, not \"$listen\"" ;;
esac
check_port() {
  case "$2" in '' | *[!0-9]* | 0* | ??????*) die "$1 takes a port, not \"$2\"" ;; esac
  # Below 1024 needs a right that the service doesn't have.
  [ "$2" -ge 1024 ] && [ "$2" -le 65535 ] || die "$1 takes a port from 1024 to 65535, not $2"
}
check_port --port "$port"
check_port --browser-port "$browser_port"
[ "$port" != "$browser_port" ] || die "the desktop and the Browser app need two different ports"
case "$url" in *[!A-Za-z0-9.:/_-]*) die "--url takes http:// or https://, a name and a port, not \"$url\"" ;; esac
printf '%s\n' "$url" | grep -Eq '^https?://[A-Za-z0-9._-]+(:[0-9]{1,5})?$' ||
  die "--url takes http:// or https://, a name and a port, with nothing after them, not \"$url\""

# --- What is there ---------------------------------------------------------------------------------------------------

[ "$(uname -s) $(uname -m)" = "Linux x86_64" ] || die "this is for Linux on x86_64, not $(uname -s) on $(uname -m)"
command -v apt-get >/dev/null && command -v systemctl >/dev/null || die "this needs apt and systemd (Debian 13 or Ubuntu 26.04)"

read -r node_sha node_file <"$here/node.sha256"
node_version=$(cat "$src/.nvmrc")
[ "$node_file" = "node-v$node_version-linux-x64.tar.xz" ] || die "node.sha256 is for $node_file, and .nvmrc asks for $node_version"

# The account must be one that an earlier run made. Anybody else's would get a server on it, and its rights.
have_account=0
if entry=$(getent passwd "$ACCOUNT"); then
  have_account=1
  [ "$(echo "$entry" | cut -d: -f5)" = "$MARK" ] && [ "$(echo "$entry" | cut -d: -f3)" != 0 ] ||
    die "there is already an account named $ACCOUNT, and this script didn't make it. The service needs one of its own."
  groups=$(id -Gn "$ACCOUNT")
  [ "$groups" = "$ACCOUNT" ] || die "the account $ACCOUNT is in other groups too ($groups). Take it out of them: the desktop would have their rights."
elif [ -e "$HOME_DIR" ] || [ -L "$HOME_DIR" ]; then
  die "$HOME_DIR is there already, and no account named $ACCOUNT. Move it away first."
fi

lacking=''
for package in $PACKAGES; do
  [ "$(dpkg-query -W -f '${db:Status-Status}' "$package" 2>/dev/null || true)" = installed ] || lacking="$lacking $package"
done

# --- The plan --------------------------------------------------------------------------------------------------------

echo "This will:"
[ -z "$lacking" ] || echo "- install from the distribution:$lacking"
[ "$have_account" = 1 ] || echo "- make the account $ACCOUNT, which can't sign in to this machine, with the home $HOME_DIR"
echo "- put Node $node_version from nodejs.org into $PREFIX/node, unless it is there"
echo "- build the desktop from $src as nobody, which downloads its packages from npm, and put it into $PREFIX/app, unless this version is there"
echo "- write $SETTINGS and $UNIT, and start the service now and with the machine"
echo "It will answer on $listen, port $port (the desktop) and port $browser_port (the Browser app), and people open $url."
case "$listen" in
  127.* | ::1) ;;
  *) echo "Careful: others on the network reach it there over plain http, and can read along. An https proxy on this machine is safer (infrastructure/README.md)." ;;
esac
if [ -f "$UNIT" ]; then echo "If anything is new, the service starts again, and what is open on the desktop closes."; fi
[ "$dry_run" = 0 ] || exit 0
if [ "$yes" = 0 ]; then
  printf 'Go on? [y/N] '
  IFS= read -r answer || answer=''
  case "$answer" in y | Y | yes) ;; *) echo "Nothing was changed."; exit 1 ;; esac
fi

# --- From here on it runs alone --------------------------------------------------------------------------------------

umask 022
work=$(mktemp -d /var/tmp/imbatranim-install.XXXXXX)
trap 'rm -rf "$work"' EXIT
trap 'exit 130' INT TERM HUP
chmod 0711 "$work"

if [ -n "$lacking" ]; then
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  # shellcheck disable=SC2086 # a list of names
  apt-get install -y -qq --no-install-recommends $lacking >/dev/null
fi

if [ "$have_account" = 0 ]; then
  useradd --system --user-group --create-home --home-dir "$HOME_DIR" --shell /bin/bash --comment "$MARK" "$ACCOUNT"
fi
# Its password is locked. The end date in 1970 also refuses ssh with a key that somebody put into the home: that shell
# would be outside the service's wall. A service needs neither. `useradd --system` drops an end date, so it comes here.
if [ "$(getent shadow "$ACCOUNT" | cut -d: -f8)" != 1 ]; then usermod --expiredate 1970-01-02 "$ACCOUNT"; fi
if [ "$(stat -c %a "$HOME_DIR")" != 700 ]; then chmod 0700 "$HOME_DIR"; fi
install -d -m 0755 "$PREFIX"
# There while something is new and the service hasn't started with it, so a run that was cut off is finished by the next.
new_since_start=$PREFIX/.new-since-start

# swap FROM TO: put a folder in another's place.
swap() {
  : >"$new_since_start"
  rm -rf "$2.old"
  if [ -e "$2" ]; then mv "$2" "$2.old"; fi
  mv "$1" "$2"
  rm -rf "$2.old"
}

if [ "$("$PREFIX/node/bin/node" --version 2>/dev/null || true)" != "v$node_version" ]; then
  echo "Node $node_version..."
  curl -fsSL --proto '=https' -o "$work/$node_file" "https://nodejs.org/dist/v$node_version/$node_file"
  echo "$node_sha  $work/$node_file" | sha256sum --check --quiet || die "the Node that came isn't the one node.sha256 names"
  rm -rf "$PREFIX/node.new"
  mkdir "$PREFIX/node.new"
  tar -xJf "$work/$node_file" -C "$PREFIX/node.new" --strip-components=1 --no-same-owner
  swap "$PREFIX/node.new" "$PREFIX/node"
fi

# shellcheck disable=SC2086 # a list of names
tar -cf "$work/source.tar" -C "$src" --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --mode=u=rwX,go=rX \
  --exclude=node_modules --exclude=dist --exclude=.turbo --exclude=coverage --exclude='.env' --exclude='.env.*' \
  --exclude=apps/docs --exclude=apps/wayland-host $SOURCES
stamp="$(sha256sum <"$work/source.tar" | cut -d' ' -f1) node $node_version"

if [ "$(cat "$PREFIX/app/.built-from" 2>/dev/null || true)" != "$stamp" ]; then
  echo "Building, which takes some minutes..."
  build=$work/build
  install -d -m 0700 -o "$BUILDER" -g "$BUILDER" "$build"
  chmod 0644 "$work/source.tar"
  setpriv --reuid="$BUILDER" --regid="$BUILDER" --clear-groups --no-new-privs --inh-caps=-all --bounding-set=-all \
    env -i HOME="$build" TMPDIR="$build" PATH="$PREFIX/node/bin:/usr/bin:/bin" LANG=C.UTF-8 CI=1 \
    TURBO_TELEMETRY_DISABLED=1 VITE_BASE=/ VITE_API_URL=/api \
    sh -eu -c '
      cd "$HOME"
      mkdir src prod
      tar -xf "$1" -C src
      # The packages that run on the machine, without what only the build needs.
      (cd src && find . -name package.json -o -path "./vendor/domutils-compat/*" -o -name .npmrc -o -name package-lock.json) |
        tar -cf - -C src --no-recursion -T - | tar -xf - -C prod
      (cd src && npm ci --no-audit --no-fund && npx turbo build)
      (cd prod && npm ci --no-audit --no-fund --omit=dev --workspace=backend)
    ' build "$work/source.tar" >"$work/build.log" 2>&1 </dev/null || {
    tail -n 40 "$work/build.log" >&2
    die "the build failed. The desktop that was installed before is as it was."
  }

  new=$PREFIX/app.new
  rm -rf "$new"
  mkdir -p "$new/apps/backend" "$new/vendor"
  # As root, out of a folder of nobody's: links are copied as links, and no owner or special bit comes along.
  copy() { cp -R --no-dereference --no-preserve=ownership,timestamps "$1" "$2"; }
  copy "$build/prod/node_modules" "$new/node_modules"
  if [ -d "$build/prod/apps/backend/node_modules" ]; then copy "$build/prod/apps/backend/node_modules" "$new/apps/backend/node_modules"; fi
  copy "$build/src/apps/backend/dist" "$new/apps/backend/dist"
  copy "$build/src/apps/backend/package.json" "$new/apps/backend/package.json"
  copy "$build/src/apps/core/dist" "$new/public"
  copy "$build/src/vendor/domutils-compat" "$new/vendor/domutils-compat"
  copy "$build/src/marketplace" "$new/marketplace"
  copy "$build/src/package.json" "$new/package.json"
  copy "$build/src/infrastructure/entrypoint.sh" "$new/entrypoint.sh"
  chmod -R u=rwX,go=rX "$new"
  chmod 0755 "$new/entrypoint.sh"
  echo "$stamp" >"$new/.built-from"
  swap "$new" "$PREFIX/app"
fi

# put FROM TO MODE: write a file when it isn't there or says something else.
put() {
  if [ "$(stat -c %a "$2" 2>/dev/null || true)" = "$3" ] && cmp -s "$1" "$2"; then return; fi
  : >"$new_since_start"
  install -m "$3" "$1" "$2.new"
  mv "$2.new" "$2"
}

# The four answers replace their lines, where they stand. Every other line, a person's own too, stays.
install -d -m 0755 "$SETTINGS_DIR"
fresh=0
[ -f "$SETTINGS" ] || fresh=1
umask 077
if [ "$fresh" = 1 ]; then
  cat >"$work/settings" <<TEXT
# imbatranimOS's settings. After a change: systemctl restart imbatranim
# What else can stand here is in infrastructure/README.md.
# The first visit asks for this token, so nobody else on this machine or its network claims the desktop first.
SETUP_TOKEN=$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')
TEXT
else
  cat "$SETTINGS" >"$work/settings"
fi
# No answer holds a letter that sed reads as its own: they were checked above.
answer_line() {
  if grep -q "^$1=" "$work/settings"; then sed -i "s|^$1=.*|$1=$2|" "$work/settings"; else echo "$1=$2" >>"$work/settings"; fi
}
answer_line FRONTEND_URL "$url"
answer_line LISTEN_ADDRESS "$listen"
answer_line PORT "$port"
answer_line BROWSER_PROXY_PORT "$browser_port"
umask 022
put "$work/settings" "$SETTINGS" 600
put "$here/imbatranim.service" "$UNIT" 644

systemctl enable --quiet imbatranim.service
news=0
if [ -e "$new_since_start" ]; then news=1; fi
if [ -d /run/systemd/system ]; then
  systemctl daemon-reload
  if [ "$news" = 1 ]; then systemctl restart imbatranim.service; else systemctl start imbatranim.service; fi
  case "$listen" in '*') at=127.0.0.1 ;; *:*) at="[$listen]" ;; *) at=$listen ;; esac
  tries=0
  until curl -fsS -o /dev/null "http://$at:$port/health" 2>/dev/null; do
    tries=$((tries + 1))
    [ "$tries" -lt 60 ] || die "the service doesn't answer. See: journalctl -u imbatranim -n 50"
    sleep 1
  done
  echo "It runs. Open $url"
else
  echo "systemd doesn't run here, so nothing was started. The service starts with the machine."
fi
rm -f "$new_since_start"
[ "$news" = 1 ] || echo "Nothing was new."
if [ "$fresh" = 1 ]; then echo "The first visit asks for the setup token: $(kept SETUP_TOKEN)"; fi
