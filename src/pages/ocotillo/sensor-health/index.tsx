/**
 * Sensor health (WIP, dev and preview only). One row per active deployment,
 * problems first, with three checks that apply to every sensor type. See
 * `sensorHealth.ts` for the checks and the row contract.
 */

import { useQuery } from '@tanstack/react-query'
import {
  type ColumnDef,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table'
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  ExternalLinkIcon,
  HelpCircleIcon,
  RefreshCwIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { DataTable } from '@/components/DataTable/DataTable'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { demoSensorHealthRows } from './demoData'
import {
  fetchWellntelHealthRows,
  WELLNTEL_SENSOR_TYPE,
} from './sources/wellntel'
import {
  BATTERY_CRITICAL_PERCENT,
  BATTERY_WARN_PERCENT,
  compareRows,
  type EvaluatedRow,
  evaluate,
  formatElapsed,
  formatInterval,
  type HealthStatus,
  STATUS_LABEL,
} from './sensorHealth'

type StatusFilter = 'all' | 'critical' | 'warning' | 'ok'
const ALL_TYPES = '__all__'

const STATUS_BADGE_CLASS: Record<HealthStatus, string> = {
  critical: 'border-destructive/30 bg-destructive/10 text-destructive',
  warning: 'border-warning/50 bg-warning/15 text-foreground',
  ok: 'border-success/30 bg-success/10 text-success',
  unknown: 'border-border bg-muted text-muted-foreground',
}

const STATUS_ICON: Record<HealthStatus, typeof CheckIcon> = {
  critical: AlertTriangleIcon,
  warning: ClockIcon,
  ok: CheckIcon,
  unknown: HelpCircleIcon,
}

function StatusBadge({
  status,
  className,
}: {
  status: HealthStatus
  className?: string
}) {
  const Icon = STATUS_ICON[status]
  return (
    <Badge
      variant="outline"
      className={cn(STATUS_BADGE_CLASS[status], className)}
    >
      <Icon data-icon="inline-start" aria-hidden />
      {STATUS_LABEL[status]}
    </Badge>
  )
}

function BatteryMeter({ percent }: { percent: number | null }) {
  if (percent === null) {
    return <span className="text-muted-foreground">—</span>
  }
  const tone =
    percent < BATTERY_CRITICAL_PERCENT
      ? 'bg-destructive'
      : percent < BATTERY_WARN_PERCENT
        ? 'bg-warning'
        : 'bg-foreground/60'
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 w-12 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`Battery ${percent}%`}
      >
        <div className={cn('h-full', tone)} style={{ width: `${percent}%` }} />
      </div>
      <span className="tabular-nums">{percent}%</span>
    </div>
  )
}

