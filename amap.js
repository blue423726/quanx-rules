/*
 * 高德地图精简脚本（Quantumult X / script-response-body）
 * 目标：地图就该有地图的样子。去掉开屏、首页信息流/推广卡片、搜索热词、
 *       附近推荐、打车页推广、我的页推广、弹窗、红点角标、AI 入口等杂项，
 *       保留搜索、路线、导航、定位、收藏等核心功能。
 * 原则：只删推广字段与推广卡片，保留接口原有 code/status 结构；
 *       解析失败时原样返回，尽量不弄坏正常响应。
 */

const url = ($request && $request.url) || "";
let body = ($response && $response.body) || "";

function finish(b) {
  $done({ body: b });
}

// 明确是广告/推广/杂项的字段名（小写匹配）
const AD_KEYS = new Set([
  "ad", "ads", "adlist", "ad_list", "advert", "advertisement", "advertisements",
  "splash", "splashscreen", "splash_screen", "splashad", "splash_ad",
  "promotion", "promotions", "promo", "marketing",
  "banner", "banners", "bannerad", "banner_ad", "popupad", "popup_ad", "popad",
  "adinfo", "ad_info", "adid", "ad_id", "adtype", "ad_type",
  "hotword", "hotwords", "hot_word", "hot_words", "searchhotword",
  "coupon", "coupons", "redpacket", "red_packet", "gift", "gifts",
  "badge", "badges", "reddot", "red_dot", "corner_mark", "cornermark",
  "feed", "feeds", "recommend", "recommends", "recommendation", "recommendations",
  "activity", "activities", "privilege", "member_promo", "vip_promo",
  // AOCS 配置里的开屏/广告开关（data.splashscreen 等）
  "splashscreencontrol", "splashview_config", "adstatementconfig",
  "adcustomerretainarchitecture", "adimentryconfig", "advenueconfig",
  "adperfswitch", "endnavic3adcard", "hotsaleconfig",
  "marketing_resource_config", "feedback_banner", "nearby_business_popup",
  "shortcut_popup_frequency", "tel_retention_popup",
]);

// 字段名只要带这些词就删（覆盖 AOCS/首页里不断新增的推广配置项）
const AD_KEY_PATTERN =
  /splash|marketing|hotsale|popup|_ad_|advert|coupon|banner|badge|reddot|red_dot|privilege|giftentry|hichina|hi_china|floatwindow|floating|pendant/i;
const AD_CAMEL_PATTERN = /^ad[A-Z_]/;

// 卡片文案里出现这些词，基本就是推广卡片（领券/活动/福利类）
const PROMO_TEXT =
  /领券|红包|优惠券|优惠加油|领油券|限时|签到|积分|赚钱|抽奖|福利|补贴|特惠|秒杀|团购|会员专享|新人专享|免费领|活动专区|热门活动|Hi\s?China/i;

function isAdItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  if (item.is_ad === true || item.isAd === true || item.ad_id || item.adId) return true;
  const type = String(
    item.type || item.card_type || item.module_type || item.biz_type || ""
  ).toLowerCase();
  if (
    /(^|[_-])(ad|ads|advert|promotion|promo|marketing|splash|banner|coupon|activity|feed|recommend|hichina|float|pendant)([_-]|$)/.test(
      type
    )
  ) {
    return true;
  }
  const text = [item.title, item.name, item.subtitle, item.desc, item.description]
    .filter((s) => typeof s === "string")
    .join(" ");
  if (PROMO_TEXT.test(text)) return true;
  return false;
}

function clean(node) {
  if (Array.isArray(node)) {
    return node.filter((it) => !isAdItem(it)).map(clean);
  }
  if (node && typeof node === "object") {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (
        AD_KEYS.has(k.toLowerCase()) ||
        AD_KEY_PATTERN.test(k) ||
        AD_CAMEL_PATTERN.test(k)
      ) {
        continue;
      }
      out[k] = clean(v);
    }
    return out;
  }
  return node;
}

// 临时调试：只上报字段名结构，不上报任何值
try {
  if (typeof $notify === "function") {
    let info = "len=" + body.length;
    try {
      const o = JSON.parse(body);
      info += " top=" + Object.keys(o || {}).join(",");
      if (o && o.data && typeof o.data === "object") info += " data=" + Object.keys(o.data).slice(0, 40).join(",");
      else if (o) info += " dataType=" + typeof o.data;
    } catch (e) { info += " parseFail head=" + body.slice(0, 24).replace(/[^\x20-\x7e]/g, "?"); }
    console.log("[amap-debug] " + url + " " + info);
    $notify("高德调试", url.split("/").slice(-2).join("/"), info);
  }
} catch (e) {}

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
  } else if (
    /promotion-web\/resource|msgbox\/pull|message\/notice\/list|nearbyrec_smart/.test(url)
  ) {
    // 纯推广/弹窗/附近推荐接口：清空列表类字段，其余结构保留
    if (obj && typeof obj === "object") {
      for (const k of ["data", "list", "result", "items", "notices", "messages"]) {
        if (Array.isArray(obj[k])) obj[k] = [];
        else if (obj[k] && typeof obj[k] === "object") obj[k] = {};
      }
    }
    finish(JSON.stringify(clean(obj)));
  } else {
    // 首页 / 我的页 / 搜索 / AOCS 等混合接口：递归删推广字段与推广卡片
    finish(JSON.stringify(clean(obj)));
  }
} catch (e) {
  // 非 JSON 或解析失败：原样返回，绝不弄坏正常响应
  finish(body);
}
