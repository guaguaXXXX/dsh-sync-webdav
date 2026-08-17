import { readFileSync, existsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";

const LEGACY_CONFIG_FILE = "jianguo-webdav.yaml";

/** Parse a simple YAML-like key: value file into an object. */
function parseSimpleYaml(content) {
	const cfg = {};
	for (const line of content.split("\n")) {
		if (!line.trim() || line.trim().startsWith("#")) continue;
		const m = line.match(/^([a-zA-Z0-9_-]+):\s*["']?([^"'\n]+)["']?$/);
		if (m) {
			const val = m[2].trim();
			cfg[m[1]] = val === "true" ? true : val === "false" ? false : val;
		}
	}
	return cfg;
}

/**
 * Migrate legacy config from ~/.dsh/jianguo-webdav.yaml to settings.yaml.
 * Returns the legacy config as a base object (for settings namespace registration),
 * or null if no legacy file exists.
 */
export function migrateLegacyConfig() {
	const path = dshHomePath(LEGACY_CONFIG_FILE);
	if (!existsSync(path)) return null;

	try {
		const content = readFileSync(path, "utf8");
		const cfg = parseSimpleYaml(content);
		console.log(`[dsh-jianguo-webdav] Migrated legacy config from ${LEGACY_CONFIG_FILE}`);

		// Remove legacy file after successful migration
		try { unlinkSync(path); } catch {}

		return cfg;
	} catch (err) {
		console.error(`[dsh-jianguo-webdav] Failed to read legacy config:`, err.message);
		return null;
	}
}

export function redactConfig(cfg) {
	const c = { ...cfg };
	if (c.password) c.password = "***REDACTED***";
	return c;
}

/** CLI fallback: read from the legacy YAML file directly. */
export function loadCliConfig() {
	const path = dshHomePath(LEGACY_CONFIG_FILE);
	if (!existsSync(path)) return {};
	try {
		return parseSimpleYaml(readFileSync(path, "utf8"));
	} catch {
		return {};
	}
}
