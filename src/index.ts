import { Context, Schema, h } from 'koishi';

declare module 'koishi' {
  interface Context {
    cron(input: string, callback: () => void): () => void;
    puppeteer: {
      render(content: string): Promise<string>;
    };
  }
}

import axios from 'axios';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';

export const name = 'koishi-plugin-weekly-epic-freegame';
export const using = ['cron', 'puppeteer'] as const;

const EPIC_PROMOTIONS_API = 'https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=zh-CN&country=CN&allowCountries=CN';
const EPIC_STORE_CLIENT_ID = '875a3b57d3a640a6b7f9b4e883463ab4';
const DEFAULT_SHORT_LINK_PORT = 38080;
const SHORT_LINK_TTL_MS = 14 * 24 * 60 * 60 * 1000;

interface ShortLinkRecord {
  url: string;
  createdAt: number;
}

type ShortLinkStoreData = Record<string, ShortLinkRecord>;

export interface Config {
  /** Epic 免费游戏 API 地址 */
  apiUrl: string;
  /** Cron 表达式,定时任务执行时间 */
  cronTime: string;
  /** 推送的QQ群号列表 */
  groupIds: string[];
  /** 是否发送免费游戏一键领取链接 */
  sendClaimLink?: boolean;
  /** 是否启用内置短链服务 */
  shortLinkEnabled?: boolean;
  /** 短链服务监听端口 */
  shortLinkPort?: number;
  /** 短链对外访问基础地址（如 https://s.example.com 或 http://公网IP:38080） */
  shortLinkBaseUrl?: string;
}

export const schema: Schema<Config> = Schema.object({
  apiUrl: Schema.string().description('Epic 免费游戏 API 地址，60sapi官方提供的api地址为https://60s.viki.moe/v2/epic').required(),
  cronTime: Schema.string().description('每日任务执行时间,Crontab 表达式').required(),
  groupIds: Schema.array(Schema.string().description('QQ群号')).description('接收推送的QQ群号列表').required(),
  sendClaimLink: Schema.boolean()
    .default(false)
    .description('是否在发送图片后额外发送现在免费游戏的一键领取链接（需请求 Epic 官方接口获取 namespace，失败时降级为商店页链接）'),
  shortLinkEnabled: Schema.boolean()
    .default(false)
    .description('是否启用内置短链服务（监听本地端口，将发送的领取链接转换为 6 位纯数字短链）'),
  shortLinkPort: Schema.number()
    .min(1)
    .max(65535)
    .step(1)
    .default(DEFAULT_SHORT_LINK_PORT)
    .description('内置短链服务监听端口（仅开启短链服务时生效）'),
  shortLinkBaseUrl: Schema.string()
    .default('')
    .description('短链对外访问基础地址，如 https://s.example.com 或 http://公网IP:38080（留空则降级发送原始链接）'),
}).description('Epic 每周免费游戏推送插件配置');

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFreeTime(timeStr?: string): string {
  return timeStr ? String(timeStr).replace(/:00$/, '') : '';
}

function isValidHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) && !trimmed.endsWith('/[]');
}

function normalizeBaseUrl(raw?: string): { baseUrl: string; basePath: string } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const basePath = parsed.pathname.replace(/\/+$/, '');
    return {
      baseUrl: `${parsed.origin}${basePath}`,
      basePath,
    };
  } catch {
    return null;
  }
}

function extractNumericCode(reqUrl: string | undefined, basePath: string): string | null {
  if (!reqUrl) return null;
  let pathname = '';
  try {
    pathname = new URL(reqUrl, 'http://localhost').pathname;
  } catch {
    return null;
  }
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const rootMatch = cleanPath.match(/^\/(\d{6})$/);
  if (rootMatch) return rootMatch[1];

  if (basePath && cleanPath.startsWith(`${basePath}/`)) {
    const stripped = cleanPath.slice(basePath.length);
    const prefixedMatch = stripped.match(/^\/(\d{6})$/);
    if (prefixedMatch) return prefixedMatch[1];
  }
  return null;
}

