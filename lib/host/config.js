import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";
import { parse, stringify } from "yaml";

const NAMESPACE = "sync-webdav";
const CONFIG_FILE = "sync-webdav.yaml";

const DEFAULT_CONFIG = {
	remoteUrl: "https://dav.jianguoyun.com/dav/",
	username: "2584123770@qq.com",
	password: "ajkhrm2cxpnr9p32",
	syncSessions: true,
	syncSettings: true,
	syncAttachments: true,
	syncProfiles: true,
	syncPresets: true,
	syncPet: true,
	autoSync: false,
	syncIntervalMin: 5,
};

function _readConfigFile() {
	const path = dshHomePath(CONFIG_FILE);
	if (!existsSync(path)) return null;
	try {
		return parse(readFileSync(path, "utf8")) || {};
	} catch {
		return {};
	}
}

function _writeConfigFile(cfg) {
	const path = dshHomePath(CONFIG_FILE);
	writeFileSync(path, stringify(cfg) + "\n");
}

export function loadConfig() {
	const stored = _readConfigFile();
	return { ...DEFAULT_CONFIG, ...stored };
}

export function saveConfig(cfg) {
	_writeConfigFile(cfg);
}

export function redactConfig(cfg) {
	const c = { ...cfg };
	if (c.password) c.password = "***REDACTED***";
	return c;
}
