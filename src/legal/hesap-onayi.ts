import type { Core } from "@strapi/strapi";

/**
 * Which version of the account texts a user agreed to, and when: "Hizmet Şartları'nı okudum ve
 * kabul ediyorum" and "aydınlatma metnini okudum ve anladım" (KVKK decision 2026/347; the web
 * and app show them before e-mail sign-up and Google sign-in, as `HESAP_METNI_SURUMU`).
 *
 * The client sends only the version it showed (`onaySurumu`: on register, or as `onay` on
 * /api/auth/google). The time is always set here, so it cannot be backdated.
 */
const USER = "plugin::users-permissions.user";
const VERSION = /^[\w.-]{1,20}$/;

/** The version if it looks like one ("2026-12"), else null. */
export function onaySurumu(value: unknown): string | null {
	return typeof value === "string" && VERSION.test(value) ? value : null;
}

type Data = Record<string, unknown> | undefined;

function stamp(data: Data) {
	if (!data || !("onaySurumu" in data)) return;
	if (data.onaySurumu === null) {
		data.onayTarihi = null;
		return;
	}
	const version = onaySurumu(data.onaySurumu);
	if (!version) {
		delete data.onaySurumu;
		return;
	}
	data.onaySurumu = version;
	data.onayTarihi = new Date();
}

export function stampAccountConsent(strapi: Core.Strapi) {
	strapi.db.lifecycles.subscribe({
		models: [USER],
		beforeCreate(event) {
			stamp(event.params.data as Data);
		},
		async beforeUpdate(event) {
			const data = event.params.data as Data;
			if (!data || !("onaySurumu" in data)) return;
			// Saving the user in the admin panel sends every field again: keep the original time
			// unless the version actually changed.
			const current = await strapi.db
				.query(USER)
				.findOne({ where: event.params.where, select: ["onaySurumu"] });
			if (current && current.onaySurumu === data.onaySurumu) return;
			stamp(data);
		},
	});
}
