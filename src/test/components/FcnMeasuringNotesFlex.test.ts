
import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import type { IWell } from '@/interfaces/ocotillo'
import mockupFixture from '../../../scripts/fcn-fixtures/mockup-p1.json'
import parityContract from '../../../scripts/fcn-fixtures/parity-p1-contract.json'
import { FieldCompilationNotesPdf } from '@/components/pdf/FieldCompilationNotesPdf'
import { buildWellMapsQrDataUrl } from '@/components/pdf/chemistry/wellQrCode'
import { loadPdfFonts } from '@/components/pdf/fonts'
import { locationNotesOfType, text } from '@/components/pdf/fieldCompilation/model/format'
import { contactsBlockHeight, fnFlexGeometry, measuringNotesFlexLayout } from '@/components/pdf/fieldCompilation/styles/flexBudget'
import {
  CONTENT_WIDTH,
  PAGE_MARGIN,
  RULED_LABEL_WIDTH,
  RULED_RIGHT_INSET,
  TOP_MAIN_WIDTH,
} from '@/components/pdf/fieldCompilation/styles/layout'
import { pickPrimaryAndSecondaryContact } from '@/components/pdf/fieldCompilation/model/contacts'
import { sanitizeContacts } from '@/utils/accessControl'
import { pagesFor } from '@/components/pdf/fieldCompilation/FieldSheetDocument'

const baseWell = mockupFixture.well as unknown as IWell

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })

const measurementNotesBox = (pdfPath: string, note: string, width: number) => {
  const out = run('pdftotext', ['-bbox-layout', pdfPath, '-'])
  const words = [...out.matchAll(/<word[^>]*xMin="([\d.]+)"[^>]*yMin="([\d.]+)"[^>]*>([^<]*)<\/word>/g)].map(
    (m) => ({ xMin: Number(m[1]), yMin: Number(m[2]), text: m[3] })
  )
  const directionsLabelX = [...words].reverse().find((w) => w.text === 'Directions' && w.xMin < 40)?.xMin ?? -1
  const directionsY = words.find((w) => w.text === 'Directions' && Math.abs(w.xMin - directionsLabelX) < 0.5)?.yMin ?? Number.NaN
  const descWords = words.filter((w) => w.text === 'Description' && w.xMin < 100)
  const mpDescY = descWords.length ? Math.max(...descWords.map((w) => w.yMin)) : Number.NaN
  const labelWord = words.find((w) => w.text === 'Measurement' && w.xMin < 40)
  if (!labelWord) {
    return {
      found: false as const,
      yTop: Number.NaN,
      directionsY,
      mpDescY,
      lineYs: [] as number[],
      orderedText: '',
    }
  }
  const contentLeft = PAGE_MARGIN + RULED_LABEL_WIDTH - 2
  const contentRight = PAGE_MARGIN + width - RULED_RIGHT_INSET + 1
  const band = words.filter(
    (w) => w.yMin >= labelWord.yMin - 0.5 && w.yMin < mpDescY - 1 && w.xMin >= contentLeft && w.xMin < contentRight
  )
  const remaining = [...band]
  const matched: typeof band = []
  let ok = true
  for (const token of note.replace(/\s+/g, ' ').trim().split(' ')) {
    const hit = remaining.findIndex((w) => w.text === token || w.text.startsWith(token))
    if (hit < 0) {
      ok = false
      break
    }
    matched.push(remaining[hit])
    remaining.splice(hit, 1)
  }
  const lineYs = [...new Set(matched.map((w) => Number(w.yMin.toFixed(2))))].sort((a, b) => a - b)
  return {
    found: ok,
    yTop: Math.min(...matched.map((w) => w.yMin)),
    directionsY,
    mpDescY,
    lineYs,
    orderedText: matched.map((w) => w.text).join(' '),
  }
}

const bandLabelY = (pdfPath: string, prefix: string): number => {
  const out = run('pdftotext', ['-bbox-layout', pdfPath, '-'])
  for (const line of out.match(/<line [^>]*>[\s\S]*?<\/line>/g) ?? []) {
    const words = [...line.matchAll(/<word[^>]*>([^<]*)<\/word>/g)].map((m) => m[1]).join('')
    if (words.replace(/\s+/g, '').toLowerCase().startsWith(prefix)) {
      return Number(line.match(/yMin="([^"]+)"/)?.[1])
    }
  }
  return Number.NaN
}

