import { SyncService } from "./sync-service.js";
import { registerCommand } from "./command.js";
import { registerWebRoutes } from "./web-route.js";
import { loadConfig, redactConfig, saveConfig } from "./config.js";

export const name = "dsh-jianguo-webdav";
export const inject = ["settings", "commands"];

export function apply(ctx) {
	const service = new SyncService();
	ctx.effect(() => {
		void service.start();
		return () => service.stop();
	}, "dsh-jianguo-webdav: start sync engine");

	registerCommand(ctx, service);

	ctx.inject(["webServer"], (webCtx) => {
		registerWebRoutes(webCtx, service);
	});
}
