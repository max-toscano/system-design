// graph-canvas — a shared design canvas between you, pi, and the browser.
// The single source of truth is the file .pi/graph.json in the project root.

import { type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import express from "express";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import net from "node:net";

const PORT_PREFERENCE = 3100; // the port we try first; then we probe for a free one if its taken
const GRAPH_FILE = path.join(process.cwd(), ".pi", "graph.json");
const EMPTY_GRAPH = JSON.stringify({ version: 1, nodes: [], edges: [] }, null, 2);

export default function (pi: ExtensionAPI) {
  let port = PORT_PREFERENCE;
  let httpServer: net.Server | null = null;

  pi.on("session_start", async (_event, ctx) => {
    port = await findFreePort(PORT_PREFERENCE);
    httpServer = startServer(port);
    ctx.ui.setStatus("graph", `canvas :${port}`);
  });

  function startServer(port: number): net.Server {
    const app = buildApp();
    return app.listen(port, "127.0.0.1");
  }

  function buildApp() {
    const app = express();

    // Middleware: parse JSON request bodies, reject malformed ones
    app.use(express.json());

    // The current graph state, verbatim from disk
    app.get("/state", async (_req, res) => {
      res.type("application.json").send(await readGraph());
    });

    // Save a new graph state. Body arrives already-parsed via express.json()
    app.post("/state", async (req, res) => {
      await writeGraph(req.body);
      res.status(204).end();
    });

    // The React Flow page itself
    app.get("/", async (_req, res) => {
      res.sendFile(path.join(import.meta.dirname, "graph.html"));
    });

    // Express error handler: anything thrown above lands here as a 400
    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(400).json({ error: String(err) });
    });

    return app;
  }
}

async function readGraph(): Promise<string> {
  try {
    return await fsp.readFile(GRAPH_FILE, "utf-8");
  } catch {
    return EMPTY_GRAPH;
  }
}

async function writeGraph(body: unknown): Promise<void> {
  if (typeof body !== "object" || body === null) {
    throw new Error("body must be a JSON object");
  }
  await fsp.mkdir(path.dirname(GRAPH_FILE), { recursive: true });
  await fsp.writeFile(GRAPH_FILE, JSON.stringify(body, null, 2), "utf-8");
}

function findFreePort(start: number): Promise<number> {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(findFreePort(start + 1)));
    probe.once("listening", () => probe.close(() => resolve(start)));
    probe.listen(start, "127.0.0.1");
  });
}
