import express from "express";
import cors from "cors";
import { runGraph } from "./graph.js";

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(cors());
app.use(express.json());

// Liveness check
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "backend", ts: new Date().toISOString() });
});

// LangGraph chat endpoint
app.post("/api/chat", async (req, res) => {
  const { message } = (req.body ?? {}) as { message?: string };

  if (!message || typeof message !== "string" || !message.trim()) {
    res.status(400).json({ error: "message is required and must be a non-empty string" });
    return;
  }

  try {
    const messages = await runGraph(message.trim());
    res.json({ messages });
  } catch (err) {
    console.error("LangGraph invocation failed:", err);
    res.status(500).json({ error: "graph invocation failed" });
  }
});

app.listen(PORT, () => {
  console.log(`Express backend listening on http://localhost:${PORT}`);
});
