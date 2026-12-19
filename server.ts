// Next.js + Socket.IO を同じポートで動かすカスタムサーバー
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import type { ClientToServer, ServerToClient } from "./src/game/types";
import { attachGameServer } from "./src/server/rooms";

const port = parseInt(process.env.PORT || "3000", 10);
const dev = process.env.NODE_ENV !== "production";

const httpServer = createServer();
const app = next({ dev, httpServer, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  httpServer.on("request", (req, res) => {
    if (req.url === "/healthz") {
      res.writeHead(200).end("ok");
      return;
    }
    void handle(req, res);
  });

  const io = new Server<ClientToServer, ServerToClient>(httpServer, {
    // Next.js の HMR 用 WebSocket を壊さないように
    destroyUpgrade: false,
    pingInterval: 20_000,
    pingTimeout: 20_000,
  });
  attachGameServer(io);

  httpServer.listen(port, () => {
    console.log(`> ぶたのしっぽ ready on http://localhost:${port} (${dev ? "dev" : "production"})`);
  });

  let closing = false;
  const shutdown = () => {
    if (closing) return;
    closing = true;
    io.close();
    httpServer.closeAllConnections();
    void app.close().finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
});
