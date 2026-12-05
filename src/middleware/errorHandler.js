// An error that carries an HTTP status code
export class HttpError extends Error {
    constructor(status, message, details) {
        super(message);
        this.status = status;
        this.details = details;
    }
}

// Runs when no route matched the request
export function notFound(req, res) {
    res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
    if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message, details: err.details });
    }

    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Request body is not valid JSON." });
    }

    // Anything else, log it for me
    console.error(err);
    res.status(500).json({ error: "Something went wrong on the server." });
}