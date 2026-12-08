import type { Core } from "@strapi/strapi";
import { sendTeacherEmail } from "../deneme/notify";

const USER = "plugin::users-permissions.user";

type NewUser = {
	id: number;
	documentId?: string;
	email?: string;
	username?: string;
	provider?: string;
	onaySurumu?: string | null;
};

const SMTP_VARS = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "NOTIFY_EMAIL"];

/**
 * E-mails NOTIFY_EMAIL when a member signs up, whether with e-mail/password or with Google
 * (both create the user, so one lifecycle covers them). Sent in the background: a mail failure
 * never blocks the sign-up. Without SMTP settings (local development) nothing is sent.
 */
export function notifyNewMembers(strapi: Core.Strapi) {
	strapi.db.lifecycles.subscribe({
		models: [USER],
		afterCreate(event) {
			const user = event.result as NewUser | undefined;
			if (!user?.id) return;
			if (SMTP_VARS.some((name) => !process.env[name])) return;
			setImmediate(() => {
				sendNotice(strapi, user).catch((error) =>
					strapi.log.error(`[üyelik] Notification failed for user #${user.id}: ${error.message}`),
				);
			});
		},
	});
}

async function sendNotice(strapi: Core.Strapi, user: NewUser) {
	const total = await strapi.db.query(USER).count();
	const yontem = user.provider === "google" ? "Google" : "E-posta ve şifre";
	// A link to the member only when the public address is configured (the default is localhost).
	const adminUrl = (process.env.STRAPI_PUBLIC_URL || "").trim().replace(/\/$/, "");
	const lines = [
		`E-posta: ${user.email ?? "—"}`,
		`Kullanıcı adı: ${user.username ?? "—"}`,
		`Kayıt yöntemi: ${yontem}`,
		`Hesap metni onayı: ${user.onaySurumu || "—"}`,
		`Toplam üye: ${total}`,
		...(adminUrl && user.documentId
			? ["", `Üye: ${adminUrl}/admin/content-manager/collection-types/${USER}/${user.documentId}`]
			: []),
	];
	await sendTeacherEmail(
		`Yeni üye: ${user.email ?? user.username ?? `#${user.id}`}`,
		lines.join("\n"),
	);
}
