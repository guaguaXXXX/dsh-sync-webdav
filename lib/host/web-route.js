const API_PREFIX = "/api/jianguo-webdav";

export function registerWebRoutes(ctx, service) {
	if (!ctx.webServer) return;

	ctx.webServer.register({
		kind: "prefix",
		path: API_PREFIX,
		handler: (req, res) => {
			void handle(req, res, service);
		},
	});
}

async function handle(req, res, service) {
	try {
		const url = new URL(req.url ?? "/", "http://127.0.0.1");
		const path = url.pathname.slice(API_PREFIX.length) || "/";
		const method = (req.method ?? "GET").toUpperCase();

		let value;
		if (method === "GET" && path === "/status") {
			value = await service.status();
		} else if (method === "POST" && path === "/sync") {
			value = await service.sync();
		} else if (method === "POST" && path === "/pull") {
			value = await service.pull();
		} else if (method === "POST" && path === "/test") {
			value = await service.testConnection();
		} else {
			writeJson(res, 404, { ok: false, error: { code: "not-found", message: `Unknown route ${method} ${path}` } });
			return;
		}

		writeJson(res, 200, { ok: true, value });
	} catch (err) {
		const code = err?.code || "internal";
		const message = typeof err?.message === "string" ? err.message : String(err);
		writeJson(res, 500, { ok: false, error: { code, message } });
	}
}

function writeJson(res, status, body) {
	res.writeHead(status, {
		"Content-Type": "application/json",
		"Access-Control-Allow-Origin": "*",
		"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
		"Access-Control-Allow-Headers": "Content-Type",
	});
	res.end(JSON.stringify(body));
}