const mpLabelY = (pdfPath: string): number => {
  const out = run('pdftotext', ['-bbox-layout', pdfPath, '-'])
  for (const line of out.match(/<line [^>]*>[\s\S]*?<\/line>/g) ?? []) {
    const yMin = Number(line.match(/yMin="([^"]+)"/)?.[1])
    const words = [...line.matchAll(/<word[^>]*>([^<]*)<\/word>/g)].map((m) => m[1]).join('')
    if (/^\s*MP\s+Description/i.test(words.replace(/\s+/g, ' ').trim()) || words.replace(/\s+/g, '') === 'MPDescription') {
      return yMin
    }
  }
  return Number.NaN
}

const NOTES_A =
  'MP cased on 2026-12-14 after the third wash; tape zeroed at the bcb and verified twice against the survey mark. Sound the well before every reading and log temperature drift with each tape drop.'
const NOTES_B =
  'Sensor cage was re-centered and the vent valve confirmed open; barometric efficiency looks stable, so no correction applied to this compilation. Next visit should repeat the slug test sequence in the same order as the October round.'
const LONG_FILLER =
  'The tape was lowered slowly while listening for the sound of water and marking the read at every tenth foot; cable weights were re-checked against the table and the pressure transducer port flushed before compilation.'
const NOTES_LONG =
  'Long form measurement protocol note with many sentences that must still print in full even though the field shrinks. ' + LONG_FILLER.repeat(4)
const REALISTIC_250 =
  'Tape zeroed at the bcb before every drop and soundings logged to the nearest tenth of a foot; cable weight table verified, transducer port flushed, barometric correction applied from the October survey value so no drift adjustment was needed for this compilation run.'

const normalizeNotes = (value: string) => value.replace(/\s+/g, ' ').trim()

const fixtureContacts = () => {
  const visible = sanitizeContacts(mockupFixture.contacts as unknown as Parameters<typeof sanitizeContacts>[0], true)
  return pickPrimaryAndSecondaryContact(visible)
}

const which = (bin: string) => {
  try {
    return run('/bin/sh', ['-c', `command -v ${bin}`]).trim()
  } catch {
    return ''
  }
}

const hasToolchain =
  Boolean(which('pdftoppm') && which('pdftotext')) &&
  (() => {
    try {
      run('python3', ['-c', 'import PIL, numpy'])
      return true
    } catch {
      return false
    }
  })()

