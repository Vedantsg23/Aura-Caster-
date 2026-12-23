// Self-hosts the MediaPipe WebAssembly runtime so nothing is fetched from a CDN.
import { cpSync, mkdirSync } from 'node:fs';

const from = 'node_modules/@mediapipe/tasks-vision/wasm';
mkdirSync('public/wasm', { recursive: true });
for (const file of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  cpSync(`${from}/${file}`, `public/wasm/${file}`);
}
console.log('MediaPipe runtime copied to public/wasm');
