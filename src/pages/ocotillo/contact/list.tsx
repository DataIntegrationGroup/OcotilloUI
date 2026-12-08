import React, { useEffect, useMemo } from 'react'
import { useDataGrid } from '@refinedev/mui'
import { GridColDef } from '@mui/x-data-grid'
import { captureEvent } from '@/analytics/posthog'
import { IContact } from '@/interfaces/ocotillo/IContact'
import { useLink } from '@refinedev/core'
import { formatAppDateTime, formatPhone } from '@/utils'
import { getContactDisplayName } from '@/utils/contactDisplayName'
import { ListPage } from '@/components/ListPage'
import { useAccessCapabilities, useListPageDataGridAnalytics } from '@/hooks'
import { sanitizeContacts } from '@/utils'

export const ContactList: React.FC = () => {
  useEffect(() => {
    captureEvent('feature_used', { feature: 'contacts_list' })
  }, [])

  const { canViewConfidential } = useAccessCapabilities()

  const { dataGridProps } = useDataGrid<IContact>({
    pagination: { pageSize: 50 },
  })

  const dataGridPropsWithAnalytics = useListPageDataGridAnalytics(
    dataGridProps,
    'contacts'
  )

  const visibleContacts = useMemo(
    () => sanitizeContacts(dataGridProps.rows, canViewConfidential),
    [canViewConfidential, dataGridProps.rows]
  )

  const Link = useLink()

  const columns = useMemo<GridColDef<IContact>[]>(
    () => [
      {
        field: 'name',
        headerName: 'Name',
        type: 'string',
        minWidth: 160,
        flex: 1,
        valueGetter: (_: unknown, row: IContact) => getContactDisplayName(row),
      },
      {
        field: 'organization',
        headerName: 'Organization',
        type: 'string',
        minWidth: 180,
        flex: 1,
        valueGetter: (_: unknown, row: IContact) => row.organization ?? '',
      },
      {
        field: 'role',
        headerName: 'Role',
        type: 'string',
        width: 140,
      },
      {
        field: 'contact_type',
        headerName: 'Contact Type',
        width: 140,
      },
      {
        field: 'primary_phone',
        headerName: 'Primary Phone',
        type: 'string',
        width: 160,
        sortable: false,
        valueGetter: (_: unknown, row: IContact) => {
          const primary = pickPrimary(
            row.phones,
            (p) => p.phone_type === 'Primary'
          )
          return primary?.phone_number ?? ''
        },
        renderCell: (params) => {
          if (!canViewConfidential) return <span />
          const primary = pickPrimary(
            params.row.phones,
            (p) => p.phone_type === 'Primary'
          )
          return primary?.phone_number ? (
            <span>{formatPhone(primary.phone_number)}</span>
          ) : (
            <span />
          )
        },
      },
      {
        field: 'primary_email',
        headerName: 'Primary Email',
        type: 'string',
        minWidth: 200,
        flex: 1,
        sortable: false,
        valueGetter: (_: unknown, row: IContact) => {
          const primary = pickPrimary(
            row.emails,
            (e) => e.email_type === 'Primary'
          )
          return primary?.email ?? ''
        },
        renderCell: (params) => {
          if (!canViewConfidential) return <span />
          const primary = pickPrimary(
            params.row.emails,
            (e) => e.email_type === 'Primary'
          )
          return primary?.email ? <span>{primary.email}</span> : <span />
        },
      },
      {
        field: 'things',
        headerName: 'Associated Sites',
        description:
          'Monitoring sites linked to this contact. Sort uses the alphabetically first linked site name.',
        type: 'string',
        minWidth: 180,
        flex: 1,
        valueGetter: (_: unknown, row: IContact) =>
          row.things?.map((thing) => thing.name).join('; ') ?? '',
        renderCell: (params) => {
          const things = params.row.things ?? []
          return (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              {things.map((thing, idx) => (
                <span key={thing.id}>
                  {idx > 0 && ', '}
                  <Link
                    go={{
                      to: {
                        resource: 'ocotillo.thing-well',
                        action: 'show',
                        id: thing.id,
                      },
                    }}
                    onClick={(e: React.MouseEvent) => e.stopPropagation()}
                  >
                    {thing.name}
                  </Link>
                </span>
              ))}
            </div>
          )
        },
      },
      {
        field: 'created_at',
        headerName: 'Created At',
        width: 180,
        valueGetter: (isoDate: string) => formatAppDateTime(isoDate),
      },
    ],
    [canViewConfidential]
  )
  return (
    <>
      <ListPage
        title="Contacts & Owners"
        columns={columns}
        dataGridProps={{ ...dataGridPropsWithAnalytics, rows: visibleContacts }}
        getRowId={(row) => row.id}
        hideHeaderButtons
        onRowClick={(params) =>
          captureEvent('contacts_row_clicked', { contact_id: params.id })
        }
        accessResource="ocotillo.contact"
      />
    </>
  )
}

const pickPrimary = <T,>(
  items: T[] | undefined | null,
  isPrimary: (item: T) => boolean
): T | undefined => {
  if (!items || items.length === 0) return undefined
  return items.find(isPrimary) ?? items[0]
}
