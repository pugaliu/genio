# bash scripts/voices/download.sh <repo do Hugging Face> <pasta> — retomável
set -e; mkdir -p "$2"
curl -sfL "https://huggingface.co/api/models/$1" | python -c "import json,sys;[print(s['rfilename']) for s in json.load(sys.stdin)['siblings'] if not s['rfilename'].startswith('.')]" | tr -d '\r' | while read -r f; do
  mkdir -p "$2/$(dirname "$f")"; [ -f "$2/$f.ok" ] || { curl -sfL -C - --retry 5 -o "$2/$f" "https://huggingface.co/$1/resolve/main/$f" && touch "$2/$f.ok"; }
done; find "$2" -name "*.ok" -delete; echo "PRONTO $1"
