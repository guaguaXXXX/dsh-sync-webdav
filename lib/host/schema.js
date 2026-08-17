// dsh-jianguo-webdav — schemastery schema for the settings namespace
// The schema defines what fields appear in the settings UI.

import { Schema } from "@deepseek-ai/schemastery";

const NS = "jianguo-webdav";

export const JG_SCHEMA = Schema.object({
	remoteUrl: Schema.string()
		.default("https://dav.jianguoyun.com/dav/")
		.meta({ description: { zh: "WebDAV 服务器地址", en: "WebDAV server URL" } }),

	username: Schema.string()
		.default("")
		.meta({ description: { zh: "WebDAV 用户名（邮箱）", en: "WebDAV username (email)" } }),

	password: Schema.string()
		.default("")
		.role("secret")
		.meta({ description: { zh: "WebDAV 密码", en: "WebDAV password" } }),

	syncSessions: Schema.boolean()
		.default(true)
		.meta({ description: { zh: "同步会话历史", en: "Sync session history" } }),

	syncSettings: Schema.boolean()
		.default(true)
		.meta({ description: { zh: "同步设置", en: "Sync settings" } }),

	syncAttachments: Schema.boolean()
		.default(true)
		.meta({ description: { zh: "同步附件", en: "Sync attachments" } }),

	syncProfiles: Schema.boolean()
		.default(true)
		.meta({ description: { zh: "同步 Profile 配置", en: "Sync profile config" } }),

	syncPresets: Schema.boolean()
		.default(true)
		.meta({ description: { zh: "同步 Agent Presets", en: "Sync agent presets" } }),

	syncPet: Schema.boolean()
		.default(true)
		.meta({ description: { zh: "同步 Pet 配置", en: "Sync pet config" } }),

	autoSync: Schema.boolean()
		.default(false)
		.meta({ description: { zh: "启用自动同步", en: "Enable auto-sync" } }),

	syncIntervalMin: Schema.number()
		.min(1)
		.max(1440)
		.default(5)
		.meta({ description: { zh: "自动同步间隔（分钟）", en: "Auto-sync interval (minutes)" } }),
});

export { NS };
