import express from "express";
import router from "./routes/applications.js";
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
app.use("/api/applications", router);

// unmatched routes
app.use(notFound);
// error handler
app.use(errorHandler);

export default app;