import { HttpError } from "./errorHandler.js";
import { verifyToken } from "../tokens.js";


// It expects the header:  Authorization: Bearer <token>
export function requireAuth(req, res, next) {
    const [scheme, token] = (req.headers.authorization ?? "").split(" ");
    if (scheme !== "Bearer" || !token) {
        throw new HttpError(401, "Missing or malformed Authorization header. Use: Bearer <token>");
    }

    let payload;
    try {
        payload = verifyToken(token);
    } catch (error) {
        const message = error.name === "TokenExpiredError" ? "Token has expired. Please log in again." : "Invalid token.";
        throw new HttpError(401, message);
    }

    const id = Number(payload.sub);
    if (!Number.isInteger(id)) throw new HttpError(401, "Invalid token.");

    req.user = { id };
    next();
}