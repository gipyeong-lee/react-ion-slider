// The slider replaced ~100 kB of bundled jQuery plugin. Keep it from growing back.
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { build } from 'vite'

const LIMITS = { js: 7600, css: 2900 }
const output = await build({
  configFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    lib: { entry: 'dist/index.js', formats: ['es'] },
    minify: 'oxc',
    rolldownOptions: { external: ['react'] },
  },
})
const chunk = (Array.isArray(output) ? output[0] : output).output[0].code
const sizes = {
  js: gzipSync(chunk).length,
  css: gzipSync(readFileSync('dist/styles.css')).length,
}
for (const [name, size] of Object.entries(sizes)) {
  console.log(`${name}: ${size} B gzip (limit ${LIMITS[name]})`)
  if (size > LIMITS[name]) process.exitCode = 1
}
