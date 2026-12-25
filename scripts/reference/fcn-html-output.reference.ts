/**
 * Semantic-HTML twin output for the Field Compilation Notes packet
 * (ADA Path C, phase P1 — see notes/briefs/ADA-SPIKE-2026-12-15.md).
 *
 * Pure string builders: the same data the react-pdf document prints
 * (buildFieldSheetModel + the page primitives' content contract) rendered as
 * semantic HTML for headless Chrome's tagged print, per the spike's
 * semantics contract:
 *
 *  - sheet titles -> h1, section heads -> h2 / table captions
 *  - label/value lines -> p + strong
 *  - Last Measurements / Recent Readings -> real table + thead/th/tbody/td
 *  - photos / hydrograph / QR -> <img role="img" aria-label="..."> (plain alt
 *    did NOT produce Figure /Alt; role=img+aria-label does — measured)
 *  - decorative rules/borders stay CSS borders; pdfua_post.py wraps the
 *    leftover paint ops as /Artifact.
 *
 * Layout mirrors styles/sheet.ts + owner.ts in points (page box 612x792,
 * 28pt margins), so each `.sheet-page` div prints as exactly one US-Letter
 * page (@page size:letter; margin:0). Visual parity vs the react-pdf render
 * is a P4 re-baseline concern; content fidelity is the P1 gate.
 */
import type { IContact, IWell } from '../../src/interfaces/ocotillo'
import type { FieldSheetModel } from '../../src/components/pdf/fieldCompilation/model/types'
import {
  fixed,
  grouped,
  locationNotesOfType,
  mobileOf,
  oseOf,
  phoneOf,
  plainInt,
  siteNameOf,
  text,
  unitOf,
} from '../../src/components/pdf/fieldCompilation/model/format'
import { LAST_COLS, READING_COLS } from '../../src/components/pdf/fieldCompilation/model/columns'
import {
  OUTFIT_400,
  OUTFIT_700,
  PUBLIC_SANS_400,
  PUBLIC_SANS_700,
} from '../../src/components/pdf/fonts.generated'

export const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

/** @font-face block embedding the app's own woff subsets (same bytes the
 *  react-pdf render embeds), then the page geometry + mockup-pass styles. */
