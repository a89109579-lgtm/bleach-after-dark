const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 10e3 });
const PORT = process.env.PORT || 3000;
app.use(express.static("public"));

let waiting = [];
const partners = new Map(), profiles = new Map(), blocked = new Map(), messageTimes = new Map();
const allowedInterests = ["원작·애니", "드림", "커플링", "코스프레", "설정·고찰"];

function removeQueue(id) { waiting = waiting.filter(x => x !== id); }
function status(id, text) { io.to(id).emit("status", text); }
function endPair(id, notice = "상대방이 대화를 종료했어요.") {
  const other = partners.get(id);
  partners.delete(id);
  if (other) { partners.delete(other); io.to(other).emit("partner-left", notice); }
}
function eligible(a, b) {
  const p = profiles.get(a), q = profiles.get(b);
  return a !== b && io.sockets.sockets.has(a) && io.sockets.sockets.has(b)
    && p && q && p.ageBand === q.ageBand
    && !blocked.get(a)?.has(b) && !blocked.get(b)?.has(a);
}
function score(a, b) {
  const p = profiles.get(a) || {}, q = profiles.get(b) || {};
  let n = (p.interests || []).filter(x => (q.interests || []).includes(x)).length * 3;
  for (const k of ["favorite", "arc", "ship", "talk"]) {
    if (p[k] && p[k] !== "상관없음" && p[k] === q[k]) n += k === "ship" ? 2 : 1;
  }
  return n;
}
function findMatch(id) {
  removeQueue(id);
  if (!io.sockets.sockets.has(id)) return;
  const candidates = waiting.filter(other => eligible(id, other));
  if (!candidates.length) {
    waiting.push(id);
    status(id, "취향이 맞는 사신을 찾고 있어요...");
    return;
  }
  const top = Math.max(...candidates.map(other => score(id, other)));
  const pool = candidates.filter(other => score(id, other) === top);
  const other = pool[Math.floor(Math.random() * pool.length)];
  removeQueue(other);
  partners.set(id, other); partners.set(other, id);
  io.to(id).emit("matched", profiles.get(other));
  io.to(other).emit("matched", profiles.get(id));
}
io.on("connection", socket => {
  blocked.set(socket.id, new Set());
  status(socket.id, "접속 완료. 취향을 선택하고 대화를 시작해 보세요.");

  socket.on("set-profile", data => {
    profiles.set(socket.id, {
      ageBand: ["14-17", "18+"].includes(data?.ageBand) ? data.ageBand : null,
      interests: Array.isArray(data?.interests) ? data.interests.filter(x => allowedInterests.includes(x)).slice(0, 5) : [],
      favorite: String(data?.favorite || "상관없음").slice(0, 40),
      arc: String(data?.arc || "상관없음").slice(0, 40),
      ship: String(data?.ship || "상관없음").slice(0, 40),
      talk: String(data?.talk || "상관없음").slice(0, 40)
    });
  });
  socket.on("find-partner", () => { endPair(socket.id); findMatch(socket.id); });
  socket.on("next-partner", () => { endPair(socket.id, "상대방이 다음 대화로 이동했어요."); findMatch(socket.id); });
  socket.on("send-message", raw => {
    const other = partners.get(socket.id);
    if (!other || typeof raw !== "string") return;
    const message = raw.trim();
    if (!message || message.length > 500) return;
    const now = Date.now();
    const recent = (messageTimes.get(socket.id) || []).filter(t => now - t < 5000);
    if (recent.length >= 8) return status(socket.id, "메시지를 너무 빠르게 보내고 있어요. 잠시 쉬어 주세요.");
    recent.push(now); messageTimes.set(socket.id, recent);
    io.to(socket.id).emit("message", { text: message, mine: true });
    io.to(other).emit("message", { text: message, mine: false });
  });
  socket.on("block-and-report", () => {
    const other = partners.get(socket.id);
    if (other) {
      blocked.get(socket.id)?.add(other); blocked.get(other)?.add(socket.id);
      partners.delete(socket.id); partners.delete(other);
      io.to(other).emit("partner-left", "상대방이 대화를 종료했어요.");
    }
    removeQueue(socket.id);
    socket.emit("reported");
  });
  socket.on("disconnect", () => {
    removeQueue(socket.id); endPair(socket.id);
    blocked.delete(socket.id); profiles.delete(socket.id); messageTimes.delete(socket.id);
  });
});
app.get("/health", (_req, res) => res.json({ ok: true }));
server.listen(PORT, () => console.log(`BLEACH AFTER DARK: http://localhost:${PORT}`));