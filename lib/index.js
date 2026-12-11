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
var src_exports = {};
__export(src_exports, {
  apply: () => apply,
  name: () => name,
  schema: () => schema,
  using: () => using
});
module.exports = __toCommonJS(src_exports);
var import_koishi = require("koishi");
var import_axios = __toESM(require("axios"));
var fs = __toESM(require("fs"));
var path = __toESM(require("path"));
var name = "koishi-plugin-weekly-epic-freegame";
var using = ["cron", "puppeteer"];
var schema = import_koishi.Schema.object({
  apiUrl: import_koishi.Schema.string().description("Epic 免费游戏 API 地址，60sapi官方提供的api地址为https://60s.viki.moe/v2/epic").required(),
  cronTime: import_koishi.Schema.string().description("每日任务执行时间,Crontab 表达式").required(),
  groupIds: import_koishi.Schema.array(import_koishi.Schema.string().description("QQ群号")).description("接收推送的QQ群号列表").required()
}).description("Epic 每周免费游戏推送插件配置");
function escapeHtml(text) {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(escapeHtml, "escapeHtml");
function formatFreeTime(timeStr) {
  return timeStr ? String(timeStr).replace(/:00$/, "") : "";
}
__name(formatFreeTime, "formatFreeTime");
function apply(ctx, config) {
  const logger = ctx.logger("epic-weekly-free");
  const targetGroups = Array.isArray(config.groupIds) ? [...new Set(config.groupIds.filter(Boolean))] : [];
  if (!config.apiUrl) {
    logger.warn("未配置 API 地址，Epic 免费游戏插件未启用。");
    return;
  }
  const cachePath = path.resolve(process.cwd(), "epic_free_cache.json");
  function buildHtml(nowFree, upcoming) {
    function renderSection(title, items, barClass) {
      if (!items.length) return "";
      const itemsHtml = items.map((item) => {
        const gameTitle = escapeHtml(item.title || "");
        const gameDesc = escapeHtml(item.description || "");
        const cover = escapeHtml(item.cover || "");
        const freeStart = escapeHtml(formatFreeTime(item.free_start));
        const freeEnd = escapeHtml(formatFreeTime(item.free_end));
        const freeTimeText = freeStart && freeEnd ? `限免时间：${freeStart} ~ ${freeEnd}` : freeStart || freeEnd ? `限免时间：${freeStart || freeEnd}` : "";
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
      renderSection("现在免费游戏", nowFree, "bar-now"),
      renderSection("即将免费游戏", upcoming, "bar-upcoming")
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
        logger.info("未获取到任何游戏数据");
        return null;
      }
      return games;
    } catch (error) {
      logger.error("拉取 Epic 免费游戏信息失败:", error);
      throw error;
    }
  }
  __name(fetchGames, "fetchGames");
  async function sendGames(games, session) {
    const nowFree = games.filter((item) => item.is_free_now);
    const upcoming = games.filter((item) => !item.is_free_now);
    if (nowFree.length === 0 && upcoming.length === 0) {
      logger.info("未获取到任何有效游戏数据");
      return;
    }
    const html = buildHtml(nowFree, upcoming);
    const image = await ctx.puppeteer.render(html);
    if (session) {
      await session.send(image);
    } else if (targetGroups.length) {
      for (const bot of ctx.bots) {
        try {
          for (const groupId of targetGroups) {
            await bot.sendMessage(groupId, image);
          }
        } catch (err) {
          logger.error("发送图片消息失败:", err);
        }
      }
    } else {
      logger.info("未配置推送群号，跳过推送。");
    }
  }
  __name(sendGames, "sendGames");
  ctx.command("epic-freegame", "获取最新的 Epic 免费游戏").action(async ({ session }) => {
    await session.send("正在获取 Epic 免费游戏信息，请稍候...");
    try {
      const games = await fetchGames();
      if (games) {
        await sendGames(games, session);
      } else {
        await session.send("未获取到任何游戏数据");
      }
    } catch (error) {
      logger.error("Epic 免费游戏任务执行出错:", error);
      await session.send("获取 Epic 免费游戏信息失败，请稍后重试");
    }
  });
  if (!config.cronTime || targetGroups.length === 0) {
    logger.info("未配置执行时间或群号，定时推送未启用，但指令功能可用。");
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
          logger.warn("读取缓存文件失败，将视为首次运行");
        }
      }
      const games = await fetchGames();
      if (!games) return;
      const newDataString = JSON.stringify(games);
      const lastDataString = lastData ? JSON.stringify(lastData) : null;
      if (lastDataString === newDataString) {
        logger.info("Epic 免费游戏数据未更新");
        return;
      }
      logger.info("Epic 免费游戏数据已更新，正在推送...");
      await sendGames(games);
      try {
        fs.writeFileSync(cachePath, JSON.stringify(games, null, 2), "utf-8");
      } catch (err) {
        logger.error("写入缓存文件失败:", err);
      }
    } catch (error) {
      logger.error("Epic 免费游戏定时任务执行出错:", error);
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
