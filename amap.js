/*
 * 高德地图去广告脚本（Quantumult X / script-response-body）
 * 作用：开屏、首页推广、搜索热词、弹窗/消息推广等接口的响应净化。
 * 原则：只删广告字段，保留接口原有的 code/status 等结构，解析失败时原样返回，
 *       尽量不影响导航、搜索、打车等正常功能。
 */

const url = ($request && $request.url) || "";
let body = ($response && $response.body) || "";

function finish(b) {
  $done({ body: b });
}

// 明确是广告/推广的字段名（小写匹配）
const AD_KEYS = new Set([
  "ad", "ads", "adlist", "ad_list", "advert", "advertisement", "advertisements",
  "splash", "splashscreen", "splash_screen", "splashad", "splash_ad",
  "promotion", "promotions", "promo", "marketing",
  "bannerad", "banner_ad", "popupad", "popup_ad", "popad",
  "adinfo", "ad_info", "adid", "ad_id", "adtype", "ad_type",
  "hotword", "hotwords", "hot_word", "hot_words", "searchhotword",
  // AOCS 配置里的开屏/广告开关（data.splashscreen 等）
  "splashscreencontrol", "splashview_config", "adstatementconfig",
  "adcustomerretainarchitecture", "adimentryconfig", "advenueconfig",
  "adperfswitch", "endnavic3adcard", "hotsaleconfig",
  "marketing_resource_config", "feedback_banner", "nearby_business_popup",
  "shortcut_popup_frequency", "tel_retention_popup",
]);

// 字段名只要带这些词就删（覆盖 AOCS 里不断新增的广告配置项）
const AD_KEY_PATTERN = /splash|marketing|hotsale|popup|_ad_|advert/i;
const AD_CAMEL_PATTERN = /^ad[A-Z_]/;

function isAdItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  // 显式广告标记
  if (item.is_ad === true || item.isAd === true || item.ad_id || item.adId) return true;
  const type = String(item.type || item.card_type || item.module_type || "").toLowerCase();
  if (/(^|[_-])(ad|ads|advert|promotion|promo|marketing|splash|banner_ad)([_-]|$)/.test(type)) {
    return true;
  }
  return false;
}

function clean(node) {
  if (Array.isArray(node)) {
    return node.filter((it) => !isAdItem(it)).map(clean);
  }
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (AD_KEYS.has(k.toLowerCase()) || AD_KEY_PATTERN.test(k) || AD_CAMEL_PATTERN.test(k)) continue;
      out[k] = clean(v);
    }
    return out;
  }
  return node;
}

try {
  const obj = JSON.parse(body);

  if (/splash_screen/.test(url)) {
    // 开屏接口：清空广告数据，保留状态码结构
    if (obj && typeof obj === "object") {
      if ("data" in obj) obj.data = Array.isArray(obj.data) ? [] : {};
      if ("list" in obj) obj.list = [];
      if ("result" in obj) obj.result = Array.isArray(obj.result) ? [] : {};
    }
    finish(JSON.stringify(clean(obj)));
  } else if (/promotion-web\/resource|msgbox\/pull|message\/notice\/list/.test(url)) {
    // 纯推广/弹窗消息接口：清空列表类字段，其余结构保留
    if (obj && typeof obj === "object") {
      for (const k of ["data", "list", "result", "items", "notices", "messages"]) {
        if (Array.isArray(obj[k])) obj[k] = [];
        else if (obj[k] && typeof obj[k] === "object") obj[k] = {};
      }
    }
    finish(JSON.stringify(clean(obj)));
  } else {
    // 首页 / 搜索 / AOCS 等混合接口：只递归删广告字段与广告卡片
    finish(JSON.stringify(clean(obj)));
  }
} catch (e) {
  // 非 JSON 或解析失败：原样返回，绝不弄坏正常响应
  finish(body);
}
