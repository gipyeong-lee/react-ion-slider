// Emits the declarations twice: Node resolves the CommonJS entry only through .d.cts files.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json'], { stdio: 'inherit' })
for (const file of readdirSync('dist/types')) {
  const source = readFileSync(`dist/types/${file}`, 'utf8')
  const withExtension = (extension) =>
    source.replace(/(from ['"]|import\(['"])(\.\/[\w-]+)(['"])/g, `$1$2.${extension}$3`)
  writeFileSync(`dist/${file}`, withExtension('js'))
  writeFileSync(`dist/${file.replace('.d.ts', '.d.cts')}`, withExtension('cjs'))
}
rmSync('dist/types', { recursive: true })
