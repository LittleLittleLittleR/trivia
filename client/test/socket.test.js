// socket.ts is TypeScript, so it is translated to JavaScript in memory before it is tested.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const ts = require("typescript");

const source = fs.readFileSync(path.join(__dirname, "../lib/socket.ts"), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
const compiled = { exports: {} };
new Function("require", "module", "exports", outputText)(require, compiled, compiled.exports);
const { keepJoined } = compiled.exports;

/** Stands in for a Socket.io connection that can be dropped and restored. */
function fakeSocket(connected) {
  const socket = new EventEmitter();
  socket.connected = connected;
  socket.drop = () => { socket.connected = false; socket.emit("disconnect"); };
  socket.restore = () => { socket.connected = true; socket.emit("connect"); };
  return socket;
}

test("joins at once, then again after every dropped connection", () => {
  const socket = fakeSocket(true);
  const calls = [];
  keepJoined(socket, () => calls.push("join"), () => calls.push("drop"));
  socket.drop();
  socket.restore();
  socket.drop();
  socket.restore();
  assert.deepEqual(calls, ["join", "drop", "join", "drop", "join"]);
});

test("waits for the first connection, and stops when the page closes", () => {
  const socket = fakeSocket(false);
  let joins = 0;
  const stop = keepJoined(socket, () => joins++, () => {});
  assert.equal(joins, 0);
  socket.restore();
  assert.equal(joins, 1);
  stop();
  socket.drop();
  socket.restore();
  assert.equal(joins, 1);
});
