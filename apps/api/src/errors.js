/** An error with an HTTP status, for expected problems such as bad input or a missing record. */
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Sends `{ error }` with the right status. Unexpected errors are logged and hidden from the client. */
export function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  console.error(error);
  res.status(500).json({ error: "Something went wrong" });
}
