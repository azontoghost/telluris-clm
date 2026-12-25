#!/usr/bin/env sh
set -eu
# Compiles telluris_wasm into browser-ready WebAssembly under public/wasm/
wasm-pack build --target web --out-dir ../../public/wasm
echo "Built WASM artifacts into public/wasm/"
