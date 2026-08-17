#!/usr/bin/env node
import { createClient } from "webdav";
import { readFileSync, existsSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";

const args = process.argv.slice(2);
const command = args[0] || "help";

const HOME = process.env.USERPROFILE || process.env.HOME;
const DSH_HOME = join(HOME, ".dsh");
const CONFIG_FILE = join(DSH_HOME, "jianguo-webdav.yaml");

const DEFAULT_CONFIG = {
	remoteUrl: "https://dav.jianguoyun.com/dav/",
	username: "",
	password: "",
};

function loadConfig() {
	if (!existsSync(CONFIG_FILE)) return DEFAULT_CONFIG;
	const content = readFileSync(CONFIG_FILE, "utf8");
	const cfg = { ...DEFAULT_CONFIG };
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

async function main() {
	if (command === "help" || command === "--help" || command === "-h") {
		console.log(`
dsh-jianguo-webdav — WebDAV sync for DSH

Usage:
  dsh-jianguo-webdav status    Show sync status
  dsh-jianguo-webdav check     Test WebDAV connection
  dsh-jianguo-webdav push      Upload local to remote
  dsh-jianguo-webdav help      This help

Configuration: ${CONFIG_FILE}
`);
		return;
	}

	if (command === "status") {
		const cfg = loadConfig();
		const redacted = { ...cfg };
		if (redacted.password) redacted.password = "***REDACTED***";
		console.log("Configuration:", JSON.stringify(redacted, null, 2));
		console.log(`  DSH_HOME: ${DSH_HOME}`);
		console.log(`  Sessions: ${existsSync(join(DSH_HOME, "sessions")) ? "yes" : "no"}`);
		console.log(`  Settings: ${existsSync(join(DSH_HOME, "settings.yaml")) ? "yes" : "no"}`);
		return;
	}

	if (command === "check" || command === "doctor") {
		const cfg = loadConfig();
		if (!cfg.username || !cfg.password) {
			console.error("ERROR: username and password not configured. Edit:", CONFIG_FILE);
			process.exit(1);
		}
		try {
			const client = createClient(cfg.remoteUrl, { username: cfg.username, password: cfg.password });
			await client.exists("/");
			console.log("OK: Connected to WebDAV server at", cfg.remoteUrl);
		} catch (err) {
			console.error("ERROR:", err.message);
			process.exit(1);
		}
		return;
	}

	if (command === "push") {
		const cfg = loadConfig();
		if (!cfg.username || !cfg.password) {
			console.error("ERROR: not configured. Edit:", CONFIG_FILE);
			process.exit(1);
		}
		const client = createClient(cfg.remoteUrl, { username: cfg.username, password: cfg.password });
		const tasks = [];

		// Push settings.yaml
		if (existsSync(join(DSH_HOME, "settings.yaml"))) {
			tasks.push(pushFile(client, join(DSH_HOME, "settings.yaml"), "/config/settings.yaml"));
		}
		// Push pet.json
		if (existsSync(join(DSH_HOME, "pet.json"))) {
			tasks.push(pushFile(client, join(DSH_HOME, "pet.json"), "/config/pet.json"));
		}
		// Push profile files
		const profileDir = join(DSH_HOME, "profiles", "web");
		for (const f of ["package.json", "cordis.yml", "cordis.patch.yml"]) {
			if (existsSync(join(profileDir, f))) {
				tasks.push(pushFile(client, join(profileDir, f), `/profiles/web/${f}`));
			}
		}
		// Push agent presets
		if (existsSync(join(DSH_HOME, ".agent-presets"))) {
			const presetsDir = join(DSH_HOME, ".agent-presets");
			tasks.push(...pushDir(client, presetsDir, "/presets"));
		}
		// Push sessions
		const sessionsDir = join(DSH_HOME, "sessions");
		if (existsSync(sessionsDir)) {
			tasks.push(...pushSessions(client, sessionsDir));
		}
		// Push attachments
		const attachDir = join(DSH_HOME, "attachments", "v1", "objects");
		if (existsSync(attachDir)) {
			tasks.push(...pushDir(client, attachDir, "/attachments/v1/objects"));
		}

		await Promise.all(tasks);
		console.log("Done.");
		return;
	}

	console.error(`Unknown command: ${command}`);
	console.error("Use: help, status, check, push");
	process.exit(1);
}

function pushFile(client, localPath, remotePath) {
	return Promise.resolve().then(async () => {
		if (!existsSync(localPath)) return;
		const data = readFileSync(localPath);
		const remoteDir = dirname(remotePath);
		if (remoteDir !== "/") {
			try { await client.createDirectory(remoteDir, { recursive: true }); } catch {}
		}
		await client.putFileContents(remotePath, data, { overwrite: true });
		console.log("  ✓", remotePath);
	});
}

function pushDir(client, localDir, remoteDir) {
	const tasks = [];
	try {
		const entries = readdirSync(localDir, { withFileTypes: true });
		for (const entry of entries) {
			const localPath = join(localDir, entry.name);
			const remotePath = `${remoteDir}/${entry.name}`;
			if (entry.isDirectory()) {
				tasks.push(...pushDir(client, localPath, remotePath));
			} else {
				tasks.push(pushFile(client, localPath, remotePath));
			}
		}
	} catch (e) {}
	return tasks;
}

function pushSessions(client, sessionsDir) {
	const tasks = [];
	try {
		const projects = readdirSync(sessionsDir);
		for (const project of projects) {
			const projectPath = join(sessionsDir, project);
			if (!projectPath) continue;
			try {
				const sessions = readdirSync(projectPath);
				for (const sessionId of sessions) {
					const sessionPath = join(projectPath, sessionId);
					const files = readdirSync(sessionPath);
					for (const fileName of files) {
						if (fileName.endsWith(".jsonl.zstd")) {
							const localPath = join(sessionPath, fileName);
							const remotePath = `/sessions/${project}/${sessionId}/${fileName}`;
							tasks.push(pushFile(client, localPath, remotePath));
						}
					}
				}
			} catch {}
		}
	} catch {}
	return tasks;
}

main().catch(err => {
	console.error("Fatal:", err.message || err);
	process.exit(1);
});
