/**
 * Sensor health grid, built on the shared DataTable kit the Contacts and Wells
 * lists use: toolbar search, header sort and filter popovers, column menu,
 * pagination, and the same expandable rows Contacts uses for detail. The
 * report arrives whole and sorted problems-first by the API, so sorting,
 * filtering and paging all run client side.
 */

import {
  type ColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingFn,
  useReactTable,
} from '@tanstack/react-table'
import { type ReactNode, useMemo, useState } from 'react'
import {
  DataTable,
  DataTableColumnHeader,
  DataTablePagination,
  DataTableToolbar,
} from '@/components/DataTable'
import { Badge } from '@/components/ui/badge'
import { BatteryMeter, StatusBadge } from './parts'
import {
  formatElapsed,
  type HealthStatus,
  type SensorHealthRow,
  STATUS_LABEL,
} from './sensorHealth'

const PAGE_SIZE_OPTIONS = [20, 50, 100]

const STATUS_RANK: Record<HealthStatus, number> = {
  critical: 0,
  warning: 1,
  unknown: 2,
  ok: 3,
}

const byStatus: SortingFn<SensorHealthRow> = (a, b) =>
  STATUS_RANK[a.original.status] - STATUS_RANK[b.original.status]

export interface SensorHealthTableProps {
  rows: SensorHealthRow[]
  now: Date
  isLoading?: boolean
  isSample?: boolean
  rowKey: (row: SensorHealthRow) => string
  renderDetail: (row: SensorHealthRow) => ReactNode
}

export function SensorHealthTable({
  rows,
  now,
  isLoading = false,
  isSample = false,
  rowKey,
  renderDetail,
}: SensorHealthTableProps) {
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())

  const sensorTypes = useMemo(
    () => [...new Set(rows.map((r) => r.sensor_type))].sort(),
    [rows]
  )

  const columns = useMemo<ColumnDef<SensorHealthRow>[]>(
    () => [
      {
        id: 'status',
        accessorFn: (row) => row.status,
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Status" />
        ),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
        sortingFn: byStatus,
        filterFn: 'equalsString',
        meta: {
          label: 'Status',
          headClassName: 'w-40',
          filter: {
            type: 'select',
            options: (Object.keys(STATUS_RANK) as HealthStatus[]).map(
              (status) => ({ value: status, label: STATUS_LABEL[status] })
            ),
          },
        },
      },
      {
        id: 'point_id',
        accessorFn: (row) => row.point_id ?? '',
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Well" />
        ),
        cell: ({ row }) => (
          <span className="font-medium">{row.original.point_id ?? '—'}</span>
        ),
        filterFn: 'includesString',
        meta: {
          label: 'Well',
          headClassName: 'w-32',
          filter: { type: 'text', placeholder: 'PointID' },
        },
      },
      {
        id: 'sensor_type',
        accessorFn: (row) => row.sensor_type,
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Sensor" />
        ),
        cell: ({ row }) => (
          <div className="flex flex-col">
            <span className="flex items-center gap-1.5">
              {row.original.sensor_type}
              {isSample ? (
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
        filterFn: 'equalsString',
        meta: {
          label: 'Sensor type',
          headClassName: 'w-56',
          filter: {
            type: 'select',
            options: sensorTypes.map((t) => ({ value: t, label: t })),
          },
        },
      },
      {
        id: 'last_data_at',
        accessorFn: (row) =>
          row.last_data_at ? new Date(row.last_data_at).getTime() : undefined,
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Last data" />
        ),
        cell: ({ row }) =>
          row.original.last_data_at ? (
            formatElapsed(row.original.last_data_at, now)
          ) : (
            <span className="text-muted-foreground">Never</span>
          ),
        sortUndefined: 'last',
        enableColumnFilter: false,
        meta: { label: 'Last data', headClassName: 'w-32' },
      },
      {
        id: 'battery',
        accessorFn: (row) =>
          row.battery_percent ?? row.battery_voltage ?? undefined,
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="Battery" />
        ),
        cell: ({ row }) => <BatteryMeter row={row.original} />,
        sortUndefined: 'last',
        enableColumnFilter: false,
        meta: { label: 'Battery', headClassName: 'w-32' },
      },
      {
        id: 'summary',
        accessorFn: (row) => row.summary,
        header: ({ column }) => (
          <DataTableColumnHeader column={column} title="What's wrong" />
        ),
        cell: ({ row }) =>
          row.original.summary || (
            <span className="text-muted-foreground">All checks passing</span>
          ),
        enableSorting: false,
        enableColumnFilter: false,
        meta: { label: "What's wrong", cellClassName: 'max-w-0 truncate' },
      },
    ],
    [now, isSample, sensorTypes]
  )

  const table = useReactTable({
    data: rows,
    columns,
    getRowId: rowKey,
    state: { globalFilter: search },
    onGlobalFilterChange: setSearch,
    globalFilterFn: (row, _columnId, value: string) => {
      const needle = value.trim().toLowerCase()
      if (!needle) return true
      const r = row.original
      return [r.point_id, r.serial_no, r.sensor_type, r.vendor_name, r.summary]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(needle))
    },
    initialState: { pagination: { pageIndex: 0, pageSize: 20 } },
    autoResetPageIndex: true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const shown = table.getFilteredRowModel().rows.length

  return (
    <div className="flex flex-col gap-3">
      <DataTableToolbar
        table={table}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search wells, serials…"
        searchAriaLabel="Search sensors"
        summary={
          shown === rows.length
            ? `${rows.length.toLocaleString()} sensors`
            : `${shown.toLocaleString()} of ${rows.length.toLocaleString()} sensors`
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        emptyMessage="No sensors match these filters."
        isRowExpanded={(row) => expanded.has(rowKey(row))}
        onExpandedRowChange={(row, isOpen) =>
          setExpanded((current) => {
            const next = new Set(current)
            if (isOpen) next.add(rowKey(row))
            else next.delete(rowKey(row))
            return next
          })
        }
        getExpandedRowLabel={(row) => row.point_id ?? row.serial_no}
        renderExpandedRow={renderDetail}
      />

      <DataTablePagination table={table} pageSizeOptions={PAGE_SIZE_OPTIONS} />
    </div>
  )
}
