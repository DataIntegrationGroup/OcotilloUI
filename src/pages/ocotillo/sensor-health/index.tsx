/**
 * Sensor health (WIP, dev and preview only). Renders OcotilloAPI's
 * GET /sensor-health report as is: the API judges health and sorts problems
 * first, so nothing here depends on the sensor's vendor.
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
import {
  formatElapsed,
  formatInterval,
  type HealthStatus,
  loadSensorHealth,
  STATUS_LABEL,
  type SensorHealthRow,
} from './sensorHealth'

type StatusFilter = 'all' | 'critical' | 'warning' | 'ok'
const ALL_TYPES = '__all__'

const rowKey = (row: SensorHealthRow) => `${row.source_id}:${row.serial_no}`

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

const METER_TONE: Record<HealthStatus, string> = {
  critical: 'bg-destructive',
  warning: 'bg-warning',
  ok: 'bg-foreground/60',
  unknown: 'bg-foreground/60',
}

function BatteryMeter({ row }: { row: SensorHealthRow }) {
  const percent = row.battery_percent
  const status =
    row.checks.find((c) => c.key === 'battery')?.status ?? 'unknown'
  if (percent === null) {
    if (row.battery_voltage === null) {
      return <span className="text-muted-foreground">—</span>
    }
    return (
      <span
        className={cn(
          'tabular-nums',
          status === 'critical' && 'text-destructive',
          status === 'warning' && 'text-warning'
        )}
      >
        {row.battery_voltage.toFixed(1)} V
      </span>
    )
  }
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 w-12 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`Battery ${Math.round(percent)}%`}
      >
        <div
          className={cn('h-full', METER_TONE[status])}
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="tabular-nums">{Math.round(percent)}%</span>
    </div>
  )
}

function ReadingsStrip({ row }: { row: SensorHealthRow }) {
  const perDay = Math.round((24 * 60) / row.reporting_interval_minutes)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-medium text-sm">Readings per day, last 14 days</h3>
        <span className="text-muted-foreground text-xs">
          {perDay} expected per day
        </span>
      </div>
      <div className="flex gap-1">
        {row.daily_counts.map((day) => {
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

function SensorDetail({ row }: { row: SensorHealthRow }) {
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

      {row.next_step && (
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="font-medium">Suggested next step</span>
            <span className="text-muted-foreground">{row.next_step}</span>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-2">
        {row.thing_id ? (
          <Button asChild>
            <RouterLink to={`/ocotillo/well/show/${row.thing_id}`}>
              Open well
            </RouterLink>
          </Button>
        ) : (
          <Button disabled title="No matching well in Ocotillo">
            Open well
          </Button>
        )}
        <Button variant="outline" disabled title="Not built yet">
          Log a field visit
        </Button>
        <Button
          variant="outline"
          disabled={!row.vendor_url}
          onClick={() =>
            row.vendor_url && window.open(row.vendor_url, '_blank', 'noopener')
          }
        >
          Open in {row.vendor_name}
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
            Vendor details ({row.vendor_name})
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2">
            {row.vendor_extras.map((extra) => (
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
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const query = useQuery({
    queryKey: ['sensor-health', now.getTime()],
    queryFn: loadSensorHealth,
    staleTime: 5 * 60_000,
  })
  const loaded = query.data
  const rows = loaded?.report.sensors ?? []

  const sensorTypes = useMemo(
    () => [...new Set(rows.map((r) => r.sensor_type))].sort(),
    [rows]
  )

  const byType = useMemo(
    () =>
      typeFilter === ALL_TYPES
        ? rows
        : rows.filter((r) => r.sensor_type === typeFilter),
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

  const columns = useMemo<ColumnDef<SensorHealthRow>[]>(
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
            {row.original.point_id ?? '—'}
          </span>
        ),
      },
      {
        id: 'sensor',
        header: 'Sensor',
        cell: ({ row }) => (
          <div className="flex flex-col py-1">
            <span className="flex items-center gap-1.5">
              {row.original.sensor_type}
              {loaded?.isSample ? (
                <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
                  Sample
                </Badge>
              ) : null}
            </span>
            <span className="text-muted-foreground text-xs">
              {row.original.serial_no}
            </span>
          </div>
        ),
      },
      {
        id: 'lastData',
        header: 'Last data',
        cell: ({ row }) =>
          row.original.last_data_at ? (
            formatElapsed(row.original.last_data_at, now)
          ) : (
            <span className="text-muted-foreground">Never</span>
          ),
      },
      {
        id: 'battery',
        header: 'Battery',
        cell: ({ row }) => <BatteryMeter row={row.original} />,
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
    [now, loaded?.isSample]
  )

  const table = useReactTable({
    data: visible,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getRowId: rowKey,
  })

  const selected = rows.find((r) => rowKey(r) === selectedKey) ?? null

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

      {loaded?.isSample ? (
        <Card size="sm" className="border-warning/50 bg-warning/10">
          <CardContent className="flex gap-2 text-sm">
            <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <span className="font-medium">Sample data.</span> {loaded.reason}{' '}
              Every well and reading below is made up. This page only shows on
              dev and preview builds.
            </span>
          </CardContent>
        </Card>
      ) : loaded ? (
        <div className="flex flex-wrap gap-2 text-sm">
          {loaded.report.sources.map((source) => (
            <Badge
              key={source.id}
              variant="outline"
              className={cn(
                'h-6 px-2.5',
                source.status === 'ok'
                  ? STATUS_BADGE_CLASS.ok
                  : source.status === 'error'
                    ? STATUS_BADGE_CLASS.critical
                    : STATUS_BADGE_CLASS.unknown
              )}
              title={source.message ?? undefined}
            >
              {source.label}:{' '}
              {source.status === 'ok'
                ? `${source.sensor_count} sensors`
                : source.status === 'error'
                  ? 'unreachable'
                  : 'not set up'}
            </Badge>
          ))}
        </div>
      ) : null}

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
        isLoading={query.isLoading}
        emptyMessage="No sensors match these filters."
        onRowClick={(row) => setSelectedKey(rowKey(row))}
        isRowSelected={(row) => rowKey(row) === selectedKey}
      />

      <p className="text-muted-foreground text-xs">
        Sorted by status, then longest since last data. Reporting compares the
        last reading with how often the deployment should deliver. The Ocotillo
        API runs every check; this page only shows the result.
      </p>

      <Sheet
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedKey(null)}
      >
        <SheetContent className="w-full sm:max-w-md">
          {selected && (
            <>
              <SheetHeader>
                <SheetTitle className="font-heading text-xl">
                  {selected.point_id ?? selected.serial_no}
                </SheetTitle>
                <SheetDescription>
                  {selected.sensor_type} · {selected.serial_no}
                  {selected.installed_on
                    ? ` · installed ${selected.installed_on}`
                    : ''}{' '}
                  · delivers every{' '}
                  {formatInterval(selected.reporting_interval_minutes)}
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
