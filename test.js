"use strict";
/* Extraction tests: node test.js */
const assert = require("assert");
const { extract } = require("./public/extractor.js");

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log("PASS", name); }
  catch (e) { failed += 1; console.log("FAIL", name, "-", e.message); }
}

// --- The 3 demo scenarios ---
check("demo: water leak is complete, urgent, dispatched to plumber", () => {
  const o = extract("我家厨房水管漏了，水都漫到客厅了，能不能今天下午来人？我电话是13812345678");
  assert.strictEqual(o.category, "水管漏水");
  assert.strictEqual(o.urgency, "高");
  assert.strictEqual(o.phone, "13812345678");
  assert.strictEqual(o.expected_time, "今天下午");
  assert.strictEqual(o.location, "厨房");
  assert.strictEqual(o.dispatch_suggestion, "水暖工");
  assert.ok(o.risk_hint && o.risk_hint.includes("总阀"));
  assert.strictEqual(o.complete, true);
});

check("demo: equipment shutdown is urgent, dispatched to engineer", () => {
  const o = extract("车间三号机器报警停机了，麻烦尽快派人，联系我13998765432");
  assert.strictEqual(o.category, "设备报障");
  assert.strictEqual(o.urgency, "高");
  assert.strictEqual(o.phone, "13998765432");
  assert.strictEqual(o.dispatch_suggestion, "维修工程师");
  assert.strictEqual(o.complete, true);
});

check("demo: appointment missing phone asks follow-up, invents nothing", () => {
  const o = extract("我想预约明天下午的保养");
  assert.strictEqual(o.category, "预约服务");
  assert.strictEqual(o.phone, null);
  assert.ok(o.missing_fields.includes("phone"));
  assert.ok(o.follow_up_questions.some((q) => q.includes("电话")));
  assert.strictEqual(o.complete, false);
});

// --- Edge cases ---
check("edge: multi-turn completion after follow-up answers", () => {
  const o = extract("我想预约明天下午的保养，我电话是13700001111，在阳光小区3号楼");
  assert.strictEqual(o.phone, "13700001111");
  assert.ok(o.location && o.location.includes("阳光小区"));
  assert.strictEqual(o.complete, true);
});

check("edge: urgent leak without phone still flags risk and asks phone", () => {
  const o = extract("爆管了，水漫到卧室了，快来人");
  assert.strictEqual(o.urgency, "高");
  assert.ok(o.risk_hint);
  assert.ok(o.missing_fields.includes("phone"));
});

check("edge: vague request guesses no category and asks what the issue is", () => {
  const o = extract("你好，我有点事想找你们帮忙");
  assert.strictEqual(o.category, null);
  assert.ok(o.missing_fields.includes("issue"));
  assert.ok(o.follow_up_questions[0].includes("什么问题"));
  assert.strictEqual(o.complete, false);
});

check("edge: phone number with spaces is normalized", () => {
  const o = extract("家里停电了，电话 138 1234 5678，今天晚上能来吗，幸福花园2号楼");
  assert.strictEqual(o.category, "电力故障");
  assert.strictEqual(o.phone, "13812345678");
});

check("edge: gas smell is highest urgency with safety hint", () => {
  const o = extract("厨房闻到燃气味了，电话13611112222，马上来");
  assert.strictEqual(o.category, "燃气问题");
  assert.strictEqual(o.urgency, "高");
  assert.ok(o.risk_hint && o.risk_hint.includes("通风"));
});

check("edge: empty input produces follow-ups, no crash, no fabrication", () => {
  const o = extract("");
  assert.strictEqual(o.category, null);
  assert.strictEqual(o.phone, null);
  assert.strictEqual(o.complete, false);
  assert.ok(o.follow_up_questions.length >= 3);
});

check("edge: callback script contains only confirmed fields", () => {
  const o = extract("我想预约明天下午的保养");
  assert.ok(o.callback_script.includes("待确认"));
  assert.ok(!/\d{11}/.test(o.callback_script));
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
process.exit(failed ? 1 : 0);
