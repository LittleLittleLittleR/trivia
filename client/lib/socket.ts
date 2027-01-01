import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

// One socket per browser tab, reused across page navigations so the
// server keeps associating this connection with the same host/player.
export function getSocket(): Socket {
  if (!socket) {
    const url = process.env.NEXT_PUBLIC_SERVER_URL || "http://localhost:4000";
    socket = io(url, { autoConnect: true, transports: ["websocket", "polling"] });
  }
  return socket;
}

/**
 * Keeps a page in its game. Calls `join` now if the socket is connected, and again after every
 * reconnection, because the server sees each new connection as a stranger until it joins.
 * Returns a function that stops this, for the page to call when it closes.
 */
export function keepJoined(socket: Socket, join: () => void, onDrop: () => void): () => void {
  socket.on("connect", join);
  socket.on("disconnect", onDrop);
  if (socket.connected) join();
  return () => {
    socket.off("connect", join);
    socket.off("disconnect", onDrop);
  };
}
