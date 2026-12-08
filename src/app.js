import { readFileSync } from "node:fs";
import swaggerUi from "swagger-ui-express";
import YAML from "yaml";
import { config } from "./config.js";
import express from "express";
import authRouter from "./routes/auth.js";
import applicationsRouter from "./routes/applications.js";
import { requireAuth } from "./middleware/requireAuth.js";
import { notFound, errorHandler } from "./middleware/errorHandler.js";

// The API description lives in openapi.yaml
const openapi = YAML.parse(readFileSync(new URL("../openapi.yaml", import.meta.url), "utf8"));

const app = express();
app.disable("x-powered-by"); // no need to tell the world which framework this is
// parse body
app.use(express.json());

if (!config.isTest) {
    app.use((req, res, next) => {
        console.log(`${req.method} ${req.originalUrl}`); // a tiny request logger
        next();
    });
}

// confirm the server is up
app.get("/api/health", (req, res) => res.json({ status: "ok" }));


// Interactive documentation: open http://localhost:3000/api/docs
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapi));
app.get("/api/openapi.json", (req, res) => res.json(openapi));

app.use("/api/auth", authRouter); // public: register and login (and /me, which checks its own token)

// requireAuth, so every applications route is protected
app.use("/api/applications", requireAuth, applicationsRouter);

// unmatched routes
app.use(notFound);
// error handler
app.use(errorHandler);

export default app;