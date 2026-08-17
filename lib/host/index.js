import { SyncService } from "./sync-service.js";
import { registerCommand } from "./command.js";
import { registerWebRoutes } from "./web-route.js";
import { migrateLegacyConfig } from "./config.js";
import { JG_SCHEMA, NS } from "./schema.js";

export const name = "dsh-jianguo-webdav";
export const inject = ["settings", "commands"];

export function apply(ctx) {
	// Register the settings namespace so the UI auto-discovers it.
	// If the legacy YAML config exists, use it as the base layer.
	const base = migrateLegacyConfig();

	ctx.inject(["settings"], (sctx) => {
		try {
			sctx.settings.register(NS, JG_SCHEMA, { base });
			console.log(`[dsh-jianguo-webdav] Settings namespace registered (${NS})`);
		} catch (err) {
			console.error(`[dsh-jianguo-webdav] Failed to register settings namespace:`, err.message);
		}
	});

	const service = new SyncService({
		getConfig: () => {
			const sctx = ctx.get("settings");
			if (sctx && typeof sctx.get === "function") {
				return sctx.get(NS) ?? { remoteUrl: "", username: "", password: "" };
			}
			return { remoteUrl: "", username: "", password: "" };
		},
	});

	ctx.effect(() => {
		void service.start();
		return () => service.stop();
	}, "dsh-jianguo-webdav: start sync engine");

	registerCommand(ctx, service);

	ctx.inject(["webServer"], (webCtx) => {
		registerWebRoutes(webCtx, service);
	});
}
