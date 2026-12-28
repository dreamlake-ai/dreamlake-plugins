#!/usr/bin/env bash
# Regenerates brand/logo.png and the README wordmarks, then copies the four
# plugin assets into the vendor folders. Needs Google Chrome and ImageMagick.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
chrome="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
font_url="https://dreamlake.ai/fonts/inter/InterVariable.woff2" # dreamlake.ai's @font-face "DreamLake Inter"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

shot() { # shot <url> <out.png> <width,height> [extra chrome flags...]
  local url="$1" out="$2" size="$3"
  shift 3
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --no-first-run \
    --no-default-browser-check --user-data-dir="$work/profile" \
    --default-background-color=00000000 --window-size="$size" \
    --allow-file-access-from-files --virtual-time-budget=3000 "$@" --screenshot="$out" "$url" >/dev/null 2>&1
}

# 1. App tile: logo.svg drawn into a 512x512 viewport.
cat > "$work/logo.html" <<HTML
<!doctype html><html><body style="margin:0;background:transparent">
<img src="file://$here/logo.svg" width="512" height="512" style="display:block">
</body></html>
HTML
shot "file://$work/logo.html" "$here/logo.png" 512,512

# 2. README wordmarks, light and dark, at 3x, trimmed to the ink.
curl -fsSL "$font_url" -o "$work/InterVariable.woff2"
cp "$here/wordmark.html" "$work/wordmark.html"
for theme in light dark; do
  shot "file://$work/wordmark.html?theme=$theme" "$work/wordmark-$theme.png" 400,120 \
    --force-device-scale-factor=3
  magick "$work/wordmark-$theme.png" -trim +repage "$here/wordmark-$theme.png"
done

# 3. Plugin assets: all four for OpenAI; for Claude only the logo, at the
# .claude-plugin/icon.png path Anthropic uses (claude.ai rejects an `icon` field).
dest="$root/plugins/openai/dreamlake/assets"
mkdir -p "$dest"
rm -f "$dest"/*
cp "$here/logo.svg" "$here/logo.png" "$here/composer-icon.svg" "$here/composer-icon-dark.svg" "$dest/"
cp "$here/logo.png" "$root/plugins/claude/dreamlake/.claude-plugin/icon.png"
echo "rendered: brand/logo.png brand/wordmark-light.png brand/wordmark-dark.png; synced plugin assets"
