#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const fontsDir = join(root, 'src/assets/fonts')
const outDir = join(root, 'src/components/pdf/forme')
const outFile = join(outDir, 'fonts.generated.ts')

const FACES = [
  ['OUTFIT_400', 'Outfit-400.woff', 'Outfit', 400],
  ['OUTFIT_700', 'Outfit-700.woff', 'Outfit', 700],
  ['PUBLIC_SANS_400', 'PublicSans-400.woff', 'Public Sans', 400],
  ['PUBLIC_SANS_700', 'PublicSans-700.woff', 'Public Sans', 700],
]

const PY_CANDIDATES = [
  process.env.FCN_FONT_PYTHON,
  '/Users/robbalch/workspace/tools/ada/venv/bin/python',
  '/tmp/forme-probe/venv/bin/python',
  'python3',
].filter(Boolean)

mkdirSync(outDir, { recursive: true })
const tmpRoot = mkdtempSync(join(tmpdir(), 'forme-fonts-'))
const lines = []
for (const [name, file, family, weight] of FACES) {
  const woff = join(fontsDir, file)
  const ttfPath = join(tmpRoot, `${file}.ttf`)
  const r = spawnSync(
    PY_CANDIDATES[0],
    [
      '-c',
      `import sys\nfrom fontTools.ttLib import TTFont\nf = TTFont(sys.argv[1])\nf.flavor = None\nf.save(sys.argv[2])`,
      woff,
      ttfPath,
    ],
    { encoding: 'utf8' }
  )
  if (r.status !== 0) throw new Error(`fontTools failed for ${file}: ${r.stderr}`)
  const ttf = readFileSync(ttfPath)
  lines.push(
    `export const ${name} = '${ttf.toString('base64')}'`
  )
  lines.push(`export const ${name}_FACE = { family: ${JSON.stringify(family)}, weight: ${weight} } as const`)
}
rmSync(tmpRoot, { recursive: true, force: true })
writeFileSync(outFile, `${lines.join('\n')}\n`)
console.log(`wrote ${outFile}`)
