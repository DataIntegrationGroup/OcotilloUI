import { RefineSnackbarProvider } from '@refinedev/mui'
import type { ReactNode } from 'react'

export const NotificationSnackbarProvider = ({
  children,
}: {
  children: ReactNode
}) => (
  <RefineSnackbarProvider
    anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
  >
    {children}
  </RefineSnackbarProvider>
)
