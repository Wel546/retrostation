set -e
rm -rf www; mkdir -p www
cp index.html sw.js manifest.webmanifest icon.svg www/
bash scripts/fetch-emulator.sh www/data
