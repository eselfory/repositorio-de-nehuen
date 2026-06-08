export class HttpError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
export function assertFiniteNumber(value, message) {
    if (!Number.isFinite(value)) {
        throw new HttpError(400, message);
    }
}
