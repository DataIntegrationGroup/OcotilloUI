/**
 * Sensor health (WIP, dev and preview only). Renders OcotilloAPI's
 * GET /sensor-health report as is: the API judges health and sorts problems
 * first, so nothing here depends on the sensor's vendor.
 */

import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangleIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
} from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { Link as RouterLink } from 'react-router'
import { ListPageShell } from '@/components/ListPageShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { STATUS_BADGE_CLASS, STATUS_ICON } from './parts'
import { SensorHealthTable } from './SensorHealthTable'
import {
  formatInterval,
  loadSensorHealth,
  type SensorHealthRow,
  STATUS_LABEL,
} from './sensorHealth'

const rowKey = (row: SensorHealthRow) => `${row.source_id}:${row.serial_no}`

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

function DetailCard({
  title,
  children,
  className,
}: {
  title: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card size="sm" className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {children}
      </CardContent>
    </Card>
  )
}

/** Shown in the expanded row, as Contacts shows email, phone and address. */
function SensorDetail({ row }: { row: SensorHealthRow }) {
  return (
    <div className="grid gap-4 p-4 lg:grid-cols-3">
      <DetailCard title="Checks">
        {row.checks.map((check) => {
          const Icon = STATUS_ICON[check.status]
          return (
            <div key={check.key} className="flex gap-3">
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
      </DetailCard>

      <DetailCard title="Readings">
        <ReadingsStrip row={row} />
        {row.next_step ? (
          <div className="flex flex-col gap-1 rounded-md border bg-muted/40 p-3">
            <span className="font-medium">Suggested next step</span>
            <span className="text-muted-foreground">{row.next_step}</span>
          </div>
        ) : null}
      </DetailCard>

      <DetailCard title={`Sensor (${row.vendor_name})`}>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1.5">
          {[
            { label: 'Type', value: row.sensor_type },
            { label: 'Serial', value: row.serial_no },
            { label: 'Installed', value: row.installed_on ?? '—' },
            {
              label: 'Delivers every',
              value: formatInterval(row.reporting_interval_minutes),
            },
            ...row.vendor_extras,
          ].map((item) => (
            <div key={item.label} className="contents">
              <dt className="text-muted-foreground">{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-2">
          {row.thing_id ? (
            <Button asChild size="sm">
              <RouterLink to={`/ocotillo/well/show/${row.thing_id}`}>
                Open well
              </RouterLink>
            </Button>
          ) : (
            <Button size="sm" disabled title="No matching well in Ocotillo">
              Open well
            </Button>
          )}
          {row.vendor_url ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                row.vendor_url &&
                window.open(row.vendor_url, '_blank', 'noopener')
              }
            >
              Open in {row.vendor_name}
              <ExternalLinkIcon data-icon="inline-end" aria-hidden />
            </Button>
          ) : null}
        </div>
      </DetailCard>
    </div>
  )
}

export const SensorHealthPage = () => {
  const [now, setNow] = useState(() => new Date())

  const query = useQuery({
    queryKey: ['sensor-health', now.getTime()],
    queryFn: loadSensorHealth,
    staleTime: 5 * 60_000,
  })
  const loaded = query.data
  const rows = loaded?.report.sensors ?? []

  return (
    <ListPageShell
      title="Sensor Health"
      description="Every deployed sensor, one row each. Problems first. Expand a row for its checks, readings and vendor details."
      accessResource="ocotillo.sensor-health"
      headerButtons={
        <>
          <span className="text-muted-foreground text-sm">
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
        </>
      }
    >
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

      <SensorHealthTable
        rows={rows}
        now={now}
        isLoading={query.isLoading}
        isSample={loaded?.isSample ?? false}
        rowKey={rowKey}
        renderDetail={(row) => <SensorDetail row={row} />}
      />

      <p className="text-muted-foreground text-xs">
        Sorted by status, then longest since last data, until you sort by a
        column. Reporting compares the last reading with how often the
        deployment should deliver. The Ocotillo API runs every check; this page
        only shows the result.
      </p>
    </ListPageShell>
  )
}

export default SensorHealthPage
