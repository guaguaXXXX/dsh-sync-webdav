import { createClient } from "webdav";
import { readFileSync, existsSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";

const TAG = "dsh-jianguo-webdav";

const DEFAULT_CFG = {
	remoteUrl: "https://dav.jianguoyun.com/dav/",
	username: "",
	password: "",
	syncSessions: true,
	syncSettings: true,
	syncAttachments: true,
	syncProfiles: true,
	syncPresets: true,
	syncPet: true,
	autoSync: false,
	syncIntervalMin: 5,
};

export class SyncService {
	constructor({ getConfig = () => ({}) }) {
		this._getConfig = getConfig;
		this.stopped = false;
		this.lastSync = null;
		this.lastError = null;
		this.syncing = false;
		this.timer = null;
		this.client = null;
	}

	_getCfg() {
		return { ...DEFAULT_CFG, ...this._getConfig() };
	}

	async start() {
		await this._ensureClient();
		if (this.client) {
			const cfg = this._getCfg();
			if (cfg.autoSync && cfg.syncIntervalMin) {
				const intervalMs = cfg.syncIntervalMin * 60 * 1000;
				this.timer = setInterval(async () => {
					if (!this.stopped && !this.syncing) {
						await this.sync();
					}
				}, intervalMs);
				console.log(`[${TAG}] Auto-sync: every ${cfg.syncIntervalMin} min`);
			}
		}
	}

	stop() {
		this.stopped = true;
		if (this.timer) { clearInterval(this.timer); this.timer = null; }
	}

	async _ensureClient() {
		if (this.client) return true;
		const cfg = this._getCfg();
		if (!cfg.username || !cfg.password) {
			console.log(`[${TAG}] Not configured — set username/password in Settings`);
			return false;
		}
		try {
			this.client = createClient(cfg.remoteUrl, {
				username: cfg.username,
				password: cfg.password,
			});
			await this.client.exists("/");
			console.log(`[${TAG}] Connected: ${cfg.remoteUrl}`);
			return true;
		} catch (err) {
			console.error(`[${TAG}] Connect failed:`, err.message);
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

	async sync() {
		if (this.syncing) {
			console.log(`[${TAG}] Sync in progress, skipping`);
			return { status: "skipped", reason: "already-running" };
		}
		this.syncing = true;
		const start = Date.now();
		const cfg = this._getCfg();
		const result = {
			status: "ok", elapsedMs: 0,
			uploaded: 0, downloaded: 0, unchanged: 0,
			errors: [], targets: {},
		};

		try {
			const client = await this._getClient();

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

		console.log(`[${TAG}] Sync ${result.status}: +${result.uploaded}/-${result.downloaded}/=${result.unchanged} (${result.elapsedMs}ms)`);
		return result;
	}

	/** 仅拉取：从云端下载到本地。 */
	async pull() {
		if (this.syncing) {
			console.log(`[${TAG}] Pull in progress, skipping`);
			return { status: "skipped", reason: "already-running" };
		}
		this.syncing = true;
		const start = Date.now();
		const cfg = this._getCfg();
		const result = { status: "ok", elapsedMs: 0, downloaded: 0, errors: [] };

		try {
			const client = await this._getClient();

			if (cfg.syncSessions) {
				const r = await this._pullSessions(client);
				result.downloaded += r.downloaded;
				result.errors.push(...r.errors);
			}
			if (cfg.syncSettings) {
				const r = await this._pullLocalFile(client, dshHomePath("settings.yaml"), "/config/settings.yaml");
				result.downloaded += r.downloaded;
				result.errors.push(...r.errors);
			}
			if (cfg.syncAttachments) {
				const r = await this._pullDir(client, dshHomePath("attachments", "v1", "objects"), "/attachments/v1/objects");
				result.downloaded += r.downloaded;
				result.errors.push(...r.errors);
			}
			if (cfg.syncProfiles) {
				const r = await this._pullProfile(client);
				result.downloaded += r.downloaded;
				result.errors.push(...r.errors);
			}
			if (cfg.syncPresets) {
				const r = await this._pullDir(client, dshHomePath(".agent-presets"), "/presets");
				result.downloaded += r.downloaded;
				result.errors.push(...r.errors);
			}
			if (cfg.syncPet) {
				const r = await this._pullLocalFile(client, dshHomePath("pet.json"), "/config/pet.json");
				result.downloaded += r.downloaded;
				result.errors.push(...r.errors);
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

		console.log(`[${TAG}] Pull ${result.status}: ${result.downloaded} files downloaded (${result.elapsedMs}ms)`);
		return result;
	}

	/** 双向同步：比较 mtime，本地新→上传，远程新→下载。 */
	async _syncLocalFile(client, localPath, remotePath) {
		const r = { uploaded: 0, downloaded: 0, unchanged: 0, errors: [] };
		try {
			if (!existsSync(localPath)) {
				try {
					await client.exists(remotePath);
					const data = await client.getFileContents(remotePath, { format: "binary" });
					const parentDir = dirname(localPath);
					if (!existsSync(parentDir)) mkdirSync(parentDir, { recursive: true });
					writeFileSync(localPath, Buffer.isBuffer(data) ? data : Buffer.from(data.toString("utf8")));
					r.downloaded++;
					console.log(`[${TAG}] Downloaded: ${remotePath}`);
				} catch {}
				return r;
			}

			// 两者都存在，比较 mtime 决定方向
			try {
				await client.exists(remotePath);
				const remoteStat = await client.stat(remotePath, { details: true });
				if (remoteStat.data?.status === 200) {
					const remoteMtime = remoteStat.data.headers?.["last-modified"];
					if (remoteMtime) {
						const localMtime = statSync(localPath).mtimeMs;
						const remoteTime = new Date(remoteMtime).getTime();
						if (Math.abs(localMtime - remoteTime) < 1000) {
							// 时间差 < 1 秒 → 视为相同
							r.unchanged++;
							return r;
						}
						if (localMtime < remoteTime) {
							// 远程更新 → 下载
							const data = await client.getFileContents(remotePath, { format: "binary" });
							writeFileSync(localPath, Buffer.isBuffer(data) ? data : Buffer.from(data.toString("utf8")));
							r.downloaded++;
							console.log(`[${TAG}] Downloaded: ${remotePath}`);
							return r;
						}
						// 本地更新 → 继续往下走到上传分支
					}
				}
			} catch {}

			// 本地更新或远程不存在 → 上传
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

	/** 仅下载：从云端拉取到本地，覆盖本地文件。 */
	async _pullLocalFile(client, localPath, remotePath) {
		const r = { downloaded: 0, errors: [] };
		try {
			const exists = await client.exists(remotePath);
			if (!exists) return r;
			const data = await client.getFileContents(remotePath, { format: "binary" });
			const parentDir = dirname(localPath);
			if (!existsSync(parentDir)) mkdirSync(parentDir, { recursive: true });
			writeFileSync(localPath, Buffer.isBuffer(data) ? data : Buffer.from(data.toString("utf8")));
			r.downloaded++;
			console.log(`[${TAG}] Downloaded: ${remotePath}`);
		} catch (err) {
			r.errors.push(`${localPath}: ${err.message}`);
		}
		return r;
	}

	async _pullDir(client, localDir, remoteDir) {
		const r = { downloaded: 0, errors: [] };
		try {
			const items = await client.getDirectoryContents(remoteDir);
			for (const item of items) {
				const name = item.basename;
				if (name === "." || name === "..") continue;
				const localPath = join(localDir, name);
				const remotePath = `${remoteDir}/${name}`;
				if (item.type === "directory") {
					if (!existsSync(localPath)) mkdirSync(localPath, { recursive: true });
					const subR = await this._pullDir(client, localPath, remotePath);
					r.downloaded += subR.downloaded;
					r.errors.push(...subR.errors);
				} else {
					const fileR = await this._pullLocalFile(client, localPath, remotePath);
					r.downloaded += fileR.downloaded;
					r.errors.push(...fileR.errors);
				}
			}
		} catch (err) {
			r.errors.push(`Remote ${remoteDir}: ${err.message}`);
		}
		return r;
	}

	async _pullSessions(client) {
		const r = { downloaded: 0, errors: [] };
		try {
			const projects = await client.getDirectoryContents("/sessions");
			for (const proj of projects) {
				if (proj.type !== "directory") continue;
				const sessions = await client.getDirectoryContents(`/sessions/${proj.basename}`);
				for (const sess of sessions) {
					if (sess.type !== "directory") continue;
					const files = await client.getDirectoryContents(`/sessions/${proj.basename}/${sess.basename}`);
					for (const f of files) {
						if (!f.basename.endsWith(".jsonl.zstd")) continue;
						const localPath = dshHomePath("sessions", proj.basename, sess.basename, f.basename);
						const remotePath = `/sessions/${proj.basename}/${sess.basename}/${f.basename}`;
						const fileR = await this._pullLocalFile(client, localPath, remotePath);
						r.downloaded += fileR.downloaded;
						r.errors.push(...fileR.errors);
					}
				}
			}
		} catch (err) {
			r.errors.push(`Sessions pull: ${err.message}`);
		}
		return r;
	}

	async _pullProfile(client) {
		const r = { downloaded: 0, errors: [] };
		const profileDir = dshHomePath("profiles", "web");
		const syncFiles = ["package.json", "cordis.yml", "cordis.patch.yml", "pnpm-workspace.yaml"];
		for (const fileName of syncFiles) {
			const localPath = join(profileDir, fileName);
			const remotePath = `/profiles/web/${fileName}`;
			const fileR = await this._pullLocalFile(client, localPath, remotePath);
			r.downloaded += fileR.downloaded;
			r.errors.push(...fileR.errors);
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
		return {
			config: redactConfig(this._getCfg()),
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
			return { ok: true, remoteUrl: this._getCfg().remoteUrl };
		} catch (err) {
			return { ok: false, error: err.message };
		}
	}
}

function redactConfig(cfg) {
	const c = { ...cfg };
	if (c.password) c.password = "***REDACTED***";
	return c;
}

function assignResult(target, src) {
	target.uploaded += src.uploaded;
	target.downloaded += src.downloaded;
	target.unchanged += src.unchanged;
	target.errors.push(...src.errors);
}
