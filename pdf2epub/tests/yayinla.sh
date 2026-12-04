#!/usr/bin/env bash
# Guvenli yayin: tam paket gecmeden EAS'e yayin yapmaz.
set -e; cd "$(dirname "$0")"
bash run.sh > /tmp/yayin_tam.log 2>&1 || { echo "TAM PAKET BASARISIZ, yayin YAPILMADI (bkz. /tmp/yayin_tam.log)"; exit 1; }
cd ../../pdf2epub-expo && export CI=1 && node scripts/build-html.mjs && npx tsc --noEmit && npx --yes eas-cli@latest update --branch main --message "${1:-guncelleme}" --non-interactive
