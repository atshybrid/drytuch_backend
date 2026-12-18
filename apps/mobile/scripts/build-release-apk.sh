#!/usr/bin/env bash
# Release APK when the Mac system disk is full — temp + Gradle on /Volumes/Storage.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STORAGE_ROOT="${GUMASTA_BUILD_ROOT:-/Volumes/Storage}"

if [[ ! -d "$STORAGE_ROOT" ]]; then
  echo "ERROR: $STORAGE_ROOT not found. Set GUMASTA_BUILD_ROOT to a volume with free space." >&2
  exit 1
fi

export TMPDIR="$STORAGE_ROOT/tmp/gumasta-mobile-build"
export GRADLE_USER_HOME="$STORAGE_ROOT/.gradle-gumasta"
export KOTLIN_USER_HOME="$STORAGE_ROOT/.kotlin-gumasta"
export JAVA_OPTS="-Djava.io.tmpdir=$TMPDIR"
export GRADLE_OPTS="-Djava.io.tmpdir=$TMPDIR"
export NODE_ENV=production
export EXPO_PUBLIC_RELEASE_BUILD=1
export EXPO_PUBLIC_API_HOST="${EXPO_PUBLIC_API_HOST:-api.gumasta.amoghnya.in}"
export EXPO_PUBLIC_API_HTTPS="${EXPO_PUBLIC_API_HTTPS:-true}"

if [[ -f "$ROOT/.env.production.local" ]]; then
  # shellcheck disable=SC1091
  set -a
  source "$ROOT/.env.production.local"
  set +a
fi

mkdir -p "$TMPDIR" "$GRADLE_USER_HOME" "$KOTLIN_USER_HOME"

echo "→ TMPDIR=$TMPDIR"
echo "→ GRADLE_USER_HOME=$GRADLE_USER_HOME"
echo "→ KOTLIN_USER_HOME=$KOTLIN_USER_HOME"
echo "→ API https://${EXPO_PUBLIC_API_HOST}"
df -h / "$STORAGE_ROOT" | tail -2

cd "$ROOT"
echo "→ Building @gumasta/mobile-api…"
pnpm --filter @gumasta/mobile-api build

APK="$ROOT/android/app/build/outputs/apk/release/app-release.apk"
rm -f "$APK"

echo "→ Gradle assembleRelease (no emulator required)…"
cd "$ROOT/android"
set +e
./gradlew assembleRelease -x lint -x lintVitalAnalyzeRelease -x lintVitalRelease "$@"
build_status=$?
set -e
cd "$ROOT"

if [[ $build_status -ne 0 ]]; then
  echo "ERROR: Release build failed (exit $build_status)." >&2
  exit "$build_status"
fi

if [[ ! -f "$APK" ]]; then
  echo "ERROR: Release APK not found at $APK" >&2
  exit 1
fi

OUT="$STORAGE_ROOT/gumasta-mobile-release.apk"
cp "$APK" "$OUT"
echo ""
echo "✅ APK: $APK"
echo "   Copy: $OUT"
echo "   API: https://${EXPO_PUBLIC_API_HOST}/api/v1"
