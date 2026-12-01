import { sendTeacherEmail } from "../../../deneme/notify";

/**
 * Public contact form (/iletisim). The message is stored for the admin panel and e-mailed to
 * NOTIFY_EMAIL in the background, with the sender's address as Reply-To so the team can answer
 * straight from the inbox. A member's JWT, when one is sent, links the message to their account.
 */

const UID = "api::iletisim-mesaji.iletisim-mesaji";

const KATEGORILER = {
	genel: "Genel bilgi",
	teknik_destek: "Teknik destek",
	ozel_ders: "Özel ders",
	is_birligi: "İş birliği",
	geri_bildirim: "Geri bildirim",
} as const;
type Kategori = keyof typeof KATEGORILER;

/** Max new messages per e-mail address in 24 hours (limits abuse). */
export const MAX_MESSAGES_PER_EMAIL_PER_DAY = 5;
export const MAX_MESAJ_LENGTH = 5000;
const MAX_KONU_LENGTH = 150;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const bad = (ctx, message: string) => ctx.badRequest(message);

/** Trimmed text with single spaces, or "" when it isn't a string. */
const text = (value: unknown): string =>
	typeof value === "string" ? value.trim().replace(/[ \t]+/g, " ") : "";

/** Id of the signed-in member (a valid JWT was sent), or null for anonymous visitors. */
const signedInUser = (ctx): number | null => {
	const id = ctx.state?.user?.id;
	return typeof id === "number" ? id : null;
};

type Mesaj = {
	id: number;
	kategori: Kategori;
	adSoyad: string;
	eposta: string;
	telefon: string | null;
	konu: string;
	mesaj: string;
	kaynak: string;
};

async function notify(mesaj: Mesaj) {
	const lines = [
		`Kategori: ${KATEGORILER[mesaj.kategori]}`,
		`Ad soyad: ${mesaj.adSoyad}`,
		`E-posta: ${mesaj.eposta}`,
		`Telefon: ${mesaj.telefon ?? "-"}`,
		`Kaynak: ${mesaj.kaynak}`,
		"",
		mesaj.mesaj,
		"",
		`Panelde: İçerik Yöneticisi → İletişim Mesajı #${mesaj.id}`,
	];
	await sendTeacherEmail(`İletişim formu: ${mesaj.konu}`, lines.join("\n"), mesaj.eposta);
}

function notifyInBackground(mesaj: Mesaj) {
	setImmediate(() => {
		notify(mesaj).catch(async (error) => {
			strapi.log.error(`[iletisim] Notification failed for message #${mesaj.id}: ${error.message}`);
			// Shown in the panel, so a lost e-mail doesn't mean a lost message.
			await strapi.db
				.query(UID)
				.update({ where: { id: mesaj.id }, data: { bildirimHatasi: String(error.message) } })
				.catch(() => undefined);
		});
	});
}

export default {
	async submit(ctx) {
		const body = ctx.request.body ?? {};

		// Honeypot: a hidden field people never fill in. A bot gets the usual answer; nothing is stored.
		if (text(body.website)) {
			ctx.body = { data: { gonderildi: true } };
			return;
		}

		const kategori: Kategori = (Object.keys(KATEGORILER) as Kategori[]).includes(body.kategori)
			? body.kategori
			: "genel";

		const adSoyad = text(body.adSoyad);
		if (adSoyad.length < 3 || adSoyad.length > 100) return bad(ctx, "Adınızı ve soyadınızı girin.");

		const eposta = text(body.eposta).toLowerCase();
		if (!EMAIL_PATTERN.test(eposta) || eposta.length > 254) {
			return bad(ctx, "Geçerli bir e-posta adresi girin.");
		}

		const telefon = text(body.telefon);
		if (telefon && !/^[+\d][\d\s()-]{6,19}$/.test(telefon)) {
			return bad(ctx, "Telefon numarasını kontrol edin ya da boş bırakın.");
		}

		const konu = text(body.konu);
		if (!konu) return bad(ctx, "Mesajınızın konusunu yazın.");
		if (konu.length > MAX_KONU_LENGTH) {
			return bad(ctx, `Konu en fazla ${MAX_KONU_LENGTH} karakter olabilir.`);
		}

		const mesaj = typeof body.mesaj === "string" ? body.mesaj.trim() : "";
		if (mesaj.length < 10) return bad(ctx, "Mesajınızı biraz daha ayrıntılı yazın.");
		if (mesaj.length > MAX_MESAJ_LENGTH) {
			return bad(ctx, `Mesaj en fazla ${MAX_MESAJ_LENGTH} karakter olabilir.`);
		}

		if (body.kvkkOnayi !== true) {
			return bad(ctx, "Devam etmek için aydınlatma metnini okuduğunuzu işaretleyin.");
		}

		const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
		const recent = await strapi.db
			.query(UID)
			.count({ where: { eposta, createdAt: { $gte: since } } });
		if (recent >= MAX_MESSAGES_PER_EMAIL_PER_DAY) {
			return ctx.tooManyRequests(
				"Bu adresten bugün yeterince mesaj gönderildi, yarın tekrar deneyin.",
			);
		}

		const kaynak = typeof body.kaynak === "string" ? body.kaynak.slice(0, 100) : "dogrudan";
		const kayit = await strapi.db.query(UID).create({
			data: {
				kategori,
				adSoyad,
				eposta,
				telefon: telefon || null,
				konu,
				mesaj,
				durum: "Yeni",
				kvkkOnayi: true,
				kaynak,
				kullanici: signedInUser(ctx),
			},
		});

		notifyInBackground({
			id: kayit.id,
			kategori,
			adSoyad,
			eposta,
			telefon: telefon || null,
			konu,
			mesaj,
			kaynak,
		});
		ctx.body = { data: { gonderildi: true } };
	},
};
