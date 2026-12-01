#!/bin/sh
set -eu

here=$(cd "$(dirname "$0")" && pwd)
: "${NIX_STATE_HOME:?}" "${NIX_CACHE_HOME:?}" "${FONTCONFIG_FILE:?}" "${XDG_RUNTIME_DIR:?}"

apk add --no-cache nix
rm -f /etc/profile.d/nix-remote.sh

install -D -m 0644 "$here/nix.conf" /etc/nix/nix.conf

install -m 0644 "$here/nixpkgs-pin.env" /etc/nix/nixpkgs-pin.env
. "$here/nixpkgs-pin.env"
case "$NIXPKGS_COMMIT" in
  *[!0-9a-f]* | '') echo "nixpkgs-pin.env: NIXPKGS_COMMIT is not a commit id" >&2; exit 1 ;;
esac
if [ "${#NIXPKGS_COMMIT}" -ne 40 ]; then
  echo "nixpkgs-pin.env: NIXPKGS_COMMIT must be 40 hex digits" >&2
  exit 1
fi
case "$NIXPKGS_SNAPSHOT" in
  '')
    cat >&2 <<MSG
nixpkgs-pin.env: NIXPKGS_SNAPSHOT is empty. Open https://channels.nixos.org/$NIXPKGS_RELEASE,
which redirects to https://releases.nixos.org/nixos/<version>/<snapshot>/, and copy
<snapshot> into infrastructure/nix/nixpkgs-pin.env. Its git-revision must equal
NIXPKGS_COMMIT ($NIXPKGS_COMMIT); if it doesn't, move NIXPKGS_COMMIT too.
MSG
    exit 1 ;;
  *[!A-Za-z0-9._-]*) echo "nixpkgs-pin.env: NIXPKGS_SNAPSHOT is not a snapshot name" >&2; exit 1 ;;
esac
printf '{"version":2,"flakes":[{"from":{"type":"indirect","id":"nixpkgs"},"to":{"type":"github","owner":"NixOS","repo":"nixpkgs","rev":"%s"}}]}\n' \
  "$NIXPKGS_COMMIT" >/etc/nix/registry.json
chmod 0644 /etc/nix/registry.json

install -d -m 0755 "$(dirname "$FONTCONFIG_FILE")"
cat >"$FONTCONFIG_FILE" <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<!-- Generated at image build by infrastructure/nix/setup-image.sh. -->
<fontconfig>
  <dir>$NIX_STATE_HOME/profiles/imbatranim-base/share/fonts</dir>
  <dir>$NIX_STATE_HOME/profile/share/fonts</dir>
  <cachedir>$NIX_CACHE_HOME/fontconfig</cachedir>
  <alias><family>sans-serif</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>serif</family><prefer><family>DejaVu Serif</family></prefer></alias>
  <alias><family>monospace</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
</fontconfig>
EOF
chmod 0644 "$FONTCONFIG_FILE"

install -m 0644 "$here/profile.sh" /etc/profile.d/nix-apps.sh

# Firefox, installed per user from Nix, reads its enterprise policies here. Two preferences stop it starting a
# spare content process and a hidden new-tab page before they are needed: one window 519 to 439 MiB PSS
# (2026-11-24). "default" leaves both changeable in about:config. Any policy makes Firefox's settings say the
# browser is managed by an organization; the owner accepted that (2026-11-24).
install -D -m 0644 "$here/firefox-policies.json" /etc/firefox/policies/policies.json

install -d -o imbatranim -g imbatranim -m 0755 \
  /nix /nix/store /nix/var /nix/var/nix /nix/var/imbatranim \
  "$NIX_STATE_HOME" "$NIX_CACHE_HOME"

su -s /bin/sh imbatranim -c '
  set -eu
  mkdir -p "$NIX_STATE_HOME/profiles"
  nix profile add --profile "$NIX_STATE_HOME/profiles/imbatranim-base" \
    nixpkgs#dejavu_fonts nixpkgs#glibcLocalesUtf8
  nix store gc
  rm -rf "$NIX_CACHE_HOME"/*
'

index_dir=/usr/share/imbatranim/nix
snapshot_url="https://releases.nixos.org/nixos/${NIXPKGS_RELEASE#nixos-}/$NIXPKGS_SNAPSHOT"
install -d -m 0755 "$index_dir"
wget -q -O "$index_dir/git-revision" "$snapshot_url/git-revision"
if [ "$(cat "$index_dir/git-revision")" != "$NIXPKGS_COMMIT" ]; then
  echo "nixpkgs-pin.env: $NIXPKGS_SNAPSHOT was built from $(cat "$index_dir/git-revision"), not NIXPKGS_COMMIT ($NIXPKGS_COMMIT)" >&2
  exit 1
fi
wget -q -O "$index_dir/packages.json.br" "$snapshot_url/packages.json.br"
chmod 0644 "$index_dir/git-revision" "$index_dir/packages.json.br"

install -d -m 0755 "$(dirname "$XDG_RUNTIME_DIR")"
install -d -o imbatranim -g imbatranim -m 0700 "$XDG_RUNTIME_DIR"
