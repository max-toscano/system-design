# graph-canvas

A [pi](https://github.com/earendil-works/pi-coding-agent) extension: a shared system-design canvas between you, the pi agent, and your browser.

## How it works

- The single source of truth is `.pi/graph.json` in your project — a plain JSON file
- The extension boots an Express server (loopback-only, ~port 3100) on `session_start`
- The browser tab renders the graph with [React Flow](https://reactflow.dev) and live-syncs with the file
- The pi agent reads/writes the same file with its built-in tools — the graph and the agent share one state

## Install

Project-local: copy `.pi/extensions/graph-canvas/` into your project's `.pi/extensions/` and run `npm install` inside it.

## Status

MVP in progress — Express backend done, WebSocket sync and React Flow page next.
