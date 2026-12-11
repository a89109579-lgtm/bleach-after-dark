const socket = io();
const $ = id => document.getElementById(id);
const intro = $("intro"), room = $("room"), input = $("message"), send = $("send"), messages = $("messages");
let matched = false;
$("agree").addEventListener("change", () => $("start").disabled = !$("agree").checked);

function getProfile() {
  return {
    ageBand: $("ageBand").value,
    interests: [...document.querySelectorAll('input[name="interest"]:checked')].map(x => x.value),
    favorite: $("favorite").value, arc: $("arc").value,
    ship: $("ship").value, talk: $("talk").value
  };
}
function setStatus(text) { $("status").textContent = text; }
function setMatched(value) { matched = value; input.disabled = !value; send.disabled = !value; }
function clearMessages() { messages.innerHTML = '<div class="empty">취향이 맞는 사신을 찾고 있어요...<small>잠시만 기다려 주세요.</small></div>'; }
function addMessage(text, mine=false) {
  messages.querySelector(".empty")?.remove();
  const el = document.createElement("div");
  el.className = "bubble " + (mine ? "mine" : "theirs");
  el.textContent = text;
  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}
function search(eventName) {
  setMatched(false); clearMessages();
  $("partner").textContent = "취향이 비슷한 블리치 팬을 찾고 있어요.";
  socket.emit("set-profile", getProfile());
  socket.emit(eventName);
  setStatus("매칭 대기 중");
}
$("start").addEventListener("click", () => {
  if (!$("agree").checked) return;
  intro.classList.add("hidden"); room.classList.remove("hidden");
  search("find-partner");
});
socket.on("status", setStatus);
socket.on("matched", p => {
  setMatched(true); setStatus("상대와 연결됐어요");
  $("partner").textContent = `분야: ${(p.interests || []).join(" · ") || "미선택"} / 최애: ${p.favorite || "비공개"} / 편: ${p.arc || "비공개"} / 커플링: ${p.ship || "비공개"}`;
  addMessage("블리치 팬과 연결됐어요! 반갑게 인사를 건네 보세요.");
});
socket.on("message", d => addMessage(d.text, d.mine));
socket.on("partner-left", text => { setMatched(false); setStatus("연결 종료"); addMessage(text); });
socket.on("reported", () => { setMatched(false); setStatus("신고·차단 완료"); addMessage("신고가 접수됐어요. 이 세션에서는 해당 상대와 다시 연결되지 않아요."); });
function sendMessage() {
  const value = input.value.trim();
  if (!value || !matched) return;
  socket.emit("send-message", value); input.value = ""; input.focus();
}
send.addEventListener("click", sendMessage);
input.addEventListener("keydown", e => { if (e.key === "Enter") sendMessage(); });
$("next").addEventListener("click", () => search("next-partner"));
$("report").addEventListener("click", () => {
  if (!matched) return setStatus("신고할 상대가 없어요");
  if (confirm("이 상대를 신고하고 차단할까요?")) socket.emit("block-and-report");
});
$("leave").addEventListener("click", () => { socket.disconnect(); location.reload(); });