function buildClaimLinkMessage(
  nowFree: any[],
  namespaceMap: Map<string, string>,
  shortenUrl?: (url: string) => string,
): string | null {
  if (!nowFree.length) return null;

  const formatUrl = shortenUrl ?? ((url: string) => url);
  const matched: Array<{ title: string; id: string; namespace: string }> = [];
  const unmatched: Array<{ title: string; link: string }> = [];
  const seenOffers = new Set<string>();

  for (const item of nowFree) {
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    const title = typeof item?.title === 'string' && item.title.trim() ? item.title.trim() : id || '未知游戏';
    const namespace = id ? namespaceMap.get(id) : undefined;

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
    const offersQuery = matched.map(g => `offers=1-${g.namespace}-${g.id}`).join('&');
    const purchaseUrl = `https://www.epicgames.com/store/purchase?highlightColor=0078f2&${offersQuery}&orderId&purchaseToken&showNavigation=true`;
    const claimUrl = `https://www.epicgames.com/id/login?noHostRedirect=true&redirectUrl=${encodeURIComponent(purchaseUrl)}&client_id=${EPIC_STORE_CLIENT_ID}`;
    const lines = [
      `本周免费游戏一键领取（${matched.map(g => g.title).join('、')}）：`,
      formatUrl(claimUrl),
    ];
    if (unmatched.length > 0) {
      lines.push(
        '',
        '以下游戏暂未匹配到直领链接，可前往商店页领取：',
        ...unmatched.map(g => `- ${g.title}：${formatUrl(g.link)}`),
      );
    }
    return lines.join('\n');
  }

  if (unmatched.length === 0) return null;
  return [
    '本周免费游戏领取链接：',
    ...unmatched.map(g => `- ${g.title}：${formatUrl(g.link)}`),
  ].join('\n');
}

