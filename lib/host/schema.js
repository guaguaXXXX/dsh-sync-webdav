// dsh-jianguo-webdav — schemastery schema for the settings namespace
// The schema defines what fields appear in the settings UI.

import { object, string, boolean, number } from "@deepseek-ai/schemastery";

const NS = "jianguo-webdav";

export const JG_SCHEMA = object({
	remoteUrl: string().default("https://dav.jianguoyun.com/dav/").meta({ description: { zh: "WebDAV 服务器地址", en: "WebDAV server URL" } }),
	username: string().default("").meta({ description: { zh: "WebDAV 用户名（邮箱）", en: "WebDAV username (email)" } }),
	password: string().default("").role("secret").meta({ description: { zh: "WebDAV 密码", en: "WebDAV password" } }),
	syncSessions: boolean().default(true).meta({ description: { zh: "同步会话历史", en: "Sync session history" } }),
	syncSettings: boolean().default(true).meta({ description: { zh: "同步设置", en: "Sync settings" } }),
	syncAttachments: boolean().default(true).meta({ description: { zh: "同步附件", en: "Sync attachments" } }),
	syncProfiles: boolean().default(true).meta({ description: { zh: "同步 Profile 配置", en: "Sync profile config" } }),
	syncPresets: boolean().default(true).meta({ description: { zh: "同步 Agent Presets", en: "Sync agent presets" } }),
	syncPet: boolean().default(true).meta({ description: { zh: "同步 Pet 配置", en: "Sync pet config" } }),
	autoSync: boolean().default(false).meta({ description: { zh: "启用自动同步", en: "Enable auto-sync" } }),
	syncIntervalMin: number().min(1).max(1440).default(5).meta({ description: { zh: "自动同步间隔（分钟）", en: "Auto-sync interval (minutes)" } }),
});

export { NS };
