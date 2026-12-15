// Copia a public/vendor las librerías que corren en el navegador (lector de tickets y pato 3D).
// Antes venían de un CDN; servidas desde nuestro dominio, la CSP no tiene que confiar en nadie más.
// Versiones exactas en package.json. Si cambias una versión, cambia también su carpeta en lib/vendor.ts.
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const FILES = [
  ['three/build/three.module.min.js', 'three-0.170.0/three.module.min.js'],
  ['tesseract.js/dist/tesseract.min.js', 'tesseract-5.1.1/tesseract.min.js'],
  ['tesseract.js/dist/worker.min.js', 'tesseract-5.1.1/worker.min.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-5.1.1/tesseract-core-lstm.wasm.js'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-5.1.1/tesseract-core-simd-lstm.wasm.js'],
  ['@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'tesseract-5.1.1/spa.traineddata.gz'],
];

const out = join('public', 'vendor');
await rm(out, { recursive: true, force: true });
for (const [from, to] of FILES) {
  const dest = join(out, to);
  await mkdir(dirname(dest), { recursive: true });
  await cp(join('node_modules', from), dest);
}
console.log(`vendor: ${FILES.length} archivos en ${out}`);
