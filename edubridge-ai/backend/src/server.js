import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import topicsRoutes from "./routes/topics.js";
import practiceRoutes from "./routes/practice.js";
import gapsRoutes from "./routes/gaps.js";
import tutorRoutes from "./routes/tutor.js";
import dashboardRoutes from "./routes/dashboard.js";
import executeRoutes from "./routes/execute.js";
import badgesRoutes from "./routes/badges.js";

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true, service: "edubridge-ai-backend" }));

app.use("/api/auth", authRoutes);
app.use("/api/topics", topicsRoutes);
app.use("/api/practice", practiceRoutes);
app.use("/api/gaps", gapsRoutes);
app.use("/api/tutor", tutorRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/execute", executeRoutes);
app.use("/api/badges", badgesRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`EduBridge AI backend running on http://localhost:${PORT}`);
});
