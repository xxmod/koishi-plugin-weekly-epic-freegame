var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  name: () => name,
  schema: () => schema,
  using: () => using
});
module.exports = __toCommonJS(index_exports);
var import_koishi = require("koishi");
var import_axios = __toESM(require("axios"));
var crypto = __toESM(require("crypto"));
var fs = __toESM(require("fs"));
var http = __toESM(require("http"));
var path = __toESM(require("path"));
var name = "koishi-plugin-weekly-epic-freegame";
var using = ["cron", "puppeteer"];
var EPIC_PROMOTIONS_API = "https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=zh-CN&country=CN&allowCountries=CN";
var EPIC_STORE_CLIENT_ID = "875a3b57d3a640a6b7f9b4e883463ab4";
var DEFAULT_SHORT_LINK_PORT = 38080;
var SHORT_LINK_TTL_MS = 14 * 24 * 60 * 60 * 1e3;
var schema = import_koishi.Schema.object({
  apiUrl: import_koishi.Schema.string().description("Epic \u514D\u8D39\u6E38\u620F API \u5730\u5740\uFF0C60sapi\u5B98\u65B9\u63D0\u4F9B\u7684api\u5730\u5740\u4E3Ahttps://60s.viki.moe/v2/epic").required(),
  cronTime: import_koishi.Schema.string().description("\u6BCF\u65E5\u4EFB\u52A1\u6267\u884C\u65F6\u95F4,Crontab \u8868\u8FBE\u5F0F").required(),
  groupIds: import_koishi.Schema.array(import_koishi.Schema.string().description("QQ\u7FA4\u53F7")).description("\u63A5\u6536\u63A8\u9001\u7684QQ\u7FA4\u53F7\u5217\u8868").required(),
  sendClaimLink: import_koishi.Schema.boolean().default(false).description("\u662F\u5426\u5728\u53D1\u9001\u56FE\u7247\u540E\u989D\u5916\u53D1\u9001\u73B0\u5728\u514D\u8D39\u6E38\u620F\u7684\u4E00\u952E\u9886\u53D6\u94FE\u63A5\uFF08\u9700\u8BF7\u6C42 Epic \u5B98\u65B9\u63A5\u53E3\u83B7\u53D6 namespace\uFF0C\u5931\u8D25\u65F6\u964D\u7EA7\u4E3A\u5546\u5E97\u9875\u94FE\u63A5\uFF09"),
  shortLinkEnabled: import_koishi.Schema.boolean().default(false).description("\u662F\u5426\u542F\u7528\u5185\u7F6E\u77ED\u94FE\u670D\u52A1\uFF08\u76D1\u542C\u672C\u5730\u7AEF\u53E3\uFF0C\u5C06\u53D1\u9001\u7684\u9886\u53D6\u94FE\u63A5\u8F6C\u6362\u4E3A 6 \u4F4D\u7EAF\u6570\u5B57\u77ED\u94FE\uFF09"),
  shortLinkPort: import_koishi.Schema.number().min(1).max(65535).step(1).default(DEFAULT_SHORT_LINK_PORT).description("\u5185\u7F6E\u77ED\u94FE\u670D\u52A1\u76D1\u542C\u7AEF\u53E3\uFF08\u4EC5\u5F00\u542F\u77ED\u94FE\u670D\u52A1\u65F6\u751F\u6548\uFF09"),
  shortLinkBaseUrl: import_koishi.Schema.string().default("").description("\u77ED\u94FE\u5BF9\u5916\u8BBF\u95EE\u57FA\u7840\u5730\u5740\uFF0C\u5982 https://s.example.com \u6216 http://\u516C\u7F51IP:38080\uFF08\u7559\u7A7A\u5219\u964D\u7EA7\u53D1\u9001\u539F\u59CB\u94FE\u63A5\uFF09")
}).description("Epic \u6BCF\u5468\u514D\u8D39\u6E38\u620F\u63A8\u9001\u63D2\u4EF6\u914D\u7F6E");
function escapeHtml(text) {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(escapeHtml, "escapeHtml");
function formatFreeTime(timeStr) {
  return timeStr ? String(timeStr).replace(/:00$/, "") : "";
}
__name(formatFreeTime, "formatFreeTime");
function isValidHttpUrl(url) {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) && !trimmed.endsWith("/[]");
}
__name(isValidHttpUrl, "isValidHttpUrl");
function normalizeBaseUrl(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const basePath = parsed.pathname.replace(/\/+$/, "");
    return {
      baseUrl: `${parsed.origin}${basePath}`,
      basePath
    };
  } catch {
    return null;
  }
}
__name(normalizeBaseUrl, "normalizeBaseUrl");
function extractNumericCode(reqUrl, basePath) {
  if (!reqUrl) return null;
  let pathname = "";
  try {
    pathname = new URL(reqUrl, "http://localhost").pathname;
  } catch {
    return null;
  }
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const rootMatch = cleanPath.match(/^\/(\d{6})$/);
  if (rootMatch) return rootMatch[1];
  if (basePath && cleanPath.startsWith(`${basePath}/`)) {
    const stripped = cleanPath.slice(basePath.length);
    const prefixedMatch = stripped.match(/^\/(\d{6})$/);
    if (prefixedMatch) return prefixedMatch[1];
  }
  return null;
}
__name(extractNumericCode, "extractNumericCode");
function buildClaimLinkMessages(nowFree, namespaceMap, shortenUrl) {
  if (!nowFree.length) return [];
  const formatUrl = shortenUrl ?? ((url) => url);
  const matched = [];
  const unmatched = [];
  const seenOffers = /* @__PURE__ */ new Set();
  for (const item of nowFree) {
    const id = typeof item?.id === "string" ? item.id.trim() : "";
    const title = typeof item?.title === "string" && item.title.trim() ? item.title.trim() : id || "\u672A\u77E5\u6E38\u620F";
    const namespace = id ? namespaceMap.get(id) : void 0;
    if (id && namespace) {
      const offerKey = `${namespace}-${id}`;
      if (!seenOffers.has(offerKey)) {
        seenOffers.add(offerKey);
        matched.push({ title, id, namespace });
      }
    } else if (isValidHttpUrl(item?.link)) {
      unmatched.push({ title, link: item.link.trim() });
    }
  }
  if (matched.length > 0) {
    const offersQuery = matched.map((g) => `offers=1-${g.namespace}-${g.id}`).join("&");
    const purchaseUrl = `https://www.epicgames.com/store/purchase?highlightColor=0078f2&${offersQuery}&orderId&purchaseToken&showNavigation=true`;
    const claimUrl = `https://www.epicgames.com/id/login?noHostRedirect=true&redirectUrl=${encodeURIComponent(purchaseUrl)}&client_id=${EPIC_STORE_CLIENT_ID}`;
    const messages = [
      `\u672C\u5468\u514D\u8D39\u6E38\u620F\u4E00\u952E\u9886\u53D6\uFF08${matched.map((g) => g.title).join("\u3001")}\uFF09\uFF1A`,
      formatUrl(claimUrl)
    ];
    if (unmatched.length > 0) {
      messages.push([
        "\u4EE5\u4E0B\u6E38\u620F\u6682\u672A\u5339\u914D\u5230\u76F4\u9886\u94FE\u63A5\uFF0C\u53EF\u524D\u5F80\u5546\u5E97\u9875\u9886\u53D6\uFF1A",
        ...unmatched.map((g) => `- ${g.title}\uFF1A${formatUrl(g.link)}`)
      ].join("\n"));
    }
    return messages;
  }
  if (unmatched.length === 0) return [];
  return [[
    "\u672C\u5468\u514D\u8D39\u6E38\u620F\u9886\u53D6\u94FE\u63A5\uFF1A",
    ...unmatched.map((g) => `- ${g.title}\uFF1A${formatUrl(g.link)}`)
  ].join("\n")];
}
__name(buildClaimLinkMessages, "buildClaimLinkMessages");
function apply(ctx, config) {
  const logger = ctx.logger("epic-weekly-free");
  const targetGroups = Array.isArray(config.groupIds) ? [...new Set(config.groupIds.filter(Boolean))] : [];
  if (!config.apiUrl) {
    logger.warn("\u672A\u914D\u7F6E API \u5730\u5740\uFF0CEpic \u514D\u8D39\u6E38\u620F\u63D2\u4EF6\u672A\u542F\u7528\u3002");
    return;
  }
  const cachePath = path.resolve(process.cwd(), "epic_free_cache.json");
  const shortLinkStorePath = path.resolve(process.cwd(), "epic_short_links.json");
  const rawPort = config.shortLinkPort;
  const shortLinkPort = typeof rawPort === "number" && Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535 ? rawPort : DEFAULT_SHORT_LINK_PORT;
  const normalizedBase = normalizeBaseUrl(config.shortLinkBaseUrl);
  function pruneExpiredShortLinks(store, now = Date.now()) {
    let changed = false;
    for (const [code, record] of Object.entries(store)) {
      if (!record || typeof record.url !== "string" || !isValidHttpUrl(record.url) || typeof record.createdAt !== "number" || !Number.isFinite(record.createdAt) || now - record.createdAt > SHORT_LINK_TTL_MS) {
        delete store[code];
        changed = true;
      }
    }
    return changed;
  }
  __name(pruneExpiredShortLinks, "pruneExpiredShortLinks");
  function saveShortLinkStore(store) {
    try {
      fs.writeFileSync(shortLinkStorePath, JSON.stringify(store, null, 2), "utf-8");
    } catch (err) {
      logger.error("\u5199\u5165\u77ED\u94FE\u6620\u5C04\u6587\u4EF6\u5931\u8D25:", err);
    }
  }
  __name(saveShortLinkStore, "saveShortLinkStore");
  function loadShortLinkStore() {
    if (!fs.existsSync(shortLinkStorePath)) return {};
    try {
      const content = fs.readFileSync(shortLinkStorePath, "utf-8");
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return {};
      }
      const now = Date.now();
      const cleaned = {};
      let dirty = false;
      for (const [code, record] of Object.entries(parsed)) {
        const rec = record;
        if (/^\d{6}$/.test(code) && rec && typeof rec.url === "string" && isValidHttpUrl(rec.url) && typeof rec.createdAt === "number" && Number.isFinite(rec.createdAt) && now - rec.createdAt <= SHORT_LINK_TTL_MS) {
          cleaned[code] = { url: rec.url, createdAt: rec.createdAt };
        } else {
          dirty = true;
        }
      }
      if (dirty) {
        saveShortLinkStore(cleaned);
      }
      return cleaned;
    } catch (err) {
      logger.warn("\u8BFB\u53D6\u77ED\u94FE\u6620\u5C04\u6587\u4EF6\u5931\u8D25\uFF0C\u5C06\u4F7F\u7528\u7A7A\u6620\u5C04:", err);
      return {};
    }
  }
  __name(loadShortLinkStore, "loadShortLinkStore");
  let shortLinkStore = config.shortLinkEnabled ? loadShortLinkStore() : {};
  let shortLinkServer = null;
  let shortLinkServerReady = false;
  let shortLinkStartPromise = null;
  function createOrReuseShortUrl(targetUrl) {
    if (!normalizedBase || !isValidHttpUrl(targetUrl)) return targetUrl;
    const now = Date.now();
    pruneExpiredShortLinks(shortLinkStore, now);
    for (const [code, record] of Object.entries(shortLinkStore)) {
      if (record.url === targetUrl) {
        record.createdAt = now;
        saveShortLinkStore(shortLinkStore);
        return `${normalizedBase.baseUrl}/${code}`;
      }
    }
    for (let attempt = 0; attempt < 100; attempt++) {
      const code = crypto.randomInt(1e5, 1e6).toString();
      if (!Object.prototype.hasOwnProperty.call(shortLinkStore, code)) {
        shortLinkStore[code] = { url: targetUrl, createdAt: now };
        saveShortLinkStore(shortLinkStore);
        return `${normalizedBase.baseUrl}/${code}`;
      }
    }
    logger.warn("\u751F\u6210 6 \u4F4D\u6570\u5B57\u77ED\u7801\u91CD\u8BD5\u6B21\u6570\u8017\u5C3D\uFF0C\u5C06\u964D\u7EA7\u4F7F\u7528\u539F\u59CB\u94FE\u63A5\u3002");
    return targetUrl;
  }
  __name(createOrReuseShortUrl, "createOrReuseShortUrl");
  if (config.shortLinkEnabled) {
    if (!normalizedBase) {
      logger.warn("\u5DF2\u542F\u7528\u77ED\u94FE\u670D\u52A1\uFF0C\u4F46\u672A\u914D\u7F6E\u6709\u6548\u7684 shortLinkBaseUrl\uFF0C\u53D1\u9001\u94FE\u63A5\u65F6\u5C06\u964D\u7EA7\u4E3A\u539F\u59CB\u94FE\u63A5\u3002");
    }
    const notFoundHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>404 - \u77ED\u94FE\u4E0D\u5B58\u5728\u6216\u5DF2\u8FC7\u671F</title></head><body style="font-family:sans-serif;padding:40px;text-align:center;color:#333;"><h2>404 - \u77ED\u94FE\u4E0D\u5B58\u5728\u6216\u5DF2\u8FC7\u671F</h2><p>\u8BE5 Epic \u6E38\u620F\u9886\u53D6\u77ED\u94FE\u65E0\u6548\u6216\u5DF2\u8D85\u8FC7 14 \u5929\u6709\u6548\u671F\u3002</p></body></html>';
    shortLinkServer = http.createServer((req, res) => {
      const method = (req.method || "GET").toUpperCase();
      if (method !== "GET" && method !== "HEAD") {
        res.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
        res.end("Method Not Allowed");
        return;
      }
      const code = extractNumericCode(req.url, normalizedBase?.basePath ?? "");
      const record = code ? shortLinkStore[code] : void 0;
      if (code && record) {
        const now = Date.now();
        if (now - record.createdAt > SHORT_LINK_TTL_MS || !isValidHttpUrl(record.url)) {
          delete shortLinkStore[code];
          saveShortLinkStore(shortLinkStore);
        } else {
          res.writeHead(302, { Location: record.url, "Cache-Control": "no-store" });
          res.end();
          return;
        }
      }
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      if (method === "HEAD") {
        res.end();
      } else {
        res.end(notFoundHtml);
      }
    });
    shortLinkStartPromise = new Promise((resolve2) => {
      let settled = false;
      const finish = /* @__PURE__ */ __name((ok) => {
        if (!settled) {
          settled = true;
          resolve2(ok);
        }
      }, "finish");
      shortLinkServer.on("error", (err) => {
        shortLinkServerReady = false;
        logger.error(`\u77ED\u94FE\u670D\u52A1\u76D1\u542C\u7AEF\u53E3 ${shortLinkPort} \u5931\u8D25\uFF0C\u5C06\u964D\u7EA7\u53D1\u9001\u539F\u59CB\u94FE\u63A5:`, err);
        finish(false);
      });
      shortLinkServer.listen(shortLinkPort, "0.0.0.0", () => {
        shortLinkServerReady = true;
        logger.info(`\u77ED\u94FE\u670D\u52A1\u5DF2\u542F\u52A8\uFF0C\u76D1\u542C 0.0.0.0:${shortLinkPort}`);
        finish(true);
      });
    });
    ctx.on?.("dispose", () => {
      shortLinkServerReady = false;
      if (shortLinkServer) {
        shortLinkServer.close();
        shortLinkServer = null;
      }
    });
  }
  function buildHtml(nowFree, upcoming) {
    function renderSection(title, items, barClass) {
      if (!items.length) return "";
      const itemsHtml = items.map((item) => {
        const gameTitle = escapeHtml(item.title || "");
        const gameDesc = escapeHtml(item.description || "");
        const cover = escapeHtml(item.cover || "");
        const freeStart = escapeHtml(formatFreeTime(item.free_start));
        const freeEnd = escapeHtml(formatFreeTime(item.free_end));
        const freeTimeText = freeStart && freeEnd ? `\u9650\u514D\u65F6\u95F4\uFF1A${freeStart} ~ ${freeEnd}` : freeStart || freeEnd ? `\u9650\u514D\u65F6\u95F4\uFF1A${freeStart || freeEnd}` : "";
        return `
        <div class="item">
          <div class="cover-wrap">${cover ? `<img class="cover" src="${cover}" alt="${gameTitle}" />` : ""}</div>
          <div class="info">
            <h2 class="title">${gameTitle}</h2>
            ${freeTimeText ? `<p class="free-time">${freeTimeText}</p>` : ""}
            ${gameDesc ? `<p class="desc">${gameDesc}</p>` : ""}
          </div>
        </div>`;
      }).join("\n");
      return `
      <section class="section">
        <h1 class="section-title"><span class="section-bar ${barClass}"></span>${escapeHtml(title)}</h1>
        ${itemsHtml}
      </section>`;
    }
    __name(renderSection, "renderSection");
    const sectionsHtml = [
      renderSection("\u73B0\u5728\u514D\u8D39\u6E38\u620F", nowFree, "bar-now"),
      renderSection("\u5373\u5C06\u514D\u8D39\u6E38\u620F", upcoming, "bar-upcoming")
    ].filter(Boolean).join("\n");
    return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8">
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html { width: fit-content; height: fit-content; margin: 0; padding: 0; background: #ffffff; }
  body { width: 720px; margin: 0; padding: 16px 20px; background: #ffffff; color: #111827; font-family: "Microsoft YaHei", "PingFang SC", sans-serif; }
  .section + .section { margin-top: 20px; }
  .section-title { display: flex; align-items: center; gap: 10px; margin: 0; padding-bottom: 8px; border-bottom: 1px solid #e5e7eb; font-size: 18px; font-weight: 700; line-height: 1.3; color: #111827; }
  .section-bar { width: 4px; height: 18px; border-radius: 2px; flex-shrink: 0; }
  .bar-now { background: #16a34a; }
  .bar-upcoming { background: #d97706; }
  .item { display: flex; align-items: flex-start; gap: 16px; padding: 12px 0; border-bottom: 1px solid #f0f2f5; }
  .section .item:last-child { border-bottom: none; padding-bottom: 0; }
  .cover-wrap { flex: 0 0 202px; width: 202px; height: 114px; border-radius: 6px; overflow: hidden; background: #f3f4f6; }
  .cover { display: block; width: 100%; height: 100%; object-fit: cover; }
  .info { flex: 1; min-width: 0; }
  .title { margin: 0 0 5px; font-size: 17px; font-weight: 700; line-height: 22px; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .free-time { margin: 0 0 6px; font-size: 13px; font-weight: 500; line-height: 18px; color: #57606a; }
  .desc { margin: 0; font-size: 14px; line-height: 21px; max-height: 63px; color: #374151; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
</style>
</head>
<body>
  ${sectionsHtml}
</body>
</html>`;
  }
  __name(buildHtml, "buildHtml");
  async function fetchGames() {
    try {
      const response = await import_axios.default.get(config.apiUrl);
      const data = response.data;
      const games = Array.isArray(data) ? data : data.data || [];
      if (!games || games.length === 0) {
        logger.info("\u672A\u83B7\u53D6\u5230\u4EFB\u4F55\u6E38\u620F\u6570\u636E");
        return null;
      }
      return games;
    } catch (error) {
      logger.error("\u62C9\u53D6 Epic \u514D\u8D39\u6E38\u620F\u4FE1\u606F\u5931\u8D25:", error);
      throw error;
    }
  }
  __name(fetchGames, "fetchGames");
  async function fetchEpicNamespaceMap() {
    const namespaceMap = /* @__PURE__ */ new Map();
    try {
      const response = await import_axios.default.get(EPIC_PROMOTIONS_API, { timeout: 1e4 });
      const elements = response.data?.data?.Catalog?.searchStore?.elements;
      if (Array.isArray(elements)) {
        for (const el of elements) {
          if (typeof el?.id === "string" && typeof el?.namespace === "string" && el.id && el.namespace) {
            namespaceMap.set(el.id, el.namespace);
          }
        }
      }
    } catch (error) {
      logger.warn("\u83B7\u53D6 Epic \u5B98\u65B9 namespace \u5931\u8D25\uFF0C\u5C06\u964D\u7EA7\u4E3A\u5546\u5E97\u9875\u94FE\u63A5:", error);
    }
    return namespaceMap;
  }
  __name(fetchEpicNamespaceMap, "fetchEpicNamespaceMap");
  async function sendGames(games, session) {
    const nowFree = games.filter((item) => item.is_free_now);
    const upcoming = games.filter((item) => !item.is_free_now);
    if (nowFree.length === 0 && upcoming.length === 0) {
      logger.info("\u672A\u83B7\u53D6\u5230\u4EFB\u4F55\u6709\u6548\u6E38\u620F\u6570\u636E");
      return;
    }
    const html = buildHtml(nowFree, upcoming);
    const image = await ctx.puppeteer.render(html);
    let claimLinkMessages = [];
    if (config.sendClaimLink && nowFree.length > 0) {
      if (shortLinkStartPromise) {
        await shortLinkStartPromise;
      }
      const namespaceMap = await fetchEpicNamespaceMap();
      const canUseShortLink = Boolean(config.shortLinkEnabled && shortLinkServerReady && normalizedBase);
      claimLinkMessages = buildClaimLinkMessages(
        nowFree,
        namespaceMap,
        canUseShortLink ? createOrReuseShortUrl : void 0
      );
    }
    if (session) {
      await session.send(image);
      for (const msg of claimLinkMessages) {
        await session.send(import_koishi.h.text(msg));
      }
    } else if (targetGroups.length) {
      for (const bot of ctx.bots) {
        try {
          for (const groupId of targetGroups) {
            await bot.sendMessage(groupId, image);
            for (const msg of claimLinkMessages) {
              await bot.sendMessage(groupId, import_koishi.h.text(msg));
            }
          }
        } catch (err) {
          logger.error("\u53D1\u9001\u56FE\u7247\u6D88\u606F\u5931\u8D25:", err);
        }
      }
    } else {
      logger.info("\u672A\u914D\u7F6E\u63A8\u9001\u7FA4\u53F7\uFF0C\u8DF3\u8FC7\u63A8\u9001\u3002");
    }
  }
  __name(sendGames, "sendGames");
  ctx.command("epic-freegame", "\u83B7\u53D6\u6700\u65B0\u7684 Epic \u514D\u8D39\u6E38\u620F").action(async ({ session }) => {
    await session.send("\u6B63\u5728\u83B7\u53D6 Epic \u514D\u8D39\u6E38\u620F\u4FE1\u606F\uFF0C\u8BF7\u7A0D\u5019...");
    try {
      const games = await fetchGames();
      if (games) {
        await sendGames(games, session);
      } else {
        await session.send("\u672A\u83B7\u53D6\u5230\u4EFB\u4F55\u6E38\u620F\u6570\u636E");
      }
    } catch (error) {
      logger.error("Epic \u514D\u8D39\u6E38\u620F\u4EFB\u52A1\u6267\u884C\u51FA\u9519:", error);
      await session.send("\u83B7\u53D6 Epic \u514D\u8D39\u6E38\u620F\u4FE1\u606F\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    }
  });
  if (!config.cronTime || targetGroups.length === 0) {
    logger.info("\u672A\u914D\u7F6E\u6267\u884C\u65F6\u95F4\u6216\u7FA4\u53F7\uFF0C\u5B9A\u65F6\u63A8\u9001\u672A\u542F\u7528\uFF0C\u4F46\u6307\u4EE4\u529F\u80FD\u53EF\u7528\u3002");
    return;
  }
  ctx.cron(config.cronTime, async () => {
    try {
      let lastData = null;
      if (fs.existsSync(cachePath)) {
        try {
          const content = fs.readFileSync(cachePath, "utf-8");
          lastData = JSON.parse(content);
        } catch (err) {
          logger.warn("\u8BFB\u53D6\u7F13\u5B58\u6587\u4EF6\u5931\u8D25\uFF0C\u5C06\u89C6\u4E3A\u9996\u6B21\u8FD0\u884C");
        }
      }
      const games = await fetchGames();
      if (!games) return;
      const newDataString = JSON.stringify(games);
      const lastDataString = lastData ? JSON.stringify(lastData) : null;
      if (lastDataString === newDataString) {
        logger.info("Epic \u514D\u8D39\u6E38\u620F\u6570\u636E\u672A\u66F4\u65B0");
        return;
      }
      logger.info("Epic \u514D\u8D39\u6E38\u620F\u6570\u636E\u5DF2\u66F4\u65B0\uFF0C\u6B63\u5728\u63A8\u9001...");
      await sendGames(games);
      try {
        fs.writeFileSync(cachePath, JSON.stringify(games, null, 2), "utf-8");
      } catch (err) {
        logger.error("\u5199\u5165\u7F13\u5B58\u6587\u4EF6\u5931\u8D25:", err);
      }
    } catch (error) {
      logger.error("Epic \u514D\u8D39\u6E38\u620F\u5B9A\u65F6\u4EFB\u52A1\u6267\u884C\u51FA\u9519:", error);
    }
  });
}
__name(apply, "apply");
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  apply,
  name,
  schema,
  using
});
