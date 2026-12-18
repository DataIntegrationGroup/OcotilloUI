/** Status badge and battery cell, shared by the table and the detail sheet. */
import {
  AlertTriangleIcon,
  CheckIcon,
  ClockIcon,
  HelpCircleIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  type HealthStatus,
  type SensorHealthRow,
  STATUS_LABEL,
} from './sensorHealth'

export const STATUS_BADGE_CLASS: Record<HealthStatus, string> = {
  critical: 'border-destructive/30 bg-destructive/10 text-destructive',
  warning: 'border-warning/50 bg-warning/15 text-foreground',
  ok: 'border-success/30 bg-success/10 text-success',
  unknown: 'border-border bg-muted text-muted-foreground',
}

export const STATUS_ICON: Record<HealthStatus, typeof CheckIcon> = {
  critical: AlertTriangleIcon,
  warning: ClockIcon,
  ok: CheckIcon,
  unknown: HelpCircleIcon,
}

export function StatusBadge({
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

export function BatteryMeter({ row }: { row: SensorHealthRow }) {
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
