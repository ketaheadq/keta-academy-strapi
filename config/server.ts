import cronTasks from "./cron-tasks";

export default ({ env }) => ({
	host: env("HOST", "0.0.0.0"),
	port: env.int("PORT", 1337),
	// Public address. Used in absolute links and redirects Strapi builds itself,
	// e.g. the /documentation login form.
	url: env("STRAPI_PUBLIC_URL", "http://localhost:1337"),
	// Behind a reverse proxy that terminates HTTPS: trust its X-Forwarded-* headers,
	// so Strapi sees HTTPS (secure session cookies) and the real client IP.
	proxy: { koa: env.bool("STRAPI_BEHIND_PROXY", false) },
	app: {
		keys: env.array("APP_KEYS"),
	},
	cron: {
		enabled: true,
		tasks: cronTasks,
	},
});
