set -u
D="${1:-www/data}"; B="https://cdn.emulatorjs.org/stable/data"
mkdir -p "$D/cores/reports" "$D/compression" "$D/localization"
get(){ if curl -fsSL --retry 3 "$B/$1" -o "$D/$1"; then echo "ok     $1"; else echo "FALTOU $1"; rm -f "$D/$1"; fi; }
for f in loader.js emulator.min.js emulator.min.css version.json localization/en.json localization/pt-BR.json \
         compression/extract7z.js compression/extractzip.js compression/libunrar.js compression/libunrar.js.mem; do get "$f"; done
for c in snes9x mgba mupen64plus_next pcsx_rearmed; do
  for v in wasm legacy-wasm; do get "cores/$c-$v.data"; done
  get "cores/reports/$c.json"
done
[ -f "$D/loader.js" ] || { echo "ERRO: o emulador nao foi baixado"; exit 1; }
du -sh "$D"
