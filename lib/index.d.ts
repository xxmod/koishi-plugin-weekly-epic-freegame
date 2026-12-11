import { Context, Schema } from 'koishi';
declare module 'koishi' {
    interface Context {
        cron(input: string, callback: () => void): () => void;
        puppeteer: {
            render(content: string): Promise<string>;
        };
    }
}
export declare const name = "koishi-plugin-weekly-epic-freegame";
export declare const using: readonly ["cron", "puppeteer"];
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
export declare const schema: Schema<Config>;
export declare function apply(ctx: Context, config: Config): void;
