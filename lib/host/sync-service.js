import { createClient } from "webdav";
import { readFileSync, existsSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";
import { loadConfig, redactConfig } from "./config.js";

export class SyncService {
	constructor() {
		this.stopped = false;
		this.lastSync = null;
		this.lastError = null;
		this.syncing = false;
		this.timer = null;
		this.client = null;
	}

	async start() {
		await this._ensureClient();
		if (this.client) {
			const cfg = loadConfig();
			if (cfg.autoSync && cfg.syncIntervalMin) {
				const intervalMs = cfg.syncIntervalMin * 60 * 1000;
				this.timer = setInterval(async () => {
					if (!this.stopped && !this.syncing) {
						await this.sync();
					}
				}, intervalMs);
				console.log(`[dsh-sync-webdav] Auto-sync: every ${cfg.syncIntervalMin} min`);
			}
		}
	}

	stop() {
		this.stopped = true;
		if (this.timer) { clearInterval(this.timer); this.timer = null; }
	}

	async _ensureClient() {
		if (this.client) return true;
		const cfg = loadConfig();
		if (!cfg.username || !cfg.password) {
			console.log("[dsh-sync-webdav] Not configured");
			return false;
		}
		try {
			this.client = createClient(cfg.remoteUrl, {
				username: cfg.username,
				password: cfg.password,
			});
			await this.client.exists("/");
			console.log(`[dsh-sync-webdav] Connected: ${cfg.remoteUrl}`);
			return true;
		} catch (err) {
			console.error("[dsh-sync-webdav] Connect failed:", err.message);
			this.client = null;
			return false;
		}
	}

	async _getClient() {
		if (!this.client) {
			if (!(await this._ensureClient())) {
				throw new Error("WebDAV not configured or connection failed");
			}
		}
		return this.client;
	}

	// ── Main sync ─────────────────────────────────────────────────────────

	async sync() {
		if (this.syncing) {
			console.log("[dsh-sync-webdav] Sync in progress, skipping");
			return { status: "skipped", reason: "already-running" };
		}
		this.syncing = true;
		const start = Date.now();
		const cfg = loadConfig();
		const result = {
			status: "ok", elapsedMs: 0,
			uploaded: 0, downloaded: 0, unchanged: 0,
			errors: [], targets: {},
		};

		try {
			const client = await this._getClient();
			try { await client.createDirectory("/DSH-sync", { recursive: true }); } catch {}

			if (cfg.syncSessions) {
				const r = await this._syncSessions(client);
				assignResult(result, r); result.targets.sessions = r;
			}
			if (cfg.syncSettings) {
				const r = await this._syncLocalFile(client, dshHomePath("settings.yaml"), "/config/settings.yaml");
				assignResult(result, r); result.targets.settings = r;
			}
			if (cfg.syncAttachments) {
				const r = await this._syncDir(client, dshHomePath("attachments", "v1", "objects"), "/attachments/v1/objects");
				assignResult(result, r); result.targets.attachments = r;
			}
			if (cfg.syncProfiles) {
				const r = await this._syncProfile(client);
				assignResult(result, r); result.targets.profiles = r;
			}
			if (cfg.syncPresets) {
				const r = await this._syncDir(client, dshHomePath(".agent-presets"), "/presets");
				assignResult(result, r); result.targets.presets = r;
			}
			if (cfg.syncPet) {
				const r = await this._syncLocalFile(client, dshHomePath("pet.json"), "/config/pet.json");
				assignResult(result, r); result.targets.pet = r;
			}

			if (result.errors.length > 0) {
				result.status = "partial";
				this.lastError = result.errors.join("; ");
			}
		} catch (err) {
			result.status = "error";
			result.errors.push(err.message || String(err));
			this.lastError = result.errors.join("; ");
		}

		result.elapsedMs = Date.now() - start;
		this.lastSync = new Date();
		this.syncing = false;

		console.log(`[dsh-sync-webdav] Sync ${result.status}: +${result.uploaded}/-${result.downloaded}/=${result.unchanged} (${result.elapsedMs}ms)`);
		return result;
	}

	async _syncLocalFile(client, localPath, remotePath) {
		const r = { uploaded: 0, downloaded: 0, unchanged: 0, errors: [] };
		try {
			if (!existsSync(localPath)) {
				// Try to pull from remote
				try {
					await client.exists(remotePath);
					const data = await client.getFileContents(remotePath, { format: "binary" });
					const parentDir = dirname(localPath);
					if (!existsSync(parentDir)) mkdirSync(parentDir, { recursive: true });
					writeFileSync(localPath, Buffer.isBuffer(data) ? data : Buffer.from(data.toString("utf8")));
					r.downloaded++;
					console.log(`[dsh-sync-webdav] Downloaded: ${remotePath}`);
				} catch {
					// Remote doesn't have it either
				}
				return r;
			}

			// Check if remote is newer
			try {
				await client.exists(remotePath);
				const remoteStat = await client.stat(remotePath, { details: true });
				if (remoteStat.data?.status === 200) {
					const remoteMtime = remoteStat.data.headers?.["last-modified"];
					if (remoteMtime) {
						const localMtime = statSync(localPath).mtimeMs;
						if (localMtime <= new Date(remoteMtime).getTime()) {
							r.unchanged++;
							return r;
						}
					}
				}
			} catch {}

			// Push local to remote
			const remoteDir = dirname(remotePath);
			if (remoteDir !== "/") {
				try { await client.createDirectory(remoteDir, { recursive: true }); } catch {}
			}
			const data = readFileSync(localPath);
			await client.putFileContents(remotePath, data, { overwrite: true });
			r.uploaded++;
		} catch (err) {
			r.errors.push(`${localPath}: ${err.message}`);
		}
		return r;
	}

	async _syncDir(client, localDir, remoteDir) {
		const r = { uploaded: 0, downloaded: 0, unchanged: 0, errors: [] };
		if (!existsSync(localDir)) return r;

		const entries = readdirSync(localDir, { withFileTypes: true });
		for (const entry of entries) {
			const localPath = join(localDir, entry.name);
			const remotePath = `${remoteDir}/${entry.name}`;

			if (entry.isDirectory()) {
				const subR = await this._syncDir(client, localPath, remotePath);
				assignResult(r, subR);
			} else {
				const fileR = await this._syncLocalFile(client, localPath, remotePath);
				assignResult(r, fileR);
			}
		}
		return r;
	}

	async _syncSessions(client) {
		const r = { uploaded: 0, downloaded: 0, unchanged: 0, errors: [] };
		const sessionsDir = dshHomePath("sessions");
		if (!existsSync(sessionsDir)) return r;

		try {
			const projects = readdirSync(sessionsDir);
			for (const project of projects) {
				const projectPath = join(sessionsDir, project);
				if (!statSync(projectPath).isDirectory()) continue;
				const sessions = readdirSync(projectPath);
				for (const sessionId of sessions) {
					const sessionPath = join(projectPath, sessionId);
					if (!statSync(sessionPath).isDirectory()) continue;
					const files = readdirSync(sessionPath);
					for (const fileName of files) {
						if (!fileName.endsWith(".jsonl.zstd")) continue;
						const localPath = join(sessionPath, fileName);
						const remotePath = `/sessions/${project}/${sessionId}/${fileName}`;

						try {
							const localStat = statSync(localPath);
							try {
								await client.exists(remotePath);
								const remoteStat = await client.stat(remotePath, { details: true });
								if (remoteStat.data?.status === 200) {
									const remoteMtime = remoteStat.data.headers?.["last-modified"];
									if (remoteMtime && localStat.mtimeMs <= new Date(remoteMtime).getTime()) {
										r.unchanged++;
										continue;
									}
								}
							} catch {}

							const remoteDir = dirname(remotePath);
							try { await client.createDirectory(remoteDir, { recursive: true }); } catch {}
							const data = readFileSync(localPath);
							await client.putFileContents(remotePath, data, { overwrite: true });
							r.uploaded++;
						} catch (err) {
							r.errors.push(`Session ${sessionId}/${fileName}: ${err.message}`);
						}
					}
				}
			}
		} catch (err) {
			r.errors.push(`Sessions: ${err.message}`);
		}
		return r;
	}

	async _syncProfile(client) {
		const r = { uploaded: 0, downloaded: 0, unchanged: 0, errors: [] };
		const profileDir = dshHomePath("profiles", "web");
		const syncFiles = ["package.json", "cordis.yml", "cordis.patch.yml", "pnpm-workspace.yaml"];
		for (const fileName of syncFiles) {
			const localPath = join(profileDir, fileName);
			const remotePath = `/profiles/web/${fileName}`;
			try {
				if (existsSync(localPath)) {
					const localStat = statSync(localPath);
					try {
						await client.exists(remotePath);
						const remoteStat = await client.stat(remotePath, { details: true });
						if (remoteStat.data?.status === 200) {
							const remoteMtime = remoteStat.data.headers?.["last-modified"];
							if (remoteMtime && localStat.mtimeMs <= new Date(remoteMtime).getTime()) {
								r.unchanged++;
								continue;
							}
						}
					} catch {}

					const remoteDir = dirname(remotePath);
					try { await client.createDirectory(remoteDir, { recursive: true }); } catch {}
					const data = readFileSync(localPath);
					await client.putFileContents(remotePath, data, { overwrite: true });
					r.uploaded++;
				}
			} catch (err) {
				r.errors.push(`Profile ${fileName}: ${err.message}`);
			}
		}
		return r;
	}

	async status() {
		const cfg = loadConfig();
		return {
			config: redactConfig(cfg),
			connected: !!this.client,
			lastSync: this.lastSync?.toISOString() ?? null,
			lastError: this.lastError,
			syncing: this.syncing,
		};
	}

	async testConnection() {
		try {
			const client = await this._getClient();
			await client.exists("/");
			return { ok: true, remoteUrl: loadConfig().remoteUrl };
		} catch (err) {
			return { ok: false, error: err.message };
		}
	}
}

function assignResult(target, src) {
	target.uploaded += src.uploaded;
	target.downloaded += src.downloaded;
	target.unchanged += src.unchanged;
	target.errors.push(...src.errors);
}