describe.skipIf(!hasToolchain)('BDMS-1634 non-empty Measurement Notes flex', () => {
  it(
    'fits non-empty measuring notes into the mockup budget without moving the lower bands',
    async () => {
      await loadPdfFonts()
      const workdir = fs.mkdtempSync(path.join(os.tmpdir(), 'fcn-flex-'))
      const mapsQrDataUrl = await buildWellMapsQrDataUrl(baseWell)

      const renderCase = async (well: IWell, tag: string, override?: { contacts?: unknown[]; assets?: unknown[] }) => {
        const pdfPath = path.join(workdir, `${tag}.pdf`)
        const el = createElement(FieldCompilationNotesPdf, {
          well,
          contacts: override?.contacts ?? mockupFixture.contacts,
          assets: override?.assets ?? mockupFixture.assets,
          observations: mockupFixture.observations,
          sensorDeployments: mockupFixture.sensorDeployments,
          sampleMethodsBySampleId: mockupFixture.sampleMethodsBySampleId ?? {},
          mapsQrDataUrl,
          includeConfidentialContacts: true,
          standalone: true,
          printedAt: new Date(mockupFixture.printedAt),
        } as any)
        const blob = await pdf(el as any).toBlob()
        fs.writeFileSync(pdfPath, Buffer.from(await blob.arrayBuffer()))
        run('pdftoppm', ['-png', '-r', String(parityContract.dpi), pdfPath, path.join(workdir, tag)])
        const pages = fs.readdirSync(workdir).filter((f) => f.startsWith(`${tag}-`) && f.endsWith('.png'))
        // BDMS-1635: packet is field-sheet + owner leave-behind; derive the
        // expected count from the page policy, not the p1-only contract constant.
        expect(pages).toHaveLength(
          pagesFor({ standalone: true, includeOwnerPage: true }).length
        )
        const extractor = path.resolve(process.cwd(), 'scripts', 'fcn-parity-anchors.py')
        const contractPath = path.resolve(process.cwd(), 'scripts', 'fcn-fixtures', 'parity-p1-contract.json')
        const raw = run('python3', [extractor, path.join(workdir, pages[0]), pdfPath, contractPath])
        return {
          pdfPath,
          mpLabelY: mpLabelY(pdfPath),
          measured: JSON.parse(raw) as Record<string, number | null>,
        }
      }

      const bandYsOf = (pdfPath: string) =>
        ['lastmeasurements', 'installedequipment', 'newmeasurement'].map((prefix) => bandLabelY(pdfPath, prefix))

      const emptyCase = await renderCase(baseWell, 'empty')
      expect(emptyCase.measured.L_last_measurements_band).toBeCloseTo(parityContract.anchors.L_last_measurements_band.pt, 1)
      const emptyNoPhotos = await renderCase(JSON.parse(JSON.stringify(baseWell)) as IWell, 'emptynophotos', { assets: [] })
      const emptyPhotosBandYs = bandYsOf(emptyCase.pdfPath)
      const emptyWideBandYs = bandYsOf(emptyNoPhotos.pdfPath)

      const fixture = fixtureContacts()
      const sharedInputs = {
        locationNotes: locationNotesOfType(baseWell, 'General'),
        directions: locationNotesOfType(baseWell, 'Directions'),
        mpDescription: text(baseWell.measuring_point_description),
      }
      type Case = {
        tag: string
        notes: string
        contacts?: unknown[]
        assets?: unknown[]
        photoCount: number
        width: number
        withContacts: boolean
      }
      const cases: Case[] = [
        { tag: 'flex', notes: `${NOTES_A}\n${NOTES_B}`, photoCount: 3, width: TOP_MAIN_WIDTH, withContacts: true },
        { tag: 'long', notes: NOTES_LONG, photoCount: 3, width: TOP_MAIN_WIDTH, withContacts: true },
        { tag: 'nophotos', notes: `${NOTES_A}\n${NOTES_B}`, assets: [], photoCount: 0, width: CONTENT_WIDTH, withContacts: true },
        { tag: 'nocontact', notes: `${NOTES_A}\n${NOTES_B}`, contacts: [], photoCount: 3, width: TOP_MAIN_WIDTH, withContacts: false },
      ]

      for (const c of cases) {
        const well = JSON.parse(JSON.stringify(baseWell)) as IWell
        well.measuring_notes = [{ content: c.notes } as unknown as NonNullable<IWell['measuring_notes']>[number]]
        const { pdfPath } = await renderCase(well, c.tag, { contacts: c.contacts, assets: c.assets })

        const base = c.photoCount === 0 ? emptyNoPhotos : emptyCase
        const baseBandYs = c.photoCount === 0 ? emptyWideBandYs : emptyPhotosBandYs
        const [lmBandY, ieBandY, nmBandY] = bandYsOf(pdfPath)
        expect(lmBandY).toBeCloseTo(baseBandYs[0], 1)
        expect(ieBandY).toBeCloseTo(baseBandYs[1], 1)
        expect(nmBandY).toBeCloseTo(baseBandYs[2], 1)
        expect(Math.abs(mpLabelY(pdfPath) - base.mpLabelY)).toBeLessThanOrEqual(0.5)

        const geometry = fnFlexGeometry({
          ...sharedInputs,
          primaryContact: c.withContacts ? fixture.primaryContact : undefined,
          secondaryContact: c.withContacts ? fixture.secondaryContact : undefined,
          measuringNotes: normalizeNotes(c.notes),
          photoCount: c.photoCount,
          width: c.width,
        })
        const expected = measuringNotesFlexLayout(normalizeNotes(c.notes), c.width, geometry.notesEnvelope)
        expect(geometry.q0).toBeGreaterThanOrEqual(0)
        expect(expected.contentSize).toBeGreaterThanOrEqual(4)
        expect(expected.labelSize).toBeGreaterThanOrEqual(4)

        const noteBox = measurementNotesBox(pdfPath, c.notes, c.width)
        expect(noteBox.found).toBe(true)
        expect(noteBox.yTop).toBeGreaterThan(noteBox.directionsY)
        expect(noteBox.mpDescY).toBeGreaterThanOrEqual(noteBox.yTop)
        const pitches = noteBox.lineYs.slice(1).map((y, i) => y - noteBox.lineYs[i])
        expect(pitches.length).toBeGreaterThan(0)
        for (const pitch of pitches) {
          expect(pitch).toBeCloseTo(expected.contentSize * (12 / 8.5), 1)
        }

        const pdfText = run('pdftotext', ['-f', '1', '-l', '1', pdfPath, '-'])
        const normalized = pdfText.replace(/\s+/g, ' ')
        expect(normalized).toContain('Measurement Notes')
        expect(normalized).not.toContain('\u2026')
        if (noteBox.found) {
          expect(noteBox.orderedText).toBe(normalizeNotes(c.notes))
        }

      }

      const emptyNoAssetsNoContacts = await renderCase(
        JSON.parse(JSON.stringify(baseWell)) as IWell,
        'emptynoassetsnocontacts',
        { contacts: [], assets: [] }
      )
      const noAssetsNoContactsBandYs = bandYsOf(emptyNoAssetsNoContacts.pdfPath)

      const ncNotes = `${NOTES_A}\n${NOTES_B}`
      const ncWell = JSON.parse(JSON.stringify(baseWell)) as IWell
      ncWell.measuring_notes = [{ content: ncNotes } as unknown as NonNullable<IWell['measuring_notes']>[number]]
      const { pdfPath: noAssetsNoContactsPdf } = await renderCase(ncWell, 'noassetsnocontacts', { contacts: [], assets: [] })
      const [ncLmBandY, ncIeBandY, ncNmBandY] = bandYsOf(noAssetsNoContactsPdf)
      expect(ncLmBandY).toBeCloseTo(noAssetsNoContactsBandYs[0], 1)
      expect(ncIeBandY).toBeCloseTo(noAssetsNoContactsBandYs[1], 1)
      expect(ncNmBandY).toBeCloseTo(noAssetsNoContactsBandYs[2], 1)

      const ncGeometry = fnFlexGeometry({
        ...sharedInputs,
        primaryContact: undefined,
        secondaryContact: undefined,
        measuringNotes: normalizeNotes(ncNotes),
        photoCount: 0,
        width: CONTENT_WIDTH,
      })
      expect(ncGeometry.q0).toBeGreaterThanOrEqual(0)
      const ncLayout = measuringNotesFlexLayout(normalizeNotes(ncNotes), CONTENT_WIDTH, ncGeometry.notesEnvelope)
      expect(ncLayout.contentSize).toBeGreaterThanOrEqual(4)
      expect(ncLayout.labelSize).toBeGreaterThanOrEqual(4)

      const ncPdfText = run('pdftotext', ['-f', '1', '-l', '1', noAssetsNoContactsPdf, '-'])
      const ncNormalized = ncPdfText.replace(/\s+/g, ' ')
      expect(ncNormalized).toContain('Measurement Notes')
      expect(ncNormalized).not.toContain('\u2026')

      const photosContactsGeometry = fnFlexGeometry({
        ...sharedInputs,
        primaryContact: fixture.primaryContact,
        secondaryContact: fixture.secondaryContact,
        measuringNotes: normalizeNotes(REALISTIC_250),
        photoCount: 3,
        width: TOP_MAIN_WIDTH,
      })
      expect(photosContactsGeometry.q0).toBeGreaterThanOrEqual(0)
      expect(photosContactsGeometry.notesEnvelope).toBeGreaterThan(0)
      const photosContactsLayout = measuringNotesFlexLayout(REALISTIC_250, TOP_MAIN_WIDTH, photosContactsGeometry.notesEnvelope)
      expect(photosContactsLayout.contentSize).toBeGreaterThanOrEqual(7.5)
      expect(photosContactsLayout.labelSize).toBeGreaterThanOrEqual(4)
      expect(photosContactsLayout.height).toBeLessThanOrEqual(photosContactsGeometry.notesEnvelope + 1e-6)

      const noPhotosGeometry = fnFlexGeometry({
        ...sharedInputs,
        primaryContact: fixture.primaryContact,
        secondaryContact: fixture.secondaryContact,
        measuringNotes: normalizeNotes(`${NOTES_A}\n${NOTES_B}`),
        photoCount: 0,
        width: CONTENT_WIDTH,
      })
      expect(noPhotosGeometry.q0).toBeGreaterThanOrEqual(0)
      const noPhotosLayout = measuringNotesFlexLayout(normalizeNotes(`${NOTES_A}\n${NOTES_B}`), CONTENT_WIDTH, noPhotosGeometry.notesEnvelope)
      expect(noPhotosLayout.contentSize).toBeGreaterThanOrEqual(4)
      expect(noPhotosLayout.labelSize).toBeGreaterThanOrEqual(4)
      expect(noPhotosLayout.height).toBeLessThanOrEqual(noPhotosGeometry.notesEnvelope + 1e-6)

      const noContactsGeometry = fnFlexGeometry({
        ...sharedInputs,
        primaryContact: undefined,
        secondaryContact: undefined,
        measuringNotes: `${NOTES_A}\n${NOTES_B}`,
        photoCount: 3,
        width: TOP_MAIN_WIDTH,
      })
      expect(noContactsGeometry.q0).toBeGreaterThanOrEqual(0)
      const noContactsLayout = measuringNotesFlexLayout(normalizeNotes(`${NOTES_A}\n${NOTES_B}`), TOP_MAIN_WIDTH, noContactsGeometry.notesEnvelope)
      expect(noContactsLayout.contentSize).toBeGreaterThanOrEqual(4)
      expect(noContactsLayout.labelSize).toBeGreaterThanOrEqual(4)
      expect(noContactsLayout.height).toBeLessThanOrEqual(noContactsGeometry.notesEnvelope + 1e-6)

      const longGeometry = fnFlexGeometry({
        ...sharedInputs,
        primaryContact: fixture.primaryContact,
        secondaryContact: fixture.secondaryContact,
        measuringNotes: normalizeNotes(NOTES_LONG),
        photoCount: 3,
        width: TOP_MAIN_WIDTH,
      })
      const longLayout = measuringNotesFlexLayout(NOTES_LONG, TOP_MAIN_WIDTH, longGeometry.notesEnvelope)
      expect(longLayout.contentSize).toBeGreaterThanOrEqual(4)
      expect(longLayout.height).toBeLessThanOrEqual(longGeometry.notesEnvelope + 1e-6)
    },
    300_000
  )

  it('counts the blank contact card baseline into contactsBlockHeight', () => {
    expect(contactsBlockHeight()).toBeCloseTo(9.4 + 12 * 3 + 2.2 + 0.75, 6)
    const { primaryContact, secondaryContact } = fixtureContacts()
    expect(contactsBlockHeight(primaryContact, secondaryContact)).toBeGreaterThan(
      contactsBlockHeight(undefined, undefined)
    )
  })

  it('fails the old q0-only budget on the collapse regression inputs', () => {
    const sharedInputs = {
      locationNotes: locationNotesOfType(baseWell, 'General'),
      directions: locationNotesOfType(baseWell, 'Directions'),
      mpDescription: text(baseWell.measuring_point_description),
    }
    const fixture = fixtureContacts()
    const geometry = fnFlexGeometry({
      ...sharedInputs,
      primaryContact: fixture.primaryContact,
      secondaryContact: fixture.secondaryContact,
      measuringNotes: normalizeNotes(`${NOTES_A}\n${NOTES_B}`),
      photoCount: 3,
      width: TOP_MAIN_WIDTH,
    })
    const slack = geometry.notesEnvelope + 4 * geometry.q0
    const oldLayout = measuringNotesFlexLayout(normalizeNotes(`${NOTES_A}\n${NOTES_B}`), TOP_MAIN_WIDTH, slack / 5)
    expect(oldLayout.contentSize).toBeLessThan(4)
    const layout = measuringNotesFlexLayout(normalizeNotes(`${NOTES_A}\n${NOTES_B}`), TOP_MAIN_WIDTH, geometry.notesEnvelope)
    expect(layout.contentSize).toBeGreaterThanOrEqual(4)
  })
})
