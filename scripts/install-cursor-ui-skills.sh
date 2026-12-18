#!/usr/bin/env bash
# Install recommended UI/UX Cursor Agent Skills into ~/.cursor/skills/
# Usage: bash scripts/install-cursor-ui-skills.sh
set -euo pipefail

DEST="${CURSOR_SKILLS_DIR:-$HOME/.cursor/skills}"
TMP="${TMPDIR:-/tmp}/gumasta-skill-install-$$"
mkdir -p "$DEST" "$TMP"

install_dir() {
  local src="$1"
  local name="$2"
  local skill_md=""
  if [[ -f "$src/SKILL.md" ]]; then
    skill_md="$src/SKILL.md"
  elif [[ -f "$src" ]]; then
    skill_md="$src"
  fi
  if [[ -z "$skill_md" ]]; then
    echo "skip $name (no SKILL.md at $src)"
    return 0
  fi
  rm -rf "$DEST/$name"
  mkdir -p "$DEST/$name"
  if [[ -d "$src" ]]; then
    cp -R "$src/." "$DEST/$name/"
  else
    cp "$skill_md" "$DEST/$name/SKILL.md"
  fi
  echo "installed → $DEST/$name"
}

echo "→ Cloning skill sources (shallow)..."
if git clone --depth 1 https://github.com/aladicf/better-web-ui.git "$TMP/better-web-ui"; then
  install_dir "$TMP/better-web-ui/skills/frontend-design" "frontend-design"
fi

git clone --depth 1 https://github.com/valewnrt/design-skills.git "$TMP/design-skills"
install_dir "$TMP/design-skills/skills/dashboard-design" "dashboard-design"

git clone --depth 1 https://github.com/notmehul/skills.git "$TMP/notmehul-skills"
install_dir "$TMP/notmehul-skills/skills/ui-ux" "ui-ux"

git clone --depth 1 https://github.com/wzx2002/codex-frontend-skill.git "$TMP/codex-frontend-skill"
if [[ -f "$TMP/codex-frontend-skill/SKILL.md" ]]; then
  install_dir "$TMP/codex-frontend-skill" "frontend-production-shadcn"
fi

git clone --depth 1 https://github.com/shadcnspace/shadcnspace.git "$TMP/shadcnspace"
install_dir "$TMP/shadcnspace/skills/shadcnspace" "shadcnspace"

# Project router (copy from repo when run from Gumasta)
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [[ -f "$ROOT/.cursor/skills/gumasta-ui-router/SKILL.md" ]]; then
  install_dir "$ROOT/.cursor/skills/gumasta-ui-router" "gumasta-ui-router"
fi

rm -rf "$TMP"
echo ""
echo "Done. Skills in: $DEST"
ls -1 "$DEST" | grep -E 'frontend-design|dashboard-design|ui-ux|frontend-production|shadcnspace|gumasta-ui-router' || true