export const sheetCss = (): string => `
@font-face{font-family:"Public Sans";font-style:normal;font-weight:400;src:url("${PUBLIC_SANS_400}") format("woff")}
@font-face{font-family:"Public Sans";font-style:normal;font-weight:700;src:url("${PUBLIC_SANS_700}") format("woff")}
@font-face{font-family:"Outfit";font-style:normal;font-weight:400;src:url("${OUTFIT_400}") format("woff")}
@font-face{font-family:"Outfit";font-style:normal;font-weight:700;src:url("${OUTFIT_700}") format("woff")}
@page{size:letter;margin:0}
html,body{margin:0;padding:0;background:#fff}
.sheet-page{width:612pt;height:792pt;overflow:hidden;box-sizing:border-box;padding:28pt;display:flex;flex-direction:column;font-family:"Public Sans",sans-serif;font-size:8.5pt;line-height:1.25;color:#0f172a;background:#fff}
.sheet-page+.sheet-page{page-break-before:always}
h1,h2,p,table{margin:0}
/* ---- .hdr1 ---------------------------------------------------------------- */
.hdr1{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2pt solid #0f172a;padding-bottom:3pt;margin-bottom:4pt}
.hdr1 h1{font-family:"Outfit",sans-serif;font-weight:700;font-size:15pt;letter-spacing:-0.15pt;line-height:1.1;margin:0}
.hdr1 .printed{font-size:8.5pt;color:#64748b;padding-bottom:1.5pt}
/* ---- top row / ident / contacts / notes ------------------------------------ */
.top{display:flex;align-items:flex-start;margin-bottom:4pt}
/* Mockup .top .fn-main{gap:4pt;justify-content:space-between} (pass 10). */
.fn-main{flex:1;display:flex;flex-direction:column;gap:4pt;min-width:0;justify-content:space-between}
.top.has-photos .fn-main{margin-right:10pt}
.ident{display:flex;align-items:flex-start;padding-bottom:3pt;border-bottom:0.75pt solid #828690}
.ident-grid{flex:1;display:grid;grid-template-columns:repeat(3,1fr);column-gap:8pt;row-gap:2pt}
.kv{display:flex;flex-direction:row;min-height:11pt}
.kv strong{font-weight:700;margin-right:3pt;white-space:nowrap}
.ident-grid .span2{grid-column:span 2}
.idqr{width:52pt;height:52pt;margin-left:8pt;display:block}
.contacts{display:flex;padding-bottom:3pt;border-bottom:0.75pt solid #828690;gap:8pt}
.card{flex:1;display:flex;flex-direction:column;gap:1pt;min-width:0}
.card h2{font-size:7pt;font-weight:700;letter-spacing:0.56pt;text-transform:uppercase;color:#64748b;margin-bottom:1pt}
.ruled-field{display:flex;align-items:flex-start}
.rl{width:74pt;flex:none;font-weight:700;font-size:8.5pt;line-height:1.4118}
.ra{flex:1;min-width:0;line-height:1.4118;white-space:pre-wrap;overflow:hidden}
.ra.boxed{border:0.75pt solid #828690;border-radius:1.5pt;padding:0 3pt}
/* ---- photos rail ----------------------------------------------------------- */
.photos{width:104pt;flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:4pt;padding-bottom:2.82pt}
.photo{display:flex;flex-direction:column;gap:2pt}
.pf{width:104pt;height:78pt;border:0.5pt solid #d9dadd;background:#d9dadd;overflow:hidden}
.pf img{width:104pt;height:78pt;object-fit:cover;display:block}
.cap{font-size:7pt;line-height:1.3;color:#64748b;width:104pt}
.stackcap{font-size:7pt;color:#64748b;margin-top:1pt}
/* ---- bands + tables -------------------------------------------------------- */
.sect{display:flex;flex-direction:column}
.lm{margin-bottom:4.85pt}
.ie{margin-bottom:4.25pt}
.band,.tbl caption{caption-side:top;text-align:left;background:#143d5b;color:#fff;font-weight:700;font-size:8pt;letter-spacing:0.96pt;text-transform:uppercase;padding:2pt 5pt;line-height:1.25;margin:0}
table.tbl{border-collapse:collapse;width:100%;table-layout:fixed;border-left:0.75pt solid #828690;border-top:0.75pt solid #828690}
.tbl th{background:#143d5b;color:#fff;font-weight:700;font-size:7pt;letter-spacing:0.42pt;text-transform:uppercase;padding:2pt 4pt;border-right:0.75pt solid #0f5786;border-bottom:0.75pt solid #143d5b;text-align:left;white-space:nowrap;line-height:1.2}
.tbl th:last-child{border-right:0.75pt solid #828690}
.tbl th.num,.tbl td.num{text-align:center}
.tbl td{font-size:7.5pt;line-height:1.216;padding:2.565pt 4pt;border-right:0.75pt solid #828690;border-bottom:0.75pt solid #828690;vertical-align:top}
.tbl.lm td{padding:3pt 4pt;line-height:1.2}
/* ---- installed equipment ---------------------------------------------------- */
.eq{display:flex;flex-direction:column;border-top:0.75pt solid #828690;border-left:0.75pt solid #828690}
.eqItem{display:flex;padding:2.2pt 4pt 2.2pt 6pt;border-bottom:0.75pt solid #828690;border-right:0.75pt solid #828690}
.eqName{width:94pt;flex:none;margin-right:7pt;font-weight:700;font-size:7.5pt;white-space:nowrap}
.eqMain{flex:1;display:flex;flex-direction:column;row-gap:0.5pt;min-width:0}
.eqLine{display:flex;flex-wrap:wrap;column-gap:8pt;font-size:7.4pt}
.eqSet{column-gap:6.5pt;font-size:6.5pt}
.pr{display:inline-flex;gap:2.5pt;align-items:baseline}
.pr .k{font-weight:700;font-size:6.5pt;letter-spacing:0.33pt;color:#64748b;text-transform:uppercase}
.nt{font-size:7pt;color:#64748b}
.eqSet .nt{margin-left:auto}
/* ---- new measurement -------------------------------------------------------- */
.nm{flex:1;display:flex;flex-direction:column;min-height:0}
.nmBand{display:flex;justify-content:space-between;align-items:flex-end;background:#143d5b;padding:2pt 5pt}
.nmBand h2{color:#fff;font-weight:700;font-size:8pt;letter-spacing:0.96pt;text-transform:uppercase;line-height:1.25;margin:0}
.nmBand .prev{color:#fff;font-weight:700;font-size:8pt;text-align:right;line-height:1.25;margin-left:8pt}
.nmbox{flex:1;display:flex;flex-direction:column;border-left:1pt solid #143d5b;border-right:1pt solid #143d5b;border-bottom:1pt solid #143d5b;padding:4pt 6pt 7.5pt;min-height:0}
.nmItem{margin-bottom:4pt}
.wrow{display:flex}
.wf{flex:1;display:flex;align-items:flex-end;height:12pt;margin-right:8pt}
.wf.last{margin-right:0}
.wf strong{font-weight:700;font-size:7.5pt;line-height:1.2;margin-right:6pt;white-space:nowrap}
.wf .rule{flex:1;height:0.75pt;background:#828690;margin-bottom:1pt}
.wf .space{flex:1;height:12pt}
table.mgrid{border-collapse:collapse;width:100%;table-layout:fixed;border-left:0.75pt solid #828690;margin-bottom:4pt}
.mgrid th{background:#143d5b;color:#fff;font-weight:700;font-size:7pt;text-align:center;padding:2pt 4pt;border-right:0.75pt solid #0f5786;border-bottom:0.75pt solid #143d5b;line-height:1.2}
.mgrid th.corner{border-right:0.75pt solid #828690}
.mgrid td{height:15.75pt;box-sizing:border-box;padding:1pt 4pt;border-right:0.75pt solid #828690;border-bottom:0.75pt solid #828690;font-size:7.5pt}
.mgrid th[scope="row"]{background:none;color:#0f172a;font-weight:700;text-align:left;border-right:0.75pt solid #828690;border-bottom:0.75pt solid #828690;padding:1pt 4pt}
.gnField{display:flex;flex:1;min-height:24pt}
.gnLabel{width:34pt;flex:none;font-weight:700;font-size:8.5pt;line-height:1.4118;padding-top:1.3pt}
.gnArea{flex:1;border:0.75pt solid #828690;border-radius:1.5pt;min-height:24pt}
/* ---- page 2 ----------------------------------------------------------------- */
.hdr2{display:flex;align-items:flex-start;padding-bottom:4pt;border-bottom:3pt solid #0f5786;margin-bottom:10pt}
.logo{margin-right:12pt;width:80pt;height:50pt;display:block}
.hdr2 .titles{flex:1}
.hdr2 h1{font-family:"Outfit",sans-serif;font-weight:700;font-size:17pt;line-height:1.1;color:#0f5786;margin:2pt 0 0 0}
.hdr2 .sub{font-size:8.5pt;color:#64748b;margin-top:5pt}
.fnInfo{display:flex;flex-direction:column;background:#eff8fd;border-left:3pt solid #0f5786;padding:7pt 10pt;margin-bottom:10pt}
.fnInfoRow{display:flex}
.fnInfoRow+.fnInfoRow{margin-top:3pt}
/* Mockup .fn-info .row: 1.05fr 0.975fr 0.975fr tracks with the 10 pt
   gap margin between columns (owner.ts fnInfoKv / fnInfoKvGap). */
.fnInfoRow .kv2:nth-child(1){flex:1.05;margin-right:10pt}
.fnInfoRow .kv2:nth-child(2){flex:0.975;margin-right:10pt}
.fnInfoRow .kv2:nth-child(3){flex:0.975;margin-right:0}
.kv2{flex:1;display:flex;align-items:flex-end;min-width:0}
.kv2 strong{font-weight:700;font-size:8.5pt;line-height:1;color:#0f5786;margin-right:3pt;white-space:nowrap}
.kv2 .val{font-size:10pt;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
/* Mockup pass 8: .hyd and .tm cards sit 2 pt apart — the chart card
   carries no bottom margin (owner.ts hydbox has none; the gap lives here). */
.hydbox{border:0.75pt solid #828690;display:flex;flex-direction:column;margin-bottom:2pt}
.hydTitleRow{display:flex;justify-content:space-between;align-items:flex-end}
.hydTitleRow h2{font-family:"Outfit",sans-serif;font-weight:700;font-size:9.5pt;padding:5pt 8pt 2pt;margin:0}
.hydImage{width:calc(100% - 1pt);height:228pt;object-fit:contain;display:block;margin-top:11.5pt}
.hydEmpty{width:100%;height:228pt;margin-top:11.5pt;display:flex;align-items:center;justify-content:center;font-size:9pt;color:#64748b}
.tm{border:1pt solid #0f5786;border-radius:2pt;padding:0 8pt 5pt;background:#eef3f7;margin-bottom:8.4pt;position:relative}
.tmHead{display:flex;justify-content:space-between;align-items:baseline}
.tmHead h2{font-family:"Outfit",sans-serif;font-weight:700;font-size:9.5pt;color:#0f5786;margin:0}
.tmPrev{font-weight:700;font-size:8pt;color:#64748b;text-align:right;position:absolute;left:0;right:0;top:1.9pt}
.tmSub{font-size:8pt;color:#64748b;margin-top:0.5pt}
.tmLine{display:flex;align-items:flex-end;height:16pt;margin-top:3pt;border-bottom:0.75pt solid #0f5786}
.tmLine .d{flex:0 0 50%;margin-right:20pt;font-size:8pt;color:#64748b;padding-bottom:1.5pt}
.tmLine .lbl{font-size:8pt;color:#64748b;padding-bottom:1.5pt}
.tmLine .unit{margin-left:auto;font-size:8pt;color:#64748b;padding-bottom:1.5pt}
.tblnote{font-size:7.6pt;line-height:1.35;color:#64748b;margin:0}
.readTbl{margin-bottom:6pt}
.foot{margin-top:auto;border-top:0.75pt solid #828690;padding-top:8pt;display:flex;flex-direction:column}
.footR1{display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6pt}
.qrLead{font-weight:700;font-size:7.5pt;margin-bottom:3pt}
.qrImage{width:70pt;height:70pt;margin-bottom:3pt;display:block}
.qrPlaceholder{width:70pt;height:70pt;margin-bottom:3pt;border:0.5pt solid #64748b;display:flex;align-items:center;justify-content:center;font-size:7pt}
.qrUrl{font-size:7.5pt;color:#0f5786}
.ask{flex:1;display:flex;flex-direction:column;align-items:flex-end}
.askQ{font-weight:700;font-size:7.5pt;margin-bottom:2pt}
.askLine{font-size:7pt;color:#64748b;line-height:1.5;margin-top:1.5pt}
.emailText{font-size:7pt;color:#64748b}
`

