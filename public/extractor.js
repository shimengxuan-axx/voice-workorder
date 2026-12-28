/*
 * 「听得懂的工单」extraction layer (rule baseline, zero dependencies).
 *
 * Ported and extended from voice_workorder_prototype.py.
 * Design rule: never invent a field. Anything missing becomes a follow-up
 * question the assistant must ask before dispatch. The extract() interface
 * is intentionally replaceable: an LLM call returning the same schema can
 * be swapped in later while keeping validation + follow-up logic as-is.
 *
 * Works in the browser (window.WorkOrderExtractor) and in Node (require).
 */
(function (global) {
  "use strict";

  var CATEGORIES = [
    { name: "水管漏水", keywords: ["漏水", "水管", "爆管", "漫水", "下水道堵", "水龙头", "马桶堵", "渗水"],
      dispatch: "水暖工", risk: "请先关闭总阀，避免扩大损失" },
    { name: "电力故障", keywords: ["没电", "停电", "跳闸", "电路", "插座", "漏电", "电线"],
      dispatch: "电工", risk: "请勿触碰裸露电线，先断开对应回路电源" },
    { name: "设备报障", keywords: ["机器坏", "设备故障", "停机", "报警", "异响", "机器", "设备", "生产线"],
      dispatch: "维修工程师", risk: "请先停机断电，避免故障扩大" },
    { name: "预约服务", keywords: ["预约", "订位", "挂号", "理发", "保养", "订座", "预订"],
      dispatch: "前台确认", risk: null },
    { name: "门锁问题", keywords: ["门锁", "钥匙", "打不开门", "锁坏", "被锁"],
      dispatch: "开锁师傅", risk: null },
    { name: "燃气问题", keywords: ["燃气", "煤气", "天然气", "闻到臭鸡蛋味"],
      dispatch: "燃气抢修", risk: "立即开窗通风、不要开关电器，到室外拨打燃气抢修电话" }
  ];

  var URGENT_WORDS = ["漫到", "着火", "冒烟", "停机", "全屋没电", "老人摔倒", "漏电", "爆管",
    "被锁在门外", "燃气", "煤气", "马上", "立刻", "紧急", "救命"];
  var SOON_WORDS = ["尽快", "今天", "今晚", "漏水", "报警", "打不开门"];

  var TIME_PATTERNS = [
    /今天[上下]午/, /明天[上下]午/, /后天[上下]午/, /今天晚上/, /明天晚上/,
    /今晚/, /明早/, /明天下午/, /今天下午/, /上午/, /下午/, /晚上/,
    /\d{1,2}\s*[:：点]\s*\d{0,2}\s*分?/, /周[一二三四五六日天][上下]午?/,
    /尽快/, /马上/, /立刻/, /现在/
  ];

  var LOCATION_PATTERNS = [
    /[\u4e00-\u9fa5A-Za-z0-9]+(?:小区|花园|苑|公寓|大厦|广场|工业园|产业园)[\u4e00-\u9fa5A-Za-z0-9号栋单元楼层室\-]*/,
    /\d+\s*号楼\s*\d*\s*(?:单元)?\s*\d*\s*(?:室|号)?/,
    /[一二三四五六七八九十\d]+\s*(?:号)?\s*(?:车间|厂房|门店|店铺|仓库)/,
    /(?:厨房|卫生间|客厅|卧室|阳台|地下室|办公室|车间|店里|门店)/
  ];

  var FOLLOW_UPS = {
    issue: "请问具体是什么问题？比如漏水、停电、设备故障，还是想预约服务？",
    location: "请问具体位置在哪里？比如小区和楼栋号，或者车间/门店位置。",
    phone: "请问您的联系电话是多少？师傅需要提前和您确认。",
    expected_time: "您希望什么时间上门处理？"
  };

  function extractPhone(text) {
    var compact = text.replace(/[\s\-]/g, "");
    var m = compact.match(/1[3-9]\d{9}/);
    return m ? m[0] : null;
  }

  function extractCategory(text) {
    var best = null, bestScore = 0;
    CATEGORIES.forEach(function (c) {
      var score = c.keywords.filter(function (k) { return text.indexOf(k) !== -1; }).length;
      if (score > bestScore) { bestScore = score; best = c; }
    });
    return best; // null when nothing matched — never guessed
  }

  function extractTime(text) {
    for (var i = 0; i < TIME_PATTERNS.length; i++) {
      var m = text.match(TIME_PATTERNS[i]);
      if (m) return m[0].replace(/\s/g, "");
    }
    return null;
  }

  function extractLocation(text) {
    for (var i = 0; i < LOCATION_PATTERNS.length; i++) {
      var m = text.match(LOCATION_PATTERNS[i]);
      if (m) return m[0].trim();
    }
    return null;
  }

  function extractUrgency(text, category) {
    if (URGENT_WORDS.some(function (w) { return text.indexOf(w) !== -1; })) return "高";
    if (category && category.name === "燃气问题") return "高";
    if (SOON_WORDS.some(function (w) { return text.indexOf(w) !== -1; })) return "中";
    return "普通";
  }

  /**
   * extract(text) -> structured work order.
   * Missing fields stay null and are listed in missing_fields with a
   * follow-up question each. Nothing is fabricated.
   */
  function extract(text) {
    var transcript = (text || "").trim();
    var category = extractCategory(transcript);
    var urgency = extractUrgency(transcript, category);
    var order = {
      category: category ? category.name : null,
      urgency: urgency,
      phone: extractPhone(transcript),
      expected_time: extractTime(transcript),
      location: extractLocation(transcript),
      summary: transcript,
      risk_hint: category && urgency === "高" ? category.risk : null,
      dispatch_suggestion: category ? category.dispatch : "人工分派"
    };
    var required = [
      ["issue", order.category],
      ["phone", order.phone],
      ["location", order.location],
      ["expected_time", order.expected_time]
    ];
    order.missing_fields = required.filter(function (r) { return !r[1]; })
      .map(function (r) { return r[0]; });
    order.follow_up_questions = order.missing_fields.map(function (f) { return FOLLOW_UPS[f]; });
    order.complete = order.missing_fields.length === 0;
    order.callback_script =
      "您好，已为您生成工单：" + (order.category || "待确认类别") +
      "，紧急程度" + order.urgency +
      "，地点" + (order.location || "待确认") +
      "，期望时间" + (order.expected_time || "待确认") +
      "，将派" + order.dispatch_suggestion + "处理。" +
      (order.risk_hint ? order.risk_hint + "。" : "") +
      "请确认以上信息无误。";
    return order;
  }

  var api = { extract: extract, CATEGORIES: CATEGORIES, FOLLOW_UPS: FOLLOW_UPS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.WorkOrderExtractor = api;
})(typeof window !== "undefined" ? window : globalThis);
