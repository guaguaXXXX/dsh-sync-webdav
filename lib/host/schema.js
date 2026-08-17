// dsh-jianguo-webdav — schemastery schema for the settings namespace
// The schema defines what fields appear in the settings UI.

import Schema from "@deepseek-ai/schemastery";

const NS = "jianguo-webdav";

export const JG_SCHEMA = Schema.object({
	remoteUrl: Schema.string().default("https://dav.jianguoyun.com/dav/"),
	username: Schema.string().default(""),
	password: Schema.string().default("").role("secret"),
	syncSessions: Schema.boolean().default(true),
	syncSettings: Schema.boolean().default(true),
	syncAttachments: Schema.boolean().default(true),
	syncProfiles: Schema.boolean().default(true),
	syncPresets: Schema.boolean().default(true),
	syncPet: Schema.boolean().default(true),
	autoSync: Schema.boolean().default(false),
	syncIntervalMin: Schema.number().min(1).max(1440).default(5),
});

// Add descriptions via meta
JG_SCHEMA.dict.remoteUrl.meta = { description: { zh: "WebDAV 服务器地址", en: "WebDAV server URL" } };
JG_SCHEMA.dict.username.meta = { description: { zh: "WebDAV 用户名（邮箱）", en: "WebDAV username (email)" } };
JG_SCHEMA.dict.password.meta = { description: { zh: "WebDAV 密码", en: "WebDAV password" }, role: "secret" };
JG_SCHEMA.dict.syncSessions.meta = { description: { zh: "同步会话历史", en: "Sync session history" } };
JG_SCHEMA.dict.syncSettings.meta = { description: { zh: "同步设置", en: "Sync settings" } };
JG_SCHEMA.dict.syncAttachments.meta = { description: { zh: "同步附件", en: "Sync attachments" } };
JG_SCHEMA.dict.syncProfiles.meta = { description: { zh: "同步 Profile 配置", en: "Sync profile config" } };
JG_SCHEMA.dict.syncPresets.meta = { description: { zh: "同步 Agent Presets", en: "Sync agent presets" } };
JG_SCHEMA.dict.syncPet.meta = { description: { zh: "同步 Pet 配置", en: "Sync pet config" } };
JG_SCHEMA.dict.autoSync.meta = { description: { zh: "启用自动同步", en: "Enable auto-sync" } };
JG_SCHEMA.dict.syncIntervalMin.meta = { description: { zh: "自动同步间隔（分钟）", en: "Auto-sync interval (minutes)" } };

export { NS };
