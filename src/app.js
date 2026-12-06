import express from "express";
import authRouter from "./routes/auth.js";
import applicationsRouter from "./routes/applications.js";
import { requireAuth } from "./middleware/requireAuth.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

const app = express();
// parse body
app.use(express.json());

app.use((req, res, next) => {
    console.log(`${req.method} ${req.originalUrl}`); // a tiny request logger
    next();
});

// confirm the server is up
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

const openApiDocument = {
    openapi: "3.0.3",
    info: {
        title: "Job Tracker API",
        version: "1.0.0",
    },
    servers: [{ url: "/api" }],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT",
            },
        },
    },
    paths: {
        "/health": {
            get: {
                summary: "Check API health",
                responses: {
                    "200": { description: "API is healthy" },
                },
            },
        },
        "/auth/register": {
            post: {
                summary: "Register a user",
                responses: {
                    "200": { description: "Registration successful" },
                },
            },
        },
        "/auth/login": {
            post: {
                summary: "Log in",
                responses: {
                    "200": { description: "Login successful" },
                },
            },
        },
        "/auth/me": {
            get: {
                summary: "Get the authenticated user",
                security: [{ bearerAuth: [] }],
                responses: {
                    "200": { description: "Authenticated user" },
                },
            },
        },
        "/applications": {
            get: {
                summary: "List applications",
                security: [{ bearerAuth: [] }],
                responses: {
                    "200": { description: "Application list" },
                },
            },
            post: {
                summary: "Create an application",
                security: [{ bearerAuth: [] }],
                responses: {
                    "201": { description: "Application created" },
                },
            },
        },
    },
};

app.get("/api/openapi.json", (req, res) => res.json(openApiDocument));

app.use("/api/auth", authRouter); // public: register and login (and /me, which checks its own token)

// requireAuth, so every applications route is protected
app.use("/api/applications", requireAuth, applicationsRouter);

// unmatched routes
app.use(notFound);
// error handler
app.use(errorHandler);

export default app;