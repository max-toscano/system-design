// graph-canvas — a shared design canvas between you, pi, and the browser.
// The single source of truth is the file .pi/graph.json in the project root.

import { type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import express from "express";
import { WebSocket, WebSocketServer } from "ws";
import { exec } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import net from "node:net";

const PORT_PREFERENCE = 3100;
const GRAPH_FILE = path.join(process.cwd(), ".pi", "graph.json");
const EMPTY_GRAPH = JSON.stringify({ version: 1, nodes: [], edges: [] }, null, 2);

export default function (pi: ExtensionAPI) {
  let port = PORT_PREFERENCE;
  let wss: WebSocketServer | null = null;
  let lastSyncedFile = "";

  pi.on("session_start", async (_event, ctx) => {
    port = await findFreePort(PORT_PREFERENCE);
    const httpServer = startServer(port);
    setupSync(httpServer);
    ctx.ui.setStatus("graph", `canvas :${port}`);
  });

  pi.registerCommand("graph", {
    description: "Open the graph canvas in your browser",
    handler: async (_args, ctx) => {
      exec(`start "" http://localhost:${port}`);
      ctx.ui.notify(`Graph canvas: http://localhost:${port}`, "info");
    },
  });

  // ---------- HTTP (Express) ----------

  function startServer(port: number): net.Server {
    const app = buildApp();
    return app.listen(port, "127.0.0.1");
  }

  function buildApp() {
    const app = express();

    app.use(express.json());

    app.get("/state", async (_req, res) => {
      res.type("application/json").send(await readGraph());
    });

    app.post("/state", async (req, res) => {
      await writeGraph(req.body);
      res.status(204).end();
    });

    app.get("/", async (_req, res) => {
      res.sendFile(path.join(import.meta.dirname, "graph.html"));
    });

    app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(400).json({ error: String(err) });
    });

    return app;
  }

  // ---------- WebSocket + file watching ----------

  function setupSync(httpServer: net.Server) {
    wss = new WebSocketServer({ server: httpServer });

    wss.on("connection", (socket) => {
      // Hand the newcomer the current state immediately
      const content = readGraphSync();
      socket.send(JSON.stringify({ type: "init", state: JSON.parse(content) }));

      socket.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type !== "sync" || typeof msg.state !== "object") return;
        void writeGraph(msg.state).then(() => {
          lastSyncedFile = readGraphSync();
          broadcast(JSON.stringify({ type: "sync", state: msg.state }), socket);
        });
      });
    });

    // External edits (pi, you in an editor) — watch the folder, not just the file
    fsp.mkdir(path.dirname(GRAPH_FILE), { recursive: true }).then(() => {
      let debounce: NodeJS.Timeout | undefined;
      fs.watch(path.dirname(GRAPH_FILE), (_event, filename) => {
        if (filename !== "graph.json") return;
        clearTimeout(debounce);
        debounce = setTimeout(() => {
          const content = readGraphSync();
          if (content === lastSyncedFile) return;
          lastSyncedFile = content;
          broadcast(JSON.stringify({ type: "sync", state: JSON.parse(content) }));
        }, 100);
      });
    });
  }

  function broadcast(data: string, exclude?: WebSocket) {
    for (const client of wss?.clients ?? []) {
      if (client !== exclude && client.readyState === WebSocket.OPEN) client.send(data);
    }
  }

  // ---------- file helpers ----------

  function readGraphSync(): string {
    try {
      return fs.readFileSync(GRAPH_FILE, "utf-8");
    } catch {
      return EMPTY_GRAPH;
    }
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
