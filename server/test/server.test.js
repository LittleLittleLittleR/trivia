// Starts the built server on a free port and talks to it the way the browser pages do.
const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");
const { io } = require("socket.io-client");

let server;
let url;
const sockets = [];

function freePort() {
  return new Promise((resolve) => {
    const probe = net.createServer().listen(0, () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function connect() {
  const socket = io(url, { transports: ["websocket"], forceNew: true });
  socket.on("state", (state) => (socket.latest = state));
  sockets.push(socket);
  return socket;
}

const ask = (socket, event, data) => socket.timeout(3000).emitWithAck(event, data);

/** Waits until the latest state sent to this socket passes the check. */
async function waitForState(socket, check) {
  const deadline = Date.now() + 6000;
  while (!(socket.latest && check(socket.latest))) {
    assert.ok(Date.now() < deadline, "timed out waiting for a state");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return socket.latest;
}

before(async () => {
  const port = await freePort();
  url = `http://localhost:${port}`;
  server = spawn(process.execPath, [path.join(__dirname, "../dist/index.js")], {
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "ignore"],
  });
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("exit", () => reject(new Error("server did not start")));
  });
});

after(() => {
  sockets.forEach((socket) => socket.close());
  server.kill();
});

test("bad requests are refused and running games carry on", async () => {
  const host = connect();
  const { code, hostToken: token } = await ask(host, "create_lobby", {});
  const player = connect();
  await ask(player, "join_lobby", { code, name: "Ann" });

  const events = [
    "host_join", "get_lobby_info", "join_lobby", "player_rejoin", "start_game", "select_cell", "buzz",
    "submit_guess", "force_reveal", "continue_to_board", "leave_game", "end_game",
  ];
  const stranger = connect();
  for (const event of events) {
    stranger.emit(event);
    stranger.emit(event, null, "not a callback");
    for (const data of [null, undefined, "text", 7, [], {}]) {
      assert.equal((await ask(stranger, event, data)).ok, false, event);
    }
  }
  assert.equal((await ask(stranger, "join_lobby", { code, name: 7 })).ok, false);

  assert.equal(server.exitCode, null);
  assert.equal((await ask(host, "start_game", { code, token })).ok, true);
  const state = await waitForState(player, (s) => s.phase === "BOARD");
  assert.deepEqual(state.players.map((p) => p.name), ["Ann"]);
});

test("a host and a player who drop mid-question rejoin with the game intact", async () => {
  const host = connect();
  const { code, hostToken: token } = await ask(host, "create_lobby", {});
  const player = connect();
  const { playerId } = await ask(player, "join_lobby", { code, name: "Ann" });
  await ask(host, "start_game", { code, token });
  const { category, points } = (await waitForState(host, (s) => s.phase === "BOARD")).cells[0];
  await ask(host, "select_cell", { code, token, category, points });
  await waitForState(player, (s) => s.phase === "REVEALING");

  // Closing the transport, not the socket, is what a network drop looks like to Socket.io.
  for (const socket of [host, player]) {
    const oldId = socket.id;
    const reconnected = new Promise((resolve) => socket.once("connect", resolve));
    socket.io.engine.close();
    await reconnected;
    assert.notEqual(socket.id, oldId);
    socket.latest = null;
  }

  assert.equal((await ask(host, "host_join", { code, token })).ok, true);
  assert.equal((await ask(player, "player_rejoin", { code, playerId })).ok, true);
  assert.equal((await ask(player, "buzz", { code, playerId })).ok, true);
  const state = await waitForState(host, (s) => s.phase === "BUZZED");
  assert.equal(state.currentQuestion.buzzedPlayerId, playerId);
  assert.equal(state.players[0].connected, true);
});
