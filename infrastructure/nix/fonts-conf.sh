#!/bin/sh
# Prints the fonts file Linux apps read (FONTCONFIG_FILE); setup-image.sh writes it into the image.
# infrastructure/check-fonts.sh asks fontconfig what it answers.
set -eu
: "${NIX_STATE_HOME:?}" "${NIX_CACHE_HOME:?}"

cat <<EOF
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<!-- Generated at image build by infrastructure/nix/fonts-conf.sh. -->
<fontconfig>
  <dir>$NIX_STATE_HOME/profiles/imbatranim-base/share/fonts</dir>
  <dir>$NIX_STATE_HOME/profile/share/fonts</dir>
  <cachedir>$NIX_CACHE_HOME/fontconfig</cachedir>
  <!-- The names apps ask for: GTK 3 and 4 "Sans", "Adwaita Sans" and "Adwaita Mono", Qt "Sans Serif". A font installed
       under one of them still wins. -->
  <alias><family>sans-serif</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>sans</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>Sans Serif</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>system-ui</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>ui-sans-serif</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>Adwaita Sans</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>Cantarell</family><prefer><family>DejaVu Sans</family></prefer></alias>
  <alias><family>monospace</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
  <alias><family>ui-monospace</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
  <alias><family>Adwaita Mono</family><prefer><family>DejaVu Sans Mono</family></prefer></alias>
  <alias><family>serif</family><prefer><family>DejaVu Serif</family></prefer></alias>
  <alias><family>ui-serif</family><prefer><family>DejaVu Serif</family></prefer></alias>
  <!-- Any other name ends at DejaVu Sans. With no family to match, fontconfig goes by weight, and the only face here
       that is Regular (DejaVu Sans is Book) is DejaVu Math TeX Gyre, a serif for formulas. -->
  <match target="pattern"><edit name="family" mode="append_last"><string>DejaVu Sans</string></edit></match>
</fontconfig>
EOF
