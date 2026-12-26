#!/bin/sh
# Says whether a container on this host may make a user namespace, under Docker's default seccomp profile and under the
# one beside this script, which nothing else uses (corpus/wiki/research-chromium-sandbox.md). Run it on the host. It
# asks nothing, downloads nothing and changes no setting, and its containers remove themselves.
# The profile is seccomp/default.json of moby/profiles v0.3.0 (Apache License 2.0) with four rules added at its end.
set -eu

here=$(cd "$(dirname "$0")" && pwd)
profile=$here/check-user-namespaces.seccomp.json

nothing() {
  echo "NOTHING WAS CHECKED: $1." >&2
  exit 2
}
[ -r "$profile" ] || nothing "$profile is missing"
command -v docker >/dev/null || nothing "there is no docker here"
docker version >/dev/null 2>&1 || nothing "Docker doesn't answer"

image=
for name in imbatranimos:1.0 infrastructure-dev:latest; do
  if docker image inspect "$name" >/dev/null 2>&1; then
    image=$name
    break
  fi
done
[ -n "$image" ] || nothing "neither imbatranimos:1.0 nor infrastructure-dev:latest is on this host"

# The production image declares /nix and the home as volumes. In memory they cost the host no copy of the image's /nix.
in_container() {
  docker run --rm --pull never --network none --user 1000:1000 --tmpfs /nix --tmpfs /home/imbatranim \
    --entrypoint /bin/sh "$@"
}

# A host can let a program make the namespace and then refuse it every right inside, as Ubuntu does. So the second
# question is chroot, which a program outside a namespace of its own may not do and Chromium's sandbox does inside one.
# shellcheck disable=SC2016 # the container's shell expands it
question='
  if ! unshare -U true 2>/dev/null; then echo no
  elif unshare -Ur chroot / /bin/true 2>/dev/null; then echo yes
  else echo "yes, but it has no rights inside, so Chromium'\''s sandbox would not work"; fi'

answer() {
  label=$1
  shift
  said=$(in_container "$@" "$image" -c "$question") || nothing "the container for \"$label\" didn't run"
  echo "$label: $said"
}

echo "May a process in a container make a user namespace? (asked in $image)"
answer "Docker's default profile"
answer "The trial's profile" --security-opt "seccomp=$profile"

# shellcheck disable=SC2016
in_container "$image" -c '
  echo "The kernel: $(uname -r)"
  for name in user.max_user_namespaces kernel.unprivileged_userns_clone kernel.apparmor_restrict_unprivileged_userns \
    kernel.apparmor_restrict_unprivileged_userns_force; do
    value=$(cat "/proc/sys/$(echo "$name" | tr . /)" 2>/dev/null) || value="not there, or not readable"
    echo "  $name: $value"
  done'
echo "Docker's walls: $(docker info --format '{{range .SecurityOptions}}{{.}} {{end}}')"