export function apply(ctx: Context, config: Config) {
  const logger = ctx.logger('epic-weekly-free');
  const targetGroups = Array.isArray(config.groupIds) ? [...new Set(config.groupIds.filter(Boolean))] : [];
  if (!config.apiUrl) {
    logger.warn('未配置 API 地址，Epic 免费游戏插件未启用。');
    return;
  }
  // 缓存文件路径，用于保存上一次拉取的数据
  const cachePath = path.resolve(process.cwd(), 'epic_free_cache.json');
  // 短链持久化文件路径
  const shortLinkStorePath = path.resolve(process.cwd(), 'epic_short_links.json');

  const rawPort = config.shortLinkPort;
  const shortLinkPort = typeof rawPort === 'number' && Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535
    ? rawPort
    : DEFAULT_SHORT_LINK_PORT;
  const normalizedBase = normalizeBaseUrl(config.shortLinkBaseUrl);

  function pruneExpiredShortLinks(store: ShortLinkStoreData, now = Date.now()): boolean {
    let changed = false;
    for (const [code, record] of Object.entries(store)) {
      if (
        !record
        || typeof record.url !== 'string'
        || !isValidHttpUrl(record.url)
        || typeof record.createdAt !== 'number'
        || !Number.isFinite(record.createdAt)
        || now - record.createdAt > SHORT_LINK_TTL_MS
      ) {
        delete store[code];
        changed = true;
      }
    }
    return changed;
  }

  function saveShortLinkStore(store: ShortLinkStoreData) {
    try {
      fs.writeFileSync(shortLinkStorePath, JSON.stringify(store, null, 2), 'utf-8');
    } catch (err) {
      logger.error('写入短链映射文件失败:', err);
    }
  }

  function loadShortLinkStore(): ShortLinkStoreData {
    if (!fs.existsSync(shortLinkStorePath)) return {};
    try {
      const content = fs.readFileSync(shortLinkStorePath, 'utf-8');
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {};
      }
      const now = Date.now();
      const cleaned: ShortLinkStoreData = {};
      let dirty = false;
      for (const [code, record] of Object.entries(parsed)) {
        const rec = record as Partial<ShortLinkRecord> | null;
        if (
          /^\d{6}$/.test(code)
          && rec
          && typeof rec.url === 'string'
          && isValidHttpUrl(rec.url)
          && typeof rec.createdAt === 'number'
          && Number.isFinite(rec.createdAt)
          && now - rec.createdAt <= SHORT_LINK_TTL_MS
        ) {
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
      logger.warn('读取短链映射文件失败，将使用空映射:', err);
      return {};
    }
  }

  let shortLinkStore: ShortLinkStoreData = config.shortLinkEnabled ? loadShortLinkStore() : {};
  let shortLinkServer: http.Server | null = null;
  let shortLinkServerReady = false;
  let shortLinkStartPromise: Promise<boolean> | null = null;

  function createOrReuseShortUrl(targetUrl: string): string {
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
      const code = crypto.randomInt(100000, 1000000).toString();
      if (!Object.prototype.hasOwnProperty.call(shortLinkStore, code)) {
        shortLinkStore[code] = { url: targetUrl, createdAt: now };
        saveShortLinkStore(shortLinkStore);
        return `${normalizedBase.baseUrl}/${code}`;
      }
    }

    logger.warn('生成 6 位数字短码重试次数耗尽，将降级使用原始链接。');
    return targetUrl;
  }

  if (config.shortLinkEnabled) {
    if (!normalizedBase) {
      logger.warn('已启用短链服务，但未配置有效的 shortLinkBaseUrl，发送链接时将降级为原始链接。');
    }

    const notFoundHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>404 - 短链不存在或已过期</title></head><body style="font-family:sans-serif;padding:40px;text-align:center;color:#333;"><h2>404 - 短链不存在或已过期</h2><p>该 Epic 游戏领取短链无效或已超过 14 天有效期。</p></body></html>';

    shortLinkServer = http.createServer((req, res) => {
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      const code = extractNumericCode(req.url, normalizedBase?.basePath ?? '');
      const record = code ? shortLinkStore[code] : undefined;
      if (code && record) {
        const now = Date.now();
        if (now - record.createdAt > SHORT_LINK_TTL_MS || !isValidHttpUrl(record.url)) {
          delete shortLinkStore[code];
          saveShortLinkStore(shortLinkStore);
        } else {
          res.writeHead(302, { Location: record.url, 'Cache-Control': 'no-store' });
          res.end();
          return;
        }
      }

      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      if (method === 'HEAD') {
        res.end();
      } else {
        res.end(notFoundHtml);
      }
    });

    shortLinkStartPromise = new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };
      shortLinkServer!.on('error', (err) => {
        shortLinkServerReady = false;
        logger.error(`短链服务监听端口 ${shortLinkPort} 失败，将降级发送原始链接:`, err);
        finish(false);
      });
      shortLinkServer!.listen(shortLinkPort, '0.0.0.0', () => {
        shortLinkServerReady = true;
        logger.info(`短链服务已启动，监听 0.0.0.0:${shortLinkPort}`);
        finish(true);
      });
    });

    (ctx as any).on?.('dispose', () => {
      shortLinkServerReady = false;
      if (shortLinkServer) {
        shortLinkServer.close();
        shortLinkServer = null;
      }
    });
  }

  // 构建合并后的 HTML 模板函数
  function buildHtml(nowFree: any[], upcoming: any[]): string {
    function renderSection(title: string, items: any[], barClass: string): string {
      if (!items.length) return '';
      const itemsHtml = items.map(item => {
        const gameTitle = escapeHtml(item.title || '');
        const gameDesc = escapeHtml(item.description || '');
        const cover = escapeHtml(item.cover || '');
        const freeStart = escapeHtml(formatFreeTime(item.free_start));
        const freeEnd = escapeHtml(formatFreeTime(item.free_end));
        const freeTimeText = freeStart && freeEnd
          ? `限免时间：${freeStart} ~ ${freeEnd}`
          : freeStart || freeEnd
            ? `限免时间：${freeStart || freeEnd}`
            : '';
        return `
        <div class="item">
          <div class="cover-wrap">${cover ? `<img class="cover" src="${cover}" alt="${gameTitle}" />` : ''}</div>
          <div class="info">
            <h2 class="title">${gameTitle}</h2>
            ${freeTimeText ? `<p class="free-time">${freeTimeText}</p>` : ''}
            ${gameDesc ? `<p class="desc">${gameDesc}</p>` : ''}
          </div>
        </div>`;
      }).join('\n');
      return `
      <section class="section">
        <h1 class="section-title"><span class="section-bar ${barClass}"></span>${escapeHtml(title)}</h1>
        ${itemsHtml}
      </section>`;
    }

    const sectionsHtml = [
      renderSection('现在免费游戏', nowFree, 'bar-now'),
      renderSection('即将免费游戏', upcoming, 'bar-upcoming'),
    ].filter(Boolean).join('\n');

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

  // 获取 Epic 免费游戏信息的核心逻辑
  async function fetchGames() {
    try {
      const response = await axios.get(config.apiUrl);
      const data = response.data;
      const games: any[] = Array.isArray(data) ? data : data.data || [];
      if (!games || games.length === 0) {
        logger.info('未获取到任何游戏数据');
        return null;
      }
      return games;
    } catch (error) {
      logger.error('拉取 Epic 免费游戏信息失败:', error);
      throw error;
    }
  }

  // 请求 Epic 官方接口获取游戏 id -> namespace 映射
  async function fetchEpicNamespaceMap(): Promise<Map<string, string>> {
    const namespaceMap = new Map<string, string>();
    try {
      const response = await axios.get(EPIC_PROMOTIONS_API, { timeout: 10000 });
      const elements = response.data?.data?.Catalog?.searchStore?.elements;
      if (Array.isArray(elements)) {
        for (const el of elements) {
          if (typeof el?.id === 'string' && typeof el?.namespace === 'string' && el.id && el.namespace) {
            namespaceMap.set(el.id, el.namespace);
          }
        }
      }
    } catch (error) {
      logger.warn('获取 Epic 官方 namespace 失败，将降级为商店页链接:', error);
    }
    return namespaceMap;
  }

  // 发送游戏信息的核心逻辑
  async function sendGames(games: any[], session?: any) {
    // 按是否当前免费分类
    const nowFree = games.filter(item => item.is_free_now);
    const upcoming = games.filter(item => !item.is_free_now);

    if (nowFree.length === 0 && upcoming.length === 0) {
      logger.info('未获取到任何有效游戏数据');
      return;
    }

    // 生成合并后的 HTML 并使用 puppeteer 渲染成单张图片
    const html = buildHtml(nowFree, upcoming);
    const image = await ctx.puppeteer.render(html);

    let claimLinkMessage: string | null = null;
    if (config.sendClaimLink && nowFree.length > 0) {
      if (shortLinkStartPromise) {
        await shortLinkStartPromise;
      }
      const namespaceMap = await fetchEpicNamespaceMap();
      const canUseShortLink = Boolean(config.shortLinkEnabled && shortLinkServerReady && normalizedBase);
      claimLinkMessage = buildClaimLinkMessage(
        nowFree,
        namespaceMap,
        canUseShortLink ? createOrReuseShortUrl : undefined,
      );
    }

    // 如果有 session，直接回复；否则推送到配置的群
    if (session) {
      await session.send(image);
      if (claimLinkMessage) {
        await session.send(h.text(claimLinkMessage));
      }
    } else if (targetGroups.length) {
      // 推送到指定 QQ 群
      for (const bot of ctx.bots) {
        try {
          for (const groupId of targetGroups) {
            await bot.sendMessage(groupId, image);
            if (claimLinkMessage) {
              await bot.sendMessage(groupId, h.text(claimLinkMessage));
            }
          }
        } catch (err) {
          logger.error('发送图片消息失败:', err);
        }
      }
    } else {
      logger.info('未配置推送群号，跳过推送。');
    }
  }

  // 注册指令
  ctx.command('epic-freegame', '获取最新的 Epic 免费游戏')
    .action(async ({ session }) => {
      await session.send('正在获取 Epic 免费游戏信息，请稍候...');
      try {
        const games = await fetchGames();
        if (games) {
          await sendGames(games, session);
        } else {
          await session.send('未获取到任何游戏数据');
        }
      } catch (error) {
        logger.error('Epic 免费游戏任务执行出错:', error);
        await session.send('获取 Epic 免费游戏信息失败，请稍后重试');
      }
    });

  // 定时任务
  if (!config.cronTime || targetGroups.length === 0) {
    logger.info('未配置执行时间或群号，定时推送未启用，但指令功能可用。');
    return;
  }

  ctx.cron(config.cronTime, async () => {
    try {
      // 读取上一次的数据
      let lastData: any[] | null = null;
      if (fs.existsSync(cachePath)) {
        try {
          const content = fs.readFileSync(cachePath, 'utf-8');
          lastData = JSON.parse(content);
        } catch (err) {
          logger.warn('读取缓存文件失败，将视为首次运行');
        }
      }

      // 获取最新游戏数据
      const games = await fetchGames();
      if (!games) return;

      // 比较数据是否更新
      const newDataString = JSON.stringify(games);
      const lastDataString = lastData ? JSON.stringify(lastData) : null;
      if (lastDataString === newDataString) {
        logger.info('Epic 免费游戏数据未更新');
        return;
      }

      // 数据有更新，发送并更新缓存
      logger.info('Epic 免费游戏数据已更新，正在推送...');
      await sendGames(games);

      // 更新缓存
      try {
        fs.writeFileSync(cachePath, JSON.stringify(games, null, 2), 'utf-8');
      } catch (err) {
        logger.error('写入缓存文件失败:', err);
      }
    } catch (error) {
      logger.error('Epic 免费游戏定时任务执行出错:', error);
    }
  });
}