// ─── shared atoms ──────────────────────────────────────────────────────────

/** Label/value line (react-pdf `Kv`): p + strong, matching `.kv`. */
const kv = (k: string, v: string, cls = 'kv'): string =>
  `<p class="${cls}"><strong>${esc(k)}</strong> ${esc(v)}</p>`

/** fr-share column tracks (PdfTable's `track()`): exact flex/total percentages,
 *  emitted as a colgroup so table-layout:fixed lands the same splits. */
const colWidths = (cols: { flex?: number }[]): string => {
  const total = cols.reduce((sum, c) => sum + (c.flex ?? 1), 0)
  return `<colgroup>${cols
    .map((c) => `<col style="width:${(((c.flex ?? 1) / total) * 100).toFixed(4)}%">`)
    .join('')}</colgroup>`
}

// ─── page 1: the field sheet ────────────────────────────────────────────────

export const fieldSheetPageHtml = (args: {
  well: IWell
  model: FieldSheetModel
  mapsQrDataUrl?: string | null
}): string => {
  const { well, model: m } = args
  const props = well.current_location?.properties
  const utm = (props?.utm_coordinates ?? {}) as { easting?: number | null; northing?: number | null }
  const coords = well.current_location?.geometry?.coordinates as [number, number, number] | undefined

  const hasPhotos = m.images.length > 0

  // Header (Hdr1)
  const header = `<header class="hdr1">
<h1>Field Compilation Notes</h1>
<p class="printed">${m.printed ? `Printed ${esc(m.printed)}` : ''}</p>
</header>`

  // Ident grid (Ident): three equal tracks, Site Name spans two.
  const ident = `<div class="ident">
<div class="ident-grid">
${kv('Point ID', text(well.name))}
${kv('Site Name', siteNameOf(well), 'kv span2')}
${kv('Easting', plainInt(utm.easting))}
${kv('Northing', plainInt(utm.northing))}
${kv('Elevation (ft)', grouped(props?.elevation))}
${kv('Longitude', coords ? coords[0].toFixed(5) : '')}
${kv('Latitude', coords ? coords[1].toFixed(5) : '')}
<div class="kv"></div>
${kv('Well Depth (ft)', fixed(well.well_depth))}
${kv('MP Height (ft)', fixed(well.measuring_point_height))}
<div class="kv"></div>
</div>
${args.mapsQrDataUrl ? `<img class="idqr" role="img" aria-label="Google Maps QR code for the well coordinates" src="${args.mapsQrDataUrl}">` : ''}
</div>`

  // Contacts (Contacts + cardHead/Kv)
  const card = (head: string, contact?: IContact, withMobile = false) => `
<div class="card">
<h2>${esc(head)}</h2>
${kv('Name', text(contact?.name))}
${kv('Role / Relationship', text(contact?.role))}
${kv('Phone', phoneOf(contact))}
${withMobile && mobileOf(contact) ? kv('Mobile', mobileOf(contact)) : ''}
</div>`
  const contacts = `<div class="contacts">${card('Primary Contact', m.primaryContact, true)}${card('Secondary Contact', m.secondaryContact)}</div>`

  // Note section (RuledField/NoteSection); Pre-Visit is blank by design.
  // RuledField min-height = lines * RULE_PITCH (12 pt) — the react-pdf path
  // reserves 3/3/3/2 ruled lines; the twin's empty fields must too, or the
  // notes stack collapses and Last Measurements starts ~82 pt high.
  const ruled = (label: string, value: string, boxed: boolean, lines: number) => `<div class="ruled-field">
<p class="rl"><strong>${esc(label)}</strong></p>
<div class="ra${boxed ? ' boxed' : ''}" style="min-height:${lines * 12}pt">${esc(value)}</div>
</div>`
  const notes = [
    ruled('Pre-Visit Notes', '', true, 3),
    ruled('Location Notes', locationNotesOfType(well, 'General'), false, 3),
    ruled('Directions', locationNotesOfType(well, 'Directions'), false, 3),
    ...(m.measuringNotes.trim()
      ? [ruled('Measurement Notes', m.measuringNotes, false, 3)]
      : []),
    ruled('MP Description', text(well.measuring_point_description), false, 2),
  ].join('\n')

  // Photo rail (Photos): filename caption + stack caption.
  const photos = hasPhotos
    ? `<div class="photos">
${(m.images as Array<{ id?: number | string; name?: string | null; signed_url?: string | null }>)
    .map(
      (asset, i) => `<div class="photo">
<div class="pf"><img role="img" aria-label="Well photo ${i + 1}: ${esc(text(asset?.name))}" src="${esc(asset?.signed_url ?? '')}"></div>
<p class="cap">${esc(text(asset?.name))}</p>
</div>`
    )
    .join('\n')}
<p class="stackcap">Most recently updated photos</p>
</div>`
    : ''

  const top = `<div class="top${hasPhotos ? ' has-photos' : ''}">
<div class="fn-main">
${ident}
${contacts}
${notes}
</div>
${photos}
</div>`

  // Last Measurements (PdfTable + LAST_COLS; DTW header carries the unit).
  const lmCols = LAST_COLS.map((c) => (c.key === 'dtw' ? { ...c, label: `DTW Below MP (${m.depthUnit})` } : c))
  const lmTable = `<div class="sect lm">
<table class="tbl lm">
<caption>Last Measurements</caption>
${colWidths(lmCols)}
<thead><tr>${lmCols.map((c) => `<th${c.num ? ' class="num"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead>
<tbody>
${m.lastRows
    .map(
      (row) =>
        `<tr>${lmCols.map((c) => { const v = row[c.key] ?? ''; return `<td${c.num ? ' class="num"' : ''}>${v ? esc(v) : '&#160;'}</td>`; }).join('')}</tr>`
    )
    .join('\n')}
</tbody>
</table>
</div>`

  // Installed equipment (EquipmentBlock): band + per-device label/value blocks.
  const equipment = m.equipment.length
    ? `<div class="sect ie">
<h2 class="band">Installed Equipment</h2>
<div class="eq">
${m.equipment
    .map((item) => {
      const noteOnSettings = item.settings.length > 0 && Boolean(item.notes)
      const pair = ([k, v]: [string, string]) => `<span class="pr"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></span>`
      const noteHtml = item.notes ? `<span class="nt">${esc(item.notes)}</span>` : ''
      return `<div class="eqItem">
<p class="eqName">${esc(item.name)}</p>
<div class="eqMain">
<div class="eqLine">${item.facts.map(pair).join('')}${!noteOnSettings ? noteHtml : ''}</div>
${item.settings.length ? `<div class="eqLine eqSet">${item.settings.map(pair).join('')}${noteOnSettings ? noteHtml : ''}</div>` : ''}
</div>
</div>`
    })
    .join('\n')}
</div>
</div>`
    : ''

  // New Measurement (NewMeasurement + NM_ROWS / WInline atoms).
  const nmCols = ['', 'M1', 'M2', 'M3', 'M4', 'M5']
  const nmRows = ['Time (24 h)', 'Hold (ft)', 'Cut (ft)', 'DTW Below MP (ft)', 'DTW BGS (ft)']
  const newMeasurement = `<div class="nm">
<div class="nmBand">
<h2>New Measurement</h2>
<p class="prev">${esc(m.previous)}</p>
</div>
<div class="nmbox">
<div class="wrow nmItem">
<p class="wf"><strong>Date (MM/DD/YYYY)</strong><span class="space" role="presentation"></span></p>
<p class="wf last"><strong>Staff</strong><span class="space" role="presentation"></span></p>
</div>
<table class="mgrid nmItem">
<thead><tr>${nmCols.map((h, i) => `<th${i === 0 ? ' class="corner"' : ''}${i === 5 ? ' style="border-right-color:#828690"' : ''}>${h || '&#160;'}</th>`).join('')}</tr></thead>
<tbody>
${nmRows.map((label) => `<tr><th scope="row">${esc(label)}</th>${nmCols.slice(1).map(() => '<td>&#160;</td>').join('')}</tr>`).join('\n')}
</tbody>
</table>
<div class="wrow nmItem">
<p class="wf"><strong>Method</strong><span class="rule" role="presentation"></span></p>
<p class="wf last"><strong>Level Status</strong><span class="rule" role="presentation"></span></p>
</div>
<div class="gnField">
<p class="gnLabel"><strong>Notes</strong></p>
<div class="gnArea" role="presentation" aria-hidden="true"></div>
</div>
</div>
</div>`

  return `<div class="sheet-page">
${header}
${top}
${lmTable}
${equipment}
${newMeasurement}
</div>`
}

// ─── page 2: the owner leave-behind ─────────────────────────────────────────

/** Logo (OwnerPage `Logo`): decorative vector + wordmark — aria-hidden. */
const logoSvg = `<svg class="logo" role="img" aria-label="NMBG logo: New Mexico Bureau of Geology and Mineral Resources" viewBox="0 0 80 50" width="80" height="50" aria-hidden="true" focusable="false">
<rect width="80" height="50" rx="3" fill="#1b4f72"></rect>
<path d="M8 32 L19 15 L25 24 L31 17 L42 32 Z" fill="#8fb8d4"></path>
<path d="M8 36 q4.5 -3 9 0 t9 0 t9 0 t9 0" fill="none" stroke="#fff" stroke-width="1.6"></path>
<text x="47" y="22" fill="#fff" style="font:700 7.5px 'Public Sans',sans-serif">NMBG</text>
<text x="47" y="31" fill="#cfe0ec" style="font:400 5.2px 'Public Sans',sans-serif">Geology &amp;</text>
<text x="47" y="38" fill="#cfe0ec" style="font:400 5.2px 'Public Sans',sans-serif">Mineral Res.</text>
</svg>`

export const ownerPageHtml = (args: {
  well: IWell
  model: FieldSheetModel
  hydrographImage?: string | null
  qrDataUrl?: string
  weaverUrl: string | null
}): string => {
  const { well, model: m } = args
  const siteName = siteNameOf(well)
  const depth = fixed(well.well_depth)
  const mpHeight = fixed(well.measuring_point_height)
  // Footer A (R5): the resolved model staff name only — no phone, no
  // staff email or address (production has no verified number in 1635).
  const fieldStaffName = m.fieldStaff?.name ?? ''

  // Header (hdr2): title + subtitle.
  const header = `<header class="hdr2">
${logoSvg}
<div class="titles">
<h1>Your Well: ${esc(siteName || text(well.name))}</h1>
<p class="sub">Healy Collaborative Groundwater Monitoring Network</p>
</div>
</header>`

  // fn-info rows (InfoKv): Site Name | Well Depth | MP Height; Point ID | OSEPOD ID | —.
  const infoKv = (k: string, v: string) => `<p class="kv2"><strong>${esc(k)}</strong><span class="val">${esc(v)}</span></p>`
  const fnInfo = `<div class="fnInfo">
<div class="fnInfoRow">
${infoKv('Site Name', siteName)}
${infoKv('Well Depth', depth ? `${depth} ${unitOf(well.well_depth_unit)}` : '')}
${infoKv('MP Height', mpHeight ? `${mpHeight} ${unitOf(well.measuring_point_height_unit)}` : '')}
</div>
<div class="fnInfoRow">
${infoKv('Point ID', text(well.name))}
${infoKv('OSEPOD ID', oseOf(well))}
<span class="kv2"></span>
</div>
</div>`

  // Chart card: title + hydrograph image (or the unavailable placeholder).
  const chartTitle = m.yearSpan ? `Depth to Water · ${esc(m.yearSpan)}` : 'Depth to Water'
  const chart = `<div class="hydbox">
<div class="hydTitleRow"><h2>${chartTitle}</h2></div>
${args.hydrographImage
    ? `<img class="hydImage" role="img" aria-label="Compiled hydrograph: depth to water versus time, ${esc(m.yearSpan || 'all years')}" src="${args.hydrographImage}">`
    : `<div class="hydEmpty"><p>Hydrograph unavailable</p></div>`}
</div>`

  // Today's Measurement (tm block).
  const tm = `<div class="tm">
<div class="tmHead">
<h2>Today's Measurement</h2>
${m.lastRecorded ? `<p class="tmPrev">${esc(m.lastRecorded)}</p>` : ''}
</div>
<p class="tmSub">Your water level measured on this visit:</p>
<div class="tmLine">
<p class="d">Date:</p>
<p class="lbl">Depth to water:</p>
<p class="unit">${esc(m.depthUnit)}</p>
</div>
</div>`

  // Recent readings table (READING_COLS; BGS header carries the unit).
  const rdCols = READING_COLS.map((c) =>
    c.key === 'bgs' ? { ...c, label: `Depth to water below ground surface (${m.depthUnit})` } : c
  )
  const readings = `<table class="tbl readTbl">
${colWidths(rdCols)}
<thead><tr>${rdCols.map((c) => `<th${c.num ? ' class="num"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead>
<tbody>
${m.readings
    .map(
      (row) =>
        `<tr>${rdCols.map((c) => { const v = row[c.key] ?? ''; return `<td${c.num ? ' class="num"' : ''}>${v ? esc(v) : '&#160;'}</td>`; }).join('')}</tr>`
    )
    .join('\n')}
</tbody>
</table>
<p class="tblnote">Each date is one visit by a hydrographer. When the dots are far apart, no one measured your well in between.</p>`

  // Footer (foot): QR block + questions block + email line.
  const footer = `<div class="foot">
<div class="footR1">
<div class="qrblk">
<p class="qrLead">See your well data online</p>
${args.qrDataUrl
    ? `<img class="qrImage" role="img" aria-label="QR code linking to this well's page in Weaver" src="${args.qrDataUrl}">`
    : `<div class="qrPlaceholder" role="presentation"><p>QR</p></div>`}
<p class="qrUrl">${esc(args.weaverUrl ? args.weaverUrl.replace(/^https?:\/\//, '') : '')}</p>
</div>
<div class="ask">
<p class="askQ">For questions?</p>
<p class="askLine">New Mexico Bureau of Geology &amp; Mineral Resources</p>
${fieldStaffName ? `<p class="askLine"><strong>Measured by</strong> ${esc(fieldStaffName)}</p>` : ''}
</div>
</div>
<p class="emailText">For questions email us at nmbg-waterlevels@nmt.edu</p>
</div>`

  return `<div class="sheet-page">
${header}
${fnInfo}
${chart}
${tm}
${readings}
${footer}
</div>`
}

// ─── document assembly ───────────────────────────────────────────────────────

export const buildSheetHtml = (args: {
  /** One `.sheet-page` per printed page, in order (pagesFor semantics). */
  pages: string[]
}): string => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Field Compilation Notes</title>
<style>
${sheetCss()}
</style>
</head>
<body>
${args.pages.join('\n')}
</body>
</html>
`
