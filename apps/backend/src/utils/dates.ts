// Argentina es UTC-3 sin horario de verano (ART)
const AR_OFFSET_MS = 3 * 60 * 60 * 1000

/**
 * Devuelve medianoche del día actual en Argentina, expresado como fecha UTC.
 * Ej: el 2 de junio a las 22:00 ART = 01:07 UTC del 3 de junio.
 *     startOfDayAR() → 2026-06-02T03:00:00Z (medianoche del 2/6 en ART)
 */
export function startOfDayAR(date: Date = new Date()): Date {
  const local = new Date(date.getTime() - AR_OFFSET_MS)
  local.setUTCHours(0, 0, 0, 0)
  return new Date(local.getTime() + AR_OFFSET_MS)
}

export function endOfDayAR(date: Date = new Date()): Date {
  const start = startOfDayAR(date)
  return new Date(start.getTime() + 24 * 60 * 60 * 1000)
}