function ReadingsStrip({ row }: { row: EvaluatedRow }) {
  const perDay = Math.round((24 * 60) / row.reportingIntervalMinutes)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-medium text-sm">Readings per day, last 14 days</h3>
        <span className="text-muted-foreground text-xs">
          {perDay} expected per day
        </span>
      </div>
      <div className="flex gap-1">
        {row.dailyCounts.map((day) => {
          const tone =
            day.received >= perDay
              ? 'bg-success'
              : day.received > 0
                ? 'bg-warning'
                : 'bg-muted ring-1 ring-border ring-inset'
          return (
            <div
              key={day.date}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <div
                className={cn('h-6 w-full rounded-sm', tone)}
                title={`${day.date}: ${day.received} of ${perDay}`}
              />
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {Number(day.date.slice(8))}
              </span>
            </div>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-3 text-muted-foreground text-xs">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-success" /> All expected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-warning" /> Some missing
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-muted ring-1 ring-border ring-inset" />{' '}
          None
        </span>
      </div>
    </div>
  )
}

function SensorDetail({ row }: { row: EvaluatedRow }) {
  return (
    <div className="flex flex-col gap-5 overflow-y-auto px-4 pb-6">
      <StatusBadge status={row.status} className="h-6 px-2.5 text-sm" />

      <section className="flex flex-col">
        <h3 className="mb-1 font-medium text-sm">Checks</h3>
        {row.checks.map((check) => {
          const Icon = STATUS_ICON[check.status]
          return (
            <div
              key={check.key}
              className="flex gap-3 border-b py-3 last:border-b-0"
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-md border',
                  STATUS_BADGE_CLASS[check.status]
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{check.label}</span>
                  <span className="text-muted-foreground text-xs">
                    {STATUS_LABEL[check.status]}
                  </span>
                </div>
                <span className="text-muted-foreground">{check.message}</span>
              </div>
            </div>
          )
        })}
      </section>

      <ReadingsStrip row={row} />

      {row.nextStep && (
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="font-medium">Suggested next step</span>
            <span className="text-muted-foreground">{row.nextStep}</span>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {row.thingId ? (
          <Button asChild>
            <RouterLink to={`/ocotillo/well/show/${row.thingId}`}>
              Open well
            </RouterLink>
          </Button>
        ) : (
          <Button disabled title="Sample data has no real well">
            Open well
          </Button>
        )}
        <Button variant="outline" disabled title="Not built yet">
          Log a field visit
        </Button>
        <Button
          variant="outline"
          disabled={!row.vendorUrl}
          onClick={() =>
            row.vendorUrl && window.open(row.vendorUrl, '_blank', 'noopener')
          }
        >
          Open in {row.vendorName}
          <ExternalLinkIcon data-icon="inline-end" aria-hidden />
        </Button>
      </div>

      <Separator />

      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="ghost" size="sm" className="group -ml-2.5">
            <ChevronDownIcon
              className="transition-transform group-data-[state=closed]:-rotate-90"
              aria-hidden
            />
            Vendor details ({row.vendorName})
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2">
            {row.vendorExtras.map((extra) => (
              <div key={extra.label} className="contents">
                <dt className="text-muted-foreground">{extra.label}</dt>
                <dd>{extra.value}</dd>
              </div>
            ))}
          </dl>
        </CollapsibleContent>
      </Collapsible>
    </div>
  )
}

export const SensorHealthPage = () => {
  const [now, setNow] = useState(() => new Date())
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [typeFilter, setTypeFilter] = useState(ALL_TYPES)
  const [selectedId, setSelectedId] = useState<number | null>(null)

  // Each live source replaces its own sample rows once it answers. A source
  // that fails keeps its sample rows, and the banner says why.
  const wellntel = useQuery({
    queryKey: ['sensor-health', 'wellntel', now.getTime()],
    queryFn: () => fetchWellntelHealthRows(now),
    retry: false,
    staleTime: 5 * 60_000,
  })

  const rows = useMemo(() => {
    const live = wellntel.data ?? []
    const sample = demoSensorHealthRows(now).filter(
      (row) => !(live.length > 0 && row.sensorType === WELLNTEL_SENSOR_TYPE)
    )
    return [...live, ...sample]
      .map((row) => evaluate(row, now))
      .sort(compareRows)
  }, [now, wellntel.data])

  const wellntelLive = (wellntel.data?.length ?? 0) > 0

  const sensorTypes = useMemo(
    () => [...new Set(rows.map((r) => r.sensorType))].sort(),
    [rows]
  )

  const byType = useMemo(
    () =>
      typeFilter === ALL_TYPES
        ? rows
        : rows.filter((r) => r.sensorType === typeFilter),
    [rows, typeFilter]
  )

  const counts = useMemo(
    () => ({
      critical: byType.filter((r) => r.status === 'critical').length,
      warning: byType.filter((r) => r.status === 'warning').length,
      ok: byType.filter((r) => r.status === 'ok').length,
      all: byType.length,
    }),
    [byType]
  )

  const visible = useMemo(
    () =>
      statusFilter === 'all'
        ? byType
        : byType.filter((r) => r.status === statusFilter),
    [byType, statusFilter]
  )

  const columns = useMemo<ColumnDef<EvaluatedRow>[]>(
    () => [
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'well',
        header: 'Well',
        cell: ({ row }) => (
          <span className="font-medium text-primary">
            {row.original.pointId}
          </span>
        ),
      },
      {
        id: 'sensor',
        header: 'Sensor',
        cell: ({ row }) => (
          <div className="flex flex-col py-1">
            <span className="flex items-center gap-1.5">
              {row.original.sensorType}
              {row.original.source === 'sample' ? (
                <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                  Sample
                </Badge>
              ) : null}
            </span>
            <span className="text-muted-foreground text-xs">
              {row.original.serialNo}
            </span>
          </div>
        ),
      },
      {
        id: 'lastData',
        header: 'Last data',
        cell: ({ row }) =>
          row.original.lastDataAt ? (
            formatElapsed(row.original.lastDataAt, now)
          ) : (
            <span className="text-muted-foreground">Never</span>
          ),
      },
      {
        id: 'battery',
        header: 'Battery',
        cell: ({ row }) => (
          <BatteryMeter percent={row.original.batteryPercent} />
        ),
      },
      {
        id: 'summary',
        header: "What's wrong",
        cell: ({ row }) =>
          row.original.summary || (
            <span className="text-muted-foreground">All checks passing</span>
          ),
      },
    ],
    [now]
  )

  const table = useReactTable({
    data: visible,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => String(row.deploymentId),
  })

  const selected = rows.find((r) => r.deploymentId === selectedId) ?? null

  const filters: { value: StatusFilter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: counts.all },
    { value: 'critical', label: 'Needs attention', count: counts.critical },
    { value: 'warning', label: 'Check soon', count: counts.warning },
    { value: 'ok', label: 'OK', count: counts.ok },
  ]

  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading font-semibold text-2xl">Sensor health</h1>
          <p className="text-muted-foreground text-sm">
            Every deployed sensor, one row each. Problems first.
          </p>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <span>
            Checked{' '}
            {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Refresh"
            onClick={() => setNow(new Date())}
          >
            <RefreshCwIcon />
          </Button>
        </div>
      </div>

      <Card size="sm" className="border-warning/50 bg-warning/10">
        <CardContent className="flex gap-2 text-sm">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="flex flex-col gap-1">
            <span>
              <span className="font-medium">Partly sample data.</span> Van Essen
              Diver rows are made up.{' '}
              {wellntelLive
                ? 'Wellntel rows are live from the Wellntel API, which reports no battery.'
                : wellntel.isLoading
                  ? 'Loading Wellntel readings…'
                  : 'Wellntel rows are made up too.'}{' '}
              This page only shows on dev and preview builds.
            </span>
            {wellntel.error ? (
              <span className="text-muted-foreground">
                Couldn't load Wellntel: {(wellntel.error as Error).message}
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Status">
          {filters.map((f) => (
            <Button
              key={f.value}
              variant={statusFilter === f.value ? 'default' : 'outline'}
              aria-pressed={statusFilter === f.value}
              onClick={() => setStatusFilter(f.value)}
            >
              {f.label}
              <span className="tabular-nums opacity-70">{f.count}</span>
            </Button>
          ))}
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-52" aria-label="Sensor type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TYPES}>All sensor types</SelectItem>
            {sensorTypes.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <DataTable
        table={table}
        emptyMessage="No sensors match these filters."
        onRowClick={(row) => setSelectedId(row.deploymentId)}
        isRowSelected={(row) => row.deploymentId === selectedId}
      />

      <p className="text-muted-foreground text-xs">
        Sorted by status, then longest since last data. Reporting compares the
        last reading with how often the deployment should deliver. Battery is
        low under {BATTERY_WARN_PERCENT}% and critical under{' '}
        {BATTERY_CRITICAL_PERCENT}%.
      </p>

      <Sheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <SheetContent className="w-full sm:max-w-md">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="font-heading text-xl">
                  {selected.pointId}
                </SheetTitle>
                <SheetDescription>
                  {selected.sensorType} · {selected.serialNo}
                  {selected.installedOn
                    ? ` · installed ${selected.installedOn}`
                    : ''}{' '}
                  · delivers every{' '}
                  {formatInterval(selected.reportingIntervalMinutes)}
                </SheetDescription>
              </SheetHeader>
              <SensorDetail row={selected} />
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}

export default SensorHealthPage
