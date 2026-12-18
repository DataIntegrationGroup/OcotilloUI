export type StatusSource = {
  groundwater_level_reason?: string | null
  level_status?: string | null
}

export const levelStatusOf = (o: StatusSource | null | undefined): string =>
  (o?.groundwater_level_reason ?? o?.level_status ?? '').trim()
