export class HttpError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function assertFiniteNumber(value: number, message: string) {
  if (!Number.isFinite(value)) {
    throw new HttpError(400, message)
  }
}
