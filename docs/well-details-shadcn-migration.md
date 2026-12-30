---
generated-by: claude-opus-5-6
generated-on: 2026-12-22
prompted-by: chasemartin
---

# Well details page: migrating from MUI to shadcn/ui and Tailwind

Ticket: [BDMS-1276](https://nmbgmr.atlassian.net/browse/BDMS-1276)

The whole app is moving to shadcn/ui with Tailwind. This document covers how to move the well details page: what it uses today, what replaces each MUI component, which behavior has to survive, and what order to work in.

**How this was checked.** Everything here comes from reading code and tests at `35025d09` on `staging`. Nobody ran the app, ran the test suite, or compared anything visually. Every migration ticket needs its own check in light and dark mode.

## Summary

- MUI is still about 70% of the rendered elements on the page, the top of the ticket's 65 to 70% estimate.
- Four files mix both libraries, not three. The ticket missed `Chemistry.tsx`.
- Most MUI usage is layout and text (`Box`, `Stack`, `Typography`, `Paper`), which converts mechanically. The hard parts are seven `DataGrid` instances, one async `Autocomplete`, and the map card.
- Tailwind classes that conflict with MUI's own styles lose. `AttachmentsUploadDialog.tsx` already has classes that do nothing. See [Cascade order](#cascade-order).
- MUI's `md` is 880px here and Tailwind's `md:` is 768px. Copying breakpoint names across changes the layout. See [Breakpoints](#breakpoints).
- Fourteen of the 17 cards have no direct test. Six cards and controls should get tests before anyone converts them.

## Decisions

Chase Martin made or relayed these on 2026-12-22.

| Topic | Decision |
|---|---|
| Scope | shadcn/ui and Tailwind will cover the entire app, not only this page |
| Tables | Follow the well list page, `WellList` in `src/pages/ocotillo/thing/list.tsx`. See [Data grids](#data-grids) |
| Cards | The final look is a product decision and is still open. Working assumption: close to today's cards, with minimal changes to the shadcn defaults |
| Design system | "Pushed upstream" in the ticket means our design system repo. This app is well out of sync with it, so the app moves to shadcn first and syncing comes after |

What the app-wide scope means for this page:

- Shared components move to shadcn for good. Build replacements for every page that needs them, not just this one.
- Outside tests, about 230 source files import MUI or `@refinedev/mui`. Of those, 37 import `DataGrid`, and 23 files render an `Autocomplete`. This page is an early part of that work, so the patterns it sets will be copied.
- Syncing with the design system is out of scope here. Keep changes to `components/ui` small and deliberate, which will make the later comparison easier.

## Current breakdown

### Scope and method

The count starts at `src/pages/ocotillo/thing/well-show.tsx` and follows every component it renders, including the edit panel, map popup and basemap picker. It leaves out `components/ui/*`, the app shell, and the `components/pdf/*` files, which use react-pdf rather than either library.

| Group | Files | Lines | Share of lines |
|---|---|---|---|
| MUI only | 28 | 5,313 | 56% |
| Mixed MUI and shadcn | 4 | 2,638 | 28% |
| shadcn or Tailwind only | 6 | 930 | 10% |
| Neither (`WellShowTitle.tsx`, `DrawControl.jsx`) | 2 | 598 | 6% |
| Total | 40 | 9,479 | 100% |

Line share is a poor measure for the mixed files. `Chemistry.tsx` is mostly data handling. Counting JSX tags by import source gives a better picture:

| Source | Tags | Share |
|---|---|---|
| MUI, including icons and Refine's `Show` | 420 | 70% |
| `components/ui` | 121 | 20% |
| Plain HTML | 47 | 8% |
| lucide icons | 13 | 2% |

There are also 207 `sx` uses against 92 `className` uses. The tag counts come from a regex over the source, so read them as close estimates. They count tags in the code, not elements at runtime.

These totals cover more files than the ticket's audit, which listed 24, so the two percentages are not a trend.

### By file

"Tags" is MUI / shadcn. The size column is a rough conversion effort.

| Area | File under `src/components/` | Lines | Tags | Status | Size |
|---|---|---|---|---|---|
| Page | `../pages/ocotillo/thing/well-show.tsx` | 564 | 6 / 1 | Mixed | M |
| Header | `OcotilloPageHeader.tsx` | 85 | 3 / 0 | MUI, shared | S |
| Header | `WellShow/WellShowTitle.tsx` | 20 | 0 / 0 | Neither | None |
| Header | `WellStatusChips.tsx` | 154 | 6 / 0 | MUI | S |
| Header | `ChipWithExplain.tsx` | 85 | 8 / 0 | MUI | S |
| Header | `Button/WellPDFActions.tsx` | 315 | 0 / 11 | Done | None |
| Core info | `card/CoreWellInfo.tsx` | 100 | 10 / 0 | MUI | S |
| Map | `card/InteractiveSatelliteMap.tsx` | 651 | 27 / 0 | MUI, shared | L |
| Map | `MapPopupComponent.tsx` | 666 | 24 / 0 | MUI, shared | M |
| Map | `BasemapSelector.tsx` | 118 | 6 / 0 | MUI, shared | S |
| Map | `BasemapControl.tsx` | 74 | 6 / 0 | MUI, shared | S |
| Map | `MapComponent.tsx` | 336 | 1 / 0 | MUI, shared | S |
| Map | `DrawControl.jsx` | 578 | 0 / 0 | Neither | None |
| Hydrograph | `card/Hydrograph.tsx` | 96 | 17 / 0 | MUI | S |
| Hydrograph | `Hydrographs/Hydrograph.tsx` | 204 | 1 / 0 | MUI, shared | M |
| Water levels | `card/RecentWaterLevelObservations.tsx` | 210 | 20 / 0 | MUI, grid | M |
| Notes | `WellShow/Notes.tsx` | 59 | 9 / 0 | MUI | S |
| Equipment | `WellShow/Equipment.tsx` | 353 | 25 / 0 | MUI, grid | M |
| Screens | `WellShow/WellScreens.tsx` | 66 | 6 / 0 | MUI, grid | S |
| Chemistry | `WellShow/Chemistry.tsx` | 1,164 | 27 / 40 | Mixed, two grids | L |
| Alternate IDs | `WellShow/AlternateIds.tsx` | 58 | 6 / 0 | MUI, server grid | M |
| Attachments | `WellShow/Attachments.tsx` | 281 | 27 / 0 | MUI, `Masonry` | M |
| Attachments | `WellShow/AssetPreviewWithOverlay.tsx` | 413 | 18 / 0 | MUI | M |
| Attachments | `WellShow/AssetActions.tsx` | 500 | 10 / 33 | Mixed, shared | M |
| Attachments | `WellShow/AttachmentsUploadDialog.tsx` | 410 | 17 / 11 | Mixed | S |
| OSE and USGS | `card/AttributeInfoCard.tsx` | 246 | 19 / 0 | MUI, grid | M |
| OSE and USGS | `card/OSEPODInfo.tsx`, `card/USGSInfo.tsx` | 30 each | 1 / 0 each | MUI icon only | S |
| OSE and USGS | `ExternalLink.tsx` | 53 | 2 / 0 | MUI, shared | S |
| Side cards | `WellShow/Contacts.tsx` | 221 | 34 / 0 | MUI | S |
| Side cards | `WellShow/MonitoringInfo.tsx` | 173 | 27 / 0 | MUI | S |
| Side cards | `WellShow/OwnerPermissions.tsx` | 215 | 30 / 0 | MUI | S |
| Side cards | `WellShow/ConstructionInfo.tsx` | 269 | 17 / 0 | MUI | S |
| Side cards | `WellShow/GeologyInformation.tsx` | 50 | 7 / 0 | MUI | S |
| Shared | `card/CardHeaderTitle.tsx` | 17 | 2 / 0 | MUI | S |
| Edit panel | `WellEdit/WellEditPanel.tsx`, four `editing/*` files | 615 | 0 / 25 | Done | None |

### Files other pages also use

Changing these changes more than the well page. Name the other pages in the ticket and check them too.

| Component | Also used by |
|---|---|
| `InteractiveSatelliteMapCard` | Project show |
| `MapPopup`, `BasemapSelector` | Map page |
| `BasemapControl` | Contact show, through `AssociatedSitesMap` |
| `MapComponent` | 12 other components and pages |
| `Hydrograph` (the chart) | `HydrographPngExporter`, groundwater level form, `GroundwaterLevelEntryComponent` |
| `AssetActions` | Unassociated assets page |
| `ExternalLink` | Well list columns, `thing-id-link` list |
| `OcotilloPageTitle` | Contact show, project show, chemistry report export, hydrograph correction |
| `ocotilloCardHeaderProps` | `ListPage`, contact show, project show, well PDF preview |
| `OcotilloHeaderButtons` | Contact show, well PDF preview |
| `WellShowTitle` | Well PDF preview |

## Replacement map

### Direct replacements

| MUI | Tags | Replacement |
|---|---|---|
| `Typography` | 115 | `p`, `span` or a heading with text classes |
| `Box` | 111 | `div` with classes |
| `Stack` | 37 | `div` with `flex flex-col gap-*` or `flex gap-*` |
| `Skeleton` | 20 | `ui/skeleton`, sized with `h-*` and `w-*` |
| `Paper`, `Card`, `CardHeader`, `CardContent` | 41 | `ui/card`, through the shared card shell below |
| `Chip` | 13 | `ui/badge`, after adding status variants |
| `Tooltip` | 9 | `ui/tooltip`. `TooltipProvider` is already in `AppProviders.tsx` |
| `Button`, `IconButton`, `ButtonBase` | 14 | `ui/button` with `variant="ghost"` and an `icon-*` size, or a plain `button` for the basemap tiles |
| `DataGrid` | 7 | `DataTable`, see [Data grids](#data-grids) |
| `Divider` | 5 | `ui/separator`, or `divide-y` on the parent |
| `TextField` | 3 | `ui/input` or `ui/textarea`, each with `ui/label` |
| `Popover` | 2 | `ui/popover` |
| `Grid2` | 2 | `grid` classes. `Notes.tsx` only needs a stacked `div` |
| `Table` and its parts | 6 | `ui/table`, or a `dl` for the popup's label and value rows |
| `Link` | 1 | `a` with `text-primary hover:underline` |
| Refine `Show` | 1 | A plain page wrapper, see [Refine's Show](#refines-show) |

### Gaps to fill first

| Gap | Needed by | Recommendation |
|---|---|---|
| Card shell with icon, title and action | Nearly every card | Add a small `SectionCard` built on `ui/card`. Contact show uses the same MUI header block, so keep the name general. The `Paper` header block is copied into 11 files today. This removes the copies and settles spacing once |
| Label and value row | Construction, Geology, Monitoring | `InlineRow` and `FieldRow` are near copies. Add one shared version |
| Status variants on `Badge` | Chips in the header, Monitoring, Owner Permissions, Equipment, Chemistry | Add solid `success`, `warning`, `error` and `info`. The current `destructive` and `filterEmerald` variants are tinted, so they would look different from today's filled chips |
| Toggle group | Construction unit switch | `npx shadcn@latest add toggle-group`. It is built on Radix |
| Async combobox | `AssetActions` well search, and later the other `Autocomplete` uses | One shared component, see below |
| Spinner | `MapComponent` | `npx shadcn@latest add spinner` |
| Masonry layout | Attachments grid | CSS `columns-3` with `break-inside-avoid`, or a plain grid. See [Attachments](#attachments) |
| Row keyboard access in `DataTable` | Equipment | See [Data grids](#data-grids) |

Two things to know before running the shadcn CLI:

- **Combobox.** shadcn's [Combobox docs](https://ui.shadcn.com/docs/components/radix/combobox) point to Base UI for the API, even under the Radix tab. They do not cover remote search or use inside a dialog, and this page needs both. With 23 files rendering an `Autocomplete`, the app needs one shared component. I recommend trying the shadcn Combobox in the `AssetActions` dialog first. If it cannot handle both cases, build on `ui/popover` with `ui/input` and a results list, which means writing the keyboard and ARIA behavior ourselves.
- **Data table guide.** The [shadcn guide](https://ui.shadcn.com/docs/components/radix/data-table) now targets TanStack Table v9. This repo has v8. Follow the repo's `DataTable`, not the guide.

`ui/dialog.tsx` imports `@radix-ui/react-dialog`, which `package.json` does not list. Every other Radix-based file in `ui/` imports from `radix-ui`. Fix this with the component gaps.

## Migration patterns

### Cascade order

Tailwind v4 puts its utilities in a CSS layer. MUI's Emotion styles are not in a layer, and unlayered styles beat layered ones whatever the specificity. So a Tailwind class on a MUI component loses whenever MUI sets the same property.

`AttachmentsUploadDialog.tsx` shows the effect:

```tsx
<Typography className="text-muted-foreground text-xs">
```

`Typography` sets its own font size, so `text-xs` should have no effect and the text should render at 16px. The color class works because `Typography` sets no color by default. `font-medium` and `mb-3` in the same file lose too.

What to do:

- Do not add Tailwind classes to MUI components as a halfway step. Replace the element.
- Expect text in the upload dialog to get smaller once converted. That is the size the author asked for.
- MUI can emit its styles [inside a layer](https://mui.com/material-ui/integrations/tailwindcss/tailwindcss-v4/) through `StyledEngineProvider enableCssLayer`. That could make the app-wide transition easier, because Tailwind classes would then win on MUI components. It also affects every page at once, and I did not confirm that our MUI v6 supports it, so this plan does not depend on it.

### `sx` to classes

MUI spacing is 8px per unit and Tailwind's is 4px, so double the number.

| `sx` or prop | Tailwind |
|---|---|
| `p: 2` | `p-4` |
| `px: 2, py: 1.5` | `px-4 py-3` |
| `spacing={0.75}` | `gap-1.5` |
| `borderRadius: 2` (8px) | `rounded-[8px]`. No step matches: `rounded-lg` is 6px and `rounded-xl` is 10px in this theme |
| `variant="body1"` | `text-base`. The theme drops it to 14px at 600px wide and below |
| `variant="body2"` | `text-sm`, plus `leading-relaxed` to stay close to the theme's 1.6 line height |
| `variant="caption"` | `text-xs` |
| `variant="overline"` | `text-[11px] font-medium uppercase tracking-[0.1em]` |
| `variant="h3"` | `font-heading text-[28px] font-bold`. Keep the `h3` element, Cypress looks for it |
| `'&:hover .asset-overlay'` | `group` on the parent, `group-hover:opacity-100` on the child |
| `'@container (min-width: 480px)'` | `@container` on the parent, `@min-[480px]:` on the child |

Tailwind resets headings and paragraphs, so a bare `h6` or `p` has no size, weight or margin until you add classes.

### Breakpoints

The theme overrides MUI's breakpoint values in `src/constants/breakpoints.ts`. Tailwind's defaults are still active alongside the custom ones.

| MUI key | Width here | Tailwind prefix to use | Same-name prefix |
|---|---|---|---|
| `sm` | 480px | `mobile-lg:` | `sm:` is 640px |
| `md` | 880px | `tablet-lg:` | `md:` is 768px |
| `lg` | 1024px | `desktop:` | `lg:` is 1024px |
| `xl` | 1256px | `desktop-lg:` | `xl:` is 1280px |

`Chemistry.tsx` already has both. Its filters switch to a row at 768px and its summary chips at 880px. Use the named prefixes.

### Theme tokens and dark mode

`ColorModeContextProvider` sets the MUI theme and the `.dark` class from the same value, so both libraries switch together. Converted code needs no `useTheme` or `mode === 'dark'` checks.

| MUI token | Class | Difference to expect |
|---|---|---|
| `background.paper` | `bg-card` | None intended |
| `background.wrapper` | `bg-wrapper` | None intended |
| `text.primary` | `text-foreground` | None intended |
| `text.secondary` | `text-muted-foreground` | Light mode moves from slate-500 to a neutral gray |
| `divider` | `border-border` | Light mode moves from stone-300 to a neutral gray |
| `primary.main` | `text-primary`, `bg-primary` | None intended |
| `error.main` | `text-destructive` | Dark mode gets lighter, red-600 to red-400 |
| `success.main`, `warning.main`, `info.main` | `bg-success`, `bg-warning`, `bg-info` | Dark mode gets lighter. The MUI values do not change by mode |
| `action.hover` | `bg-muted/50` | No exact match. Compare by eye |

Things that need attention:

- All seven grids on this page hard-code `#f0f0f0` cell borders, which do not adapt to dark mode. `DataTable` uses the border token and fixes this.
- In dark mode `--border` and `--card` are the same gray, so a `border` on a card is invisible. MUI's `divider` and `paper` match in the same way today. `ui/card` adds a faint ring that will help with card edges, but dividers inside cards need a visual check.
- `Attachments.tsx` hard-codes `grey.100` and white button backgrounds in the slideshow. Replace them with tokens.
- `AssetActions.tsx` uses `text-destructive-foreground`, but `index.css` defines no such token. The class likely does nothing.

### Icons

Use `lucide-react`, which `components.json` already sets. Suggested matches, to be confirmed by eye:

| MUI | lucide |
|---|---|
| `Directions` | `Navigation` |
| `ContentCopy` | `Copy` |
| `Layers` | `Layers` |
| `Map` | `Map` |
| `StackedLineChart` | `ChartLine` |
| `TableChartOutlined`, `TableRowsOutlined` | `Table2`, `Rows3` |
| `ViewAgendaOutlined` | `LayoutList` |
| `Notes` | `NotebookText` |
| `SettingsInputAntenna` | `RadioTower` |
| `Science` | `FlaskConical` |
| `MoreVertOutlined` | Pick real icons. Both cards use a menu icon as decoration |
| `Image`, `FileUpload` | `Image`, `Upload` |
| `GridView`, `ViewCarousel` | `LayoutGrid`, `GalleryHorizontal` |
| `ChevronLeft`, `ChevronRight` | Same names |
| `OpenInNew` | `ExternalLink`, aliased to avoid our component's name |
| `Engineering`, `Public` | `HardHat`, `Globe` |

### Cards

Before:

```tsx
<Paper elevation={2} sx={{ borderRadius: 2, overflow: 'hidden' }}>
  <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
    <Notes color="primary" />
    <Typography variant="body1" fontWeight="bold">Notes</Typography>
  </Box>
  <Box sx={{ px: 2, py: 1, pb: 3 }}>{children}</Box>
</Paper>
```

After, with the proposed shell:

```tsx
<SectionCard title="Notes" icon={<NotebookText />}>
  {children}
</SectionCard>
```

`ui/card` differs from today's cards. It uses a ring instead of a shadow, 10px corners instead of 8px, and `CardTitle` uses the Outfit heading font at medium weight where cards now use bold Public Sans.

Until product decides, build `SectionCard` on the unmodified `ui/card` and keep today's layout: icon, title and action in one row, with similar spacing. Put any visual overrides in `SectionCard` and leave `ui/card.tsx` alone. If product wants something different, the change is then in one file.

While the page is half converted, old and new cards will sit side by side with these differences. Converting the simple cards in one release keeps that period short.

### Dialogs

`WellEditPanel.tsx`, `AssetActions.tsx` and `Chemistry.tsx` already use `ui/dialog` or `ui/alert-dialog`. Use them as the reference.

- MUI poppers render at z-index 1300 in a portal on `body`. Radix dialogs use `z-50` and trap focus. `AssetActions` sets `disablePortal` on its `Autocomplete`, which keeps the list inside the dialog. Any replacement has to work inside the dialog too.
- `AssetActions` stops the space key from reaching the attachment tile behind the dialog, which would otherwise open the slideshow. A test covers this. Keep it.

### Data grids

The well list page sets the look and behavior for every table in the app. It renders `DataTableToolbar`, `DataTable` and `DataTablePagination` in that order.

| Well list pattern | On the well details cards |
|---|---|
| `DataTable` with its default compact rows and border | Same |
| `DataTableColumnHeader` in every sortable column, with a sort icon | Same |
| Filters opt in per column through `meta.filter`, and active ones show as chips | Leave off unless a card needs them. The lists here are short |
| "Columns" menu to show and hide columns | Use on the wide tables: recent observations, and Chemistry's cross-tab. Set `hideViewOptions` or omit the toolbar elsewhere |
| Search box and record count in the toolbar | Omit. The well list search runs on the server, and these cards have no equivalent |
| `DataTablePagination` below, with a "Rows per page" select | Same, with the smaller page sizes listed below |
| No density control and no column resizing | Drop both, including Equipment's density selector |
| Numbers right-aligned through `meta.align` | Right-align numbers, except in Chemistry's field parameters and in recent observations, which left-align them on purpose today |
| Row click opens the record | Only Equipment has a row action. It selects the row and does not navigate |

The right-hand column is a recommendation, since a card is smaller than a page. Confirm it on the first grid card converted.

Reference code:

- `pages/ocotillo/thing/list.tsx` for the overall pattern, with columns in `wellListColumns.tsx`. The same file holds `SpringList`, which still uses MUI, so copy from `WellList`.
- `ContactShow/AssociatedSitesDetailsCard.tsx` for client-side sorting. Its card shell is still MUI, so copy only the table.

| Card | Data | Behavior to keep |
|---|---|---|
| Alternate IDs | Server-paged through Refine | Server sorting and paging |
| Well Screens | Client | Paging at 10, 25, 50. Loading state |
| Equipment | Client | First row selected by default, click to select, detail panel |
| Recent observations | Client | Paging at 10, 25, 50. Fallback row ID |
| OSE and USGS raw attributes | Client | Paging at 10, 25, 50, 100, starting at 25. Tooltip on descriptions, links in cells |
| Chemistry, tabular and cross-tab | Client | No paging. Sorting off for analysis columns in the cross-tab |

Differences between `DataGrid` and our `DataTable`:

- **Page sizes.** `DataTablePagination` defaults to 25, 50 and 100, and the well list passes 20, 50 and 100. These cards sit among others, so keep them short: pass `pageSizeOptions={[10, 25, 50]}` and set the initial size to 10. Client tables also need `getPaginationRowModel()`.
- **First sort direction.** TanStack v8 sorts numeric columns descending on the first click. MUI sorts ascending. Set `sortDescFirst: false` to keep today's behavior.
- **Date sorting.** The observations grid turns dates into display strings in `valueGetter`, so it sorts on text like "Dec 1, 2026", which orders by month name. Use the ISO value as the accessor and format it in `cell`.
- **Keyboard access.** `DataTable` rows respond to clicks but cannot take focus, and selection sets `data-state` without `aria-selected`. MUI's grid supports arrow keys. Equipment selection would become mouse-only, so add this to `DataTable` first.
- **Column menu.** MUI gives every column a menu to sort, filter and hide, plus resizing. The well list pattern replaces it with sortable headers, opt-in filters and the "Columns" menu. Per-column filtering and resizing go away on these cards.
- **Column width.** `minWidth` and `flex` become classes in `meta.headClassName` and `meta.cellClassName`.
- **Empty state.** The default message is "No records match these filters." Pass one that suits the card.
- **Tests.** `DataTable` calls `useNavigate`, so tests need a router around it.

## Behavior to preserve

### Refine's Show

The page turns off `Show`'s breadcrumb and back button and replaces its header buttons, so `Show` contributes only a card, a header and a content area. A plain wrapper can replace it. Two cautions:

- `ocotilloCardHeaderProps` targets `.MuiCardHeader-*` classes and four other pages use it. Add a Tailwind page header next to it and leave the original until those pages move.
- `useDataGrid` also comes from `@refinedev/mui`. Replace it with `useTable` from `@refinedev/core` when Alternate IDs moves. The tests assert on `useDataGrid` calls and will need updating.

### USGS and OSE lookups depend on the Alternate IDs grid

`well-show.tsx` finds the USGS and OSE POD IDs by searching the rows of the Alternate IDs grid. That grid is server-paged, so from the code, moving to page 2 or filtering it could remove the matching row and turn both cards to "N/A".

This exists today for wells with more IDs than fit on one page. Do not carry it into the new table. Fetch the IDs in a separate query.

### Layout

- The page switches to two columns at 880px of its own width, not the window's, so opening the edit panel can collapse it. Keep `useContainerMinWidth` or use a container query.
- The single-column order interleaves main and side cards. CSS alone cannot reproduce it from two column wrappers, so keep the `mobileCards` list. Crossing the threshold remounts the cards today, including the map.

### Map

- Nearby wells load after the first paint, and the highlighted well is drawn on top.
- Hovering a well opens the popup. Clicking a water or geothermal well goes to its page. Only layers with IDs starting `location-` respond.
- The basemap follows light and dark mode until the user picks one.
- Keep `data-testid="ocotillo-map-container"` and `data-testid="basemap-control-button"`. Cypress uses both.
- The map container needs an explicit height, now 450px, or the map collapses.

### Hydrograph

- The chart reads its background and label colors from `useTheme`. ECharts draws to a canvas, which cannot use Tailwind classes. Replace this with a hook that reads the CSS variables and updates when the mode changes. Check that ECharts accepts `oklch()` colors, since the tokens use them.
- `toPngDataUrl` supplies the hydrograph image for the field sheet PDF. Its default background also comes from the theme.
- Keep the 400px default height, the toolbox and the inverted Y axis.

### Attachments

- Signed URLs expire, so the asset list refetches every 10 minutes and downloads retry after a 403. None of this is styling. Leave it alone.
- `Masonry` places each item in the shortest column. CSS columns fill top to bottom, so visual order would no longer read left to right. A plain grid keeps the order but leaves gaps under short images.
- Tiles open the slideshow on Enter and Space and have a visible focus outline.
- The slideshow box can be resized by dragging.

### Accordions, loading and empty states

- The page has no accordions. `NotesAccordion` is a plain card, so rename it to `NotesCard`. The edit panel's collapsible sections are already shadcn.
- These cards have their own skeletons: core info, map, hydrograph, observations, contacts, monitoring, owner permissions, and OSE and USGS. The status chips and page title do too. Keep each one's size to avoid layout shift.
- Equipment shows its loading state only until the first result, to avoid flicker on refetch.
- Construction, Geology and Notes have no loading state and show "N/A" while loading. That is an existing problem, worth fixing during conversion.

### Chips

- Purpose and visibility chips have a tooltip and open a popover on click. Tooltip and popover must share one trigger, so nest both `asChild` triggers and test hover, click and keyboard.
- Project chips are links and send two analytics calls on click.
- Radix tooltips do not open on touch. MUI's open on a long press. Descriptions in the OSE and USGS cards appear only in tooltips, so touch users would lose them. Use a popover there.

## Test coverage

"Page test" means `src/test/pages/well-show.test.tsx`, which replaces every card with a stub. It checks queries and card order, not the cards.

| Covered directly | By |
|---|---|
| Chemistry | `Chemistry.test.tsx`, 808 lines |
| Asset preview and actions | `AssetPreviewWithOverlay.test.tsx` |
| OSE and USGS card body | `AttributeInfoCard.test.tsx` |
| PDF actions, edit panel | `WellPDFActions.test.tsx`, `WellEditPanel.test.tsx` |
| `DataTable`, `useRefineDataTable` | Their own tests |

The Cypress spec `well-show.cy.ts` renders the real page once. It checks the well name in an `h3`, the three core stats, contact details, the project chip, the map container, and that three card titles exist.

**Tests to add before converting:**

| Component | What to cover |
|---|---|
| Equipment | Default selection, selecting a row, selection after data changes, "Unattached" chip |
| Alternate IDs | Paging and sorting requests. USGS and OSE lookups stay stable |
| Recent observations | Row order, date sorting, empty state, measurement note |
| Construction | Unit switch between inches and feet, "N/A" cases |
| Attachments and upload dialog | Grid and slideshow switch, keyboard opening, file type and size errors, remove, submit |
| Status chips | Popover on click and Enter, project link and its analytics call |

The other cards only display values. A short render test alongside the conversion is enough for them.

**Tests that will need changes:**

- `Chemistry.test.tsx` mocks `@mui/x-data-grid` and asserts on column definitions through that mock. Rewrite those assertions against rendered table headers and cells, ideally in a first commit that passes against the current code.
- `AssetPreviewWithOverlay.test.tsx` mocks `useAutocomplete` from `@refinedev/mui`.
- `well-show.test.tsx` and `FcnReviewFix01Privacy.test.ts` mock `@refinedev/mui`.
- `show-pages.cy.ts` finds a project card by its `MuiPaper-root` class. The well page work does not touch that card, but any later project page work will break it.

## Recommended docs updates

These are recommendations. This ticket does not edit the files.

**`FRONTEND.md`**

- Stack table and "mental model": make shadcn/ui and Tailwind the standard for the whole app. Describe MUI as legacy, still used by unconverted pages and Refine wrappers until they move.
- Say `DataTable` is the standard for tables, not `DataGrid`, and name the well list page as the reference.
- Add sections on `components/ui`, `className` and `cn`, lucide icons, and the cascade order rule.
- Mark the `sx`, `theme.ts` and MUI icon sections as applying to legacy code.
- Fix facts that are already out of date:
  - The breakpoint table lists MUI defaults (600, 900, 1200, 1536). The app uses 480, 880, 1024 and 1256.
  - The show page example uses `useShow` and `Grid`. The page uses `useWellDetails`, `Box` and `Stack`.
  - The nested grid section cites `well-show.tsx`, which has no `Grid2`.
  - The edit page example cites `thing/edit.tsx`, which does not exist.
  - The page title examples do not match the `Name - Wells | Ocotillo` format in the code.
  - `deck` is listed as 20px. The theme has 22px.

**`AGENTS.md`**

- Replace "MUI owns components and theming" in the Style section with the new standard, and add "do not put Tailwind classes on MUI components".

**`docs/data-tables.md`**

- It says all four list pages use MUI X Data Grid and allow one column filter at a time. Wells and Contacts now use `DataTable`. Springs and Locations still use the grid. Split the filter, density and column sections by table type, and say the `DataTable` pattern is where the others are heading.

**New ADR**

- Add `docs/adr/0006-shadcn-tailwind-ui.md` recording that shadcn/ui and Tailwind cover the whole app, that the well list page is the table reference, and that syncing with the design system repo comes after the move. Liz Lyons asked for an ADR in the ticket comments. `docs/adr/README.md` needs an index row.

**Code comments**

- The comment in `index.css` about MUI wiring up dark mode "in Phase 3" is out of date. The wiring exists.

## Migration order

Sizes are rough and assume someone who knows the codebase.

| # | Ticket | Contents | Depends on | Size |
|---|---|---|---|---|
| 1 | Update the docs | The section above, including the ADR | None | S |
| 2 | Fill component gaps | `SectionCard`, label and value row, badge variants, toggle group, spinner, shared combobox, `DataTable` keyboard selection, Radix dialog dependency | 1 | M |
| 3 | Add missing tests | The six rows above | None | M |
| 4 | Convert the display cards | Core info, Notes, Construction, Geology, Monitoring, Owner Permissions, Contacts, hydrograph card, status chips | 2, 3 | M |
| 5 | Convert attachments | `Attachments`, `AssetPreviewWithOverlay`, `AssetActions`, `AttachmentsUploadDialog` | 2, 3 | M |
| 6 | Convert the grid cards | Well Screens first, then observations, OSE and USGS, Equipment. Alternate IDs last, with the ID lookup fix | 2, 3 | L |
| 7 | Convert Chemistry | Tests first, then chips and text, then the two grids | 2, 6 | L |
| 8 | Convert the map card | Card, popup, basemap picker and spinner. Check project show, contact show and the map page | 2 | L |
| 9 | Convert the page shell | Replace `Show`, `Box` and `Stack` in `well-show.tsx`. Add the Tailwind page header and the chart color hook | 4 to 8 | M |

Changes from the provisional list in the handoff:

- `well-show.tsx` moves to the end. Its `useDataGrid` cannot go until Alternate IDs is converted, and the shell is easier to check once the cards have settled.
- The other two small mixed files join the attachments ticket, because all four files render together.
- The grid ticket gains two cards the ticket did not list: recent observations, and OSE and USGS.

Tickets 1 and 3 can start now. Get the product decision on cards before ticket 4 merges, since that is when users first see the new cards. After ticket 2, tickets 4, 5, 6 and 8 can run in parallel.

MUI stays in `package.json` until the rest of the app has moved. Syncing with the design system repo is a separate piece of work after that.

## Per-file checklist

Copy this into each migration PR.

- [ ] Tests for current behavior exist and pass before the conversion starts.
- [ ] No imports from `@mui/*` or `@refinedev/mui` remain in the file.
- [ ] No `sx`, `useTheme` or hard-coded colors remain.
- [ ] Breakpoints use the named prefixes, not `sm:`, `md:` or `xl:`.
- [ ] Loading, empty and error states still appear and keep their size.
- [ ] Buttons, links, tooltips and popovers work by keyboard. Icon buttons have an `aria-label`.
- [ ] Tables follow the well list pattern. Sorting, paging and row selection match the old grid, or the PR says what changed.
- [ ] Analytics events and `data-testid` values are unchanged.
- [ ] Other pages using the file have been checked.
- [ ] Compared with `staging` in light and dark mode, in one and two columns, with the edit panel open.
- [ ] `npm run lint`, `npm run typecheck` and `npm run test:run` pass.

`FRONTEND.md` lists wells with full data for the visual check, such as AR-0025 and TB-0203. `Chemistry.tsx` uses double quotes and semicolons, so put any reformatting in its own commit.

## Open questions

1. **Cards, for product.** Is the working assumption right: close to today, with minimal changes to the shadcn defaults? The visible differences are a ring instead of a shadow, slightly rounder corners, and the heading font in titles.
2. **Combobox.** Is Base UI acceptable as a second primitive library next to Radix? The shadcn Combobox appears to need it.
3. **Attachments grid.** Is reading order or tight packing more important?

## Bugs found along the way

None of these are fixed here. All come from reading the code and need confirming in a browser.

| File | Problem | Fix in ticket |
|---|---|---|
| `well-show.tsx` | USGS and OSE cards can lose their IDs when the Alternate IDs grid changes page | 6 |
| `Chemistry.tsx` | `w-[--radix-dropdown-menu-trigger-width]` is Tailwind v3 syntax. v4 needs `w-(--radix-dropdown-menu-trigger-width)`, so the menu likely does not match its button | 7 |
| `Chemistry.tsx` | Field parameter columns in the cross-tab can be sorted but define no sort value, so sorting likely does nothing | 7 |
| `AttachmentsUploadDialog.tsx` | Text size, weight and margin classes lose to MUI | 5 |
| `AssetActions.tsx` | `text-destructive-foreground` has no token | 5 |
| `RecentWaterLevelObservations.tsx` | Dates sort as formatted text, so by month name instead of by date | 6 |
