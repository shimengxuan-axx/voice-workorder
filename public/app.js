"use strict";
/* 「听得懂的工单」web demo: multi-turn intake -> structured work order.
 * Completed orders persist in localStorage. Extraction is in extractor.js. */

var SCENARIOS = {
  leak: "我家厨房水管漏了，水都漫到客厅了，能不能今天下午来人？我电话是13812345678",
  machine: "车间三号机器报警停机了，麻烦尽快派人，联系我13998765432",
  booking: "我想预约明天下午的保养"
};
var STATUSES = ["待派单", "已派单", "处理中", "已完成"];

var chatEl = document.getElementById("chat");
var inputEl = document.getElementById("input");
var cardEl = document.getElementById("order-card");
var listEl = document.getElementById("order-list");
var micBtn = document.getElementById("mic");
var hintEl = document.getElementById("voice-hint");

var conversation = [];   // user turns for the order being collected
var orders = [];         // completed work orders
var orderSeq = 0;
try {
  var saved = JSON.parse(localStorage.getItem("workorders") || "[]");
  if (Array.isArray(saved)) { orders = saved; orderSeq = saved.length; }
} catch (e) { /* storage unavailable: keep in-memory only */ }
function persist() {
  try { localStorage.setItem("workorders", JSON.stringify(orders)); } catch (e) {}
}

function addMsg(text, who, tag) {
  var div = document.createElement("div");
  div.className = "msg " + who;
  if (tag) {
    var t = document.createElement("span");
    t.className = "tag"; t.textContent = tag; div.appendChild(t);
  }
  div.appendChild(document.createTextNode(text));
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function field(v) {
  return v ? esc(v) : '<span class="missing">待确认</span>';
}
function urgencyClass(u) { return u === "高" ? "high" : u === "中" ? "mid" : "normal"; }

function renderCard(order, no) {
  cardEl.classList.remove("empty");
  cardEl.innerHTML =
    '<div class="order-head"><span class="no">' + esc(no || "收集信息中…") + '</span>' +
    '<span class="badge ' + urgencyClass(order.urgency) + '">紧急程度：' + esc(order.urgency) + "</span></div>" +
    '<dl class="fields">' +
    "<dt>问题类别</dt><dd>" + field(order.category) + "</dd>" +
    "<dt>地点</dt><dd>" + field(order.location) + "</dd>" +
    "<dt>联系电话</dt><dd>" + field(order.phone) + "</dd>" +
    "<dt>期望时间</dt><dd>" + field(order.expected_time) + "</dd>" +
    "<dt>派单建议</dt><dd>" + esc(order.dispatch_suggestion) + "</dd>" +
    "<dt>原始描述</dt><dd>" + esc(order.summary) + "</dd></dl>" +
    (order.risk_hint ? '<div class="risk">⚠️ 风险提示：' + esc(order.risk_hint) + "</div>" : "") +
    (order.complete
      ? '<div class="callback"><span class="tag">回拨确认话术</span>' + esc(order.callback_script) + "</div>"
      : "");
}

function renderList() {
  if (!orders.length) {
    listEl.innerHTML = '<p class="placeholder">暂无已生成的工单。</p>';
    return;
  }
  listEl.innerHTML = "";
  orders.slice().reverse().forEach(function (o) {
    var item = document.createElement("div");
    item.className = "order-item";
    var done = o.statusIdx >= STATUSES.length - 1;
    item.innerHTML =
      '<div class="row"><strong>' + esc(o.no) + " · " + esc(o.data.category) + "</strong>" +
      '<span class="status">' + STATUSES[o.statusIdx] + "</span></div>" +
      '<div class="meta">' + esc(o.data.location) + " · " + esc(o.data.expected_time) +
      " · 派" + esc(o.data.dispatch_suggestion) + " · 紧急程度" + esc(o.data.urgency) + "</div>";
    var btn = document.createElement("button");
    btn.className = "advance";
    btn.textContent = done ? "已完成 ✓" : "推进到「" + STATUSES[o.statusIdx + 1] + "」";
    btn.disabled = done;
    btn.addEventListener("click", function () {
      if (o.statusIdx < STATUSES.length - 1) o.statusIdx += 1;
      persist(); renderList();
    });
    item.appendChild(btn);
    listEl.appendChild(item);
  });
}

function handleUserText(text) {
  var trimmed = text.trim();
  if (!trimmed) return;
  addMsg(trimmed, "user", "您");
  conversation.push(trimmed);
  var order = window.WorkOrderExtractor.extract(conversation.join("，"));
  renderCard(order, null);
  if (!order.complete) {
    addMsg(order.follow_up_questions[0], "ai", "AI 调度员 · 追问缺失信息");
    return;
  }
  orderSeq += 1;
  var no = "工单 WO-" + String(orderSeq).padStart(3, "0");
  orders.push({ no: no, data: order, statusIdx: 0 }); persist();
  renderCard(order, no);
  renderList();
  addMsg("好的，信息齐了。" + order.callback_script, "ai", "AI 调度员 · 已生成" + no);
  conversation = [];
}

document.getElementById("composer").addEventListener("submit", function (e) {
  e.preventDefault();
  handleUserText(inputEl.value);
  inputEl.value = "";
  inputEl.focus();
});

document.querySelectorAll("[data-scenario]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    conversation = [];
    handleUserText(SCENARIOS[btn.getAttribute("data-scenario")]);
  });
});

document.getElementById("reset").addEventListener("click", function () {
  conversation = [];
  cardEl.className = "order-card empty";
  cardEl.innerHTML = '<p class="placeholder">已清空当前收集。说出新问题即可开始下一单。</p>';
  addMsg("好的，我们重新开始。请说说您的问题。", "ai", "AI 调度员");
});

document.getElementById("export").addEventListener("click", function () {
  var blob = new Blob([JSON.stringify(orders, null, 2)], { type: "application/json" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "work-orders.json"; a.click();
  URL.revokeObjectURL(a.href);
});

/* Voice input via Web Speech API where supported; graceful fallback. */
(function initVoice() {
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    micBtn.disabled = true;
    hintEl.textContent = "当前浏览器不支持语音识别，请直接打字输入（Chrome / Edge 支持语音）。";
    return;
  }
  hintEl.textContent = "点 🎙️ 可以直接说话，识别结果会自动发送。";
  var rec = new SR();
  rec.lang = "zh-CN";
  rec.interimResults = false;
  rec.onresult = function (e) {
    var text = e.results[0][0].transcript;
    inputEl.value = text;
    handleUserText(text);
    inputEl.value = "";
  };
  rec.onend = function () { micBtn.classList.remove("listening"); };
  rec.onerror = function () {
    micBtn.classList.remove("listening");
    hintEl.textContent = "语音识别没听清，请再试一次或打字输入。";
  };
  micBtn.addEventListener("click", function () {
    micBtn.classList.add("listening");
    try { rec.start(); } catch (err) { micBtn.classList.remove("listening"); }
  });
})();

addMsg("您好，我是工单调度员。不用填表，直接说说您的问题就行，比如漏水、停电、设备故障或预约服务。", "ai", "AI 调度员");
renderList();
