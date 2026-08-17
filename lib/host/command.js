import { messageOf } from "./errors.js";

export function registerCommand(ctx, service) {
	const commands = ctx.get("commands");
	if (!commands) {
		console.warn("[dsh-jianguo-webdav] commands service not available");
		return;
	}

	commands.register({
		name: "jianguo-webdav",
		description: "WebDAV sync for DSH settings, sessions, and configuration",
		input: { hint: "push|pull|status|test" },
		handler: async ({ rawInput }) => {
			const verb = (rawInput || "").trim().split(/\s+/)[0] || "push";
			try {
				switch (verb) {
					case "push": {
						const r = await service.sync();
						return {
							kind: r.status === "ok" || r.status === "partial" ? "success" : "error",
							text: `Sync ${r.status}: +${r.uploaded} /-${r.downloaded} =${r.unchanged} (${r.elapsedMs}ms)`,
						};
					}
					case "pull": {
						const r = await service.pull();
						return {
							kind: r.status === "ok" || r.status === "partial" ? "success" : "error",
							text: `Pull ${r.status}: ${r.downloaded} files downloaded (${r.elapsedMs}ms)`,
						};
					}
					case "status": {
						const s = await service.status();
						return {
							kind: "success",
							text: [
								`Connected: ${s.connected}`,
								`Last sync: ${s.lastSync || "never"}`,
								`Syncing: ${s.syncing}`,
								s.lastError ? `Error: ${s.lastError}` : "",
							].filter(Boolean).join("\n"),
						};
					}
					case "test": {
						const r = await service.testConnection();
						return {
							kind: r.ok ? "success" : "error",
							text: r.ok
								? `Connected to ${r.remoteUrl}`
								: `Connection failed: ${r.error}`,
						};
					}
					default:
						return { kind: "error", text: `Unknown action: ${verb}. Use push|pull|status|test` };
				}
			} catch (err) {
				return { kind: "error", text: messageOf(err) };
			}
		},
	});
}
