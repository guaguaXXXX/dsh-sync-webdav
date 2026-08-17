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
	let nsScope = null;

	ctx.inject(["settings"], (sctx) => {
		try {
			nsScope = sctx.settings.register(NS, JG_SCHEMA, { base });
			console.log(`[dsh-jianguo-webdav] Settings namespace registered (${NS})`);
		} catch (err) {
			console.error(`[dsh-jianguo-webdav] Failed to register settings namespace:`, err.message);
		}
	});

	const service = new SyncService({
		getConfig: () => {
			if (nsScope && typeof nsScope.get === "function") {
				return nsScope.get() ?? {};
			}
			return {};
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