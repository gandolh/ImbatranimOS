#!/bin/sh
# Asks fontconfig which font each name gets with the file nix/fonts-conf.sh prints. It needs `fc-match` and the base
# profile's fonts, which the dev container has (README.md, "The fonts file"). Anywhere else it checks nothing, says so
# and fails.
set -eu

here=$(cd "$(dirname "$0")" && pwd)

nothing() {
  echo "NOTHING WAS CHECKED: $1. infrastructure/README.md has the command for the dev container." >&2
  exit 2
}
command -v fc-match >/dev/null || nothing "there is no fc-match here"
[ -n "${NIX_STATE_HOME:-}" ] || nothing "NIX_STATE_HOME is not set"
fonts=$NIX_STATE_HOME/profiles/imbatranim-base/share/fonts
[ -d "$fonts" ] || nothing "there are no fonts in $fonts"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
checked=0
failed=0

# Each file has its own cache: a scan rule only works on fonts no cache holds yet.
generate() {
  mkdir "$tmp/$1"
  NIX_CACHE_HOME=$tmp/$1 sh "$here/nix/fonts-conf.sh" >"$tmp/$1/fonts.conf"
}

# expect <what is asked> <fonts file> <fc-match's pattern> <the face it should answer>
expect() {
  checked=$((checked + 1))
  got=$(FONTCONFIG_FILE=$2 fc-match -f '%{family[0]} %{style[0]}' "$3")
  if [ "$got" != "$4" ]; then
    failed=$((failed + 1))
    echo "FAIL $1: got $got, wanted $4"
  fi
}

generate plain
plain=$tmp/plain/fonts.conf

# names <family> <another generic name> <name>...
names() {
  family=$1
  next=$2
  shift 2
  for name; do
    # fc-match reads a bare hyphen as the start of a size.
    asked=$(printf '%s' "$name" | sed 's/-/\\-/g')
    expect "$name" "$plain" "$asked" "$family Book"
    # Alone, a name with no rule of its own ends at DejaVu Sans all the same, by the last rule. With another name behind
    # it, that one wins.
    expect "$name, then $next" "$plain" "$asked,$next" "$family Book"
  done
}
names "DejaVu Sans" serif sans-serif sans "Sans Serif" system-ui ui-sans-serif "Adwaita Sans" Cantarell
names "DejaVu Sans Mono" serif monospace ui-monospace "Adwaita Mono"
names "DejaVu Serif" monospace serif ui-serif

expect "an unknown name" "$plain" "No Such Font" "DejaVu Sans Book"
expect "an unknown name in italic" "$plain" "No Such Font:italic" "DejaVu Sans Oblique"
expect "Sans in bold" "$plain" "Sans:bold" "DejaVu Sans Bold"
for face in "DejaVu Serif Book" "DejaVu Sans Mono Book" "DejaVu Math TeX Gyre Regular"; do
  expect "${face% *}, by its own name" "$plain" "${face% *}" "$face"
done

# A font the person installs under one of the names wins over its rule. The image holds DejaVu only, so its serif
# stands in under the other name.
for name in "Adwaita Sans" "Adwaita Mono" Cantarell; do
  generate "$name"
  cat >"$tmp/$name.conf" <<EOF
<fontconfig>
  <match target="scan">
    <test name="family"><string>DejaVu Serif</string></test>
    <edit name="family" mode="assign"><string>$name</string></edit>
  </match>
  <include>$tmp/$name/fonts.conf</include>
</fontconfig>
EOF
  expect "$name, installed" "$tmp/$name.conf" "$name" "$name Book"
done

echo "$checked answers checked, $failed wrong"
[ "$failed" -eq 0 ]
