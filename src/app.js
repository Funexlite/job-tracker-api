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

app.use("/api/auth", authRouter); // public: register and login (and /me, which checks its own token)

// requireAuth, so every applications route is protected
app.use("/api/applications", requireAuth, applicationsRouter);

// unmatched routes
app.use(notFound);
// error handler
app.use(errorHandler);

export default app;