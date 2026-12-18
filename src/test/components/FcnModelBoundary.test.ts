/**
 * Model purity boundary (Jake review, lands in BDMS-1634): every file under
 * src/components/pdf/fieldCompilation/model/ must stay pure — no React, no
 * react-dom, no @react-pdf/renderer, no `@/hooks` (including direct hook
 * paths), and no `@/utils` barrel. The model is the one place that interprets
 * well data; keeping it import-free of rendering and app wiring is what lets
 * pages, tests and the render harness all consume it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const MODEL_DIR = path.resolve(__dirname, '../../components/pdf/fieldCompilation/model')

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })

/** Forbidden specifiers: exact `@/utils` barrel + any hook/react-pdf import. */
const FORBIDDEN: Array<{ label: string; test: (spec: string) => boolean }> = [
  { label: 'react', test: (s) => s === 'react' || s.startsWith('react/') },
  { label: 'react-dom', test: (s) => s === 'react-dom' || s.startsWith('react-dom/') },
  {
    label: '@react-pdf/renderer',
    test: (s) => s === '@react-pdf/renderer' || s.startsWith('@react-pdf/renderer/'),
  },
  {
    label: '@/hooks (barrel or direct hook path)',
    test: (s) => s === '@/hooks' || /^@\/hooks\/(use[A-Z]|index)/.test(s),
  },
  { label: '@/utils barrel', test: (s) => s === '@/utils' },
]

const specifiers = (file: string): string[] => {
  const source = readFileSync(file, 'utf8')
  return [...source.matchAll(/(?:from|import\(?)\s*['"]([^'"]+)['"]/g)].map((m) => m[1])
}

describe('fieldCompilation/model purity boundary', () => {
  const files = walk(MODEL_DIR).filter((f) => /\.(ts|tsx)$/.test(f))

  it('scans the model directory (guard against an empty glob)', () => {
    expect(files.length).toBeGreaterThanOrEqual(4)
  })

  it.each(files.map((f) => [path.relative(MODEL_DIR, f), f]))(
    '%s imports no react / react-dom / @react-pdf / @/hooks / @/utils barrel',
    (_name, file) => {
      for (const spec of specifiers(file as string)) {
        for (const rule of FORBIDDEN) {
          expect(rule.test(spec), `${_name}: forbidden import '${spec}' (${rule.label})`).toBe(false)
        }
      }
    }
  )
})
