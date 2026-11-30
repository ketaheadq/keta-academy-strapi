import { MAX_REQUESTS_PER_PHONE_PER_DAY } from "../../../deneme/config";
import { maskMobile, normalizeMobile } from "../../../deneme/phone";
import {
	kayitKapandi,
	MAX_MESAJ_LENGTH,
	PROGRAM_UIDS,
	sinifAraligi,
} from "../../../program/config";
import {
	countRecentOnKayit,
	createOnKayit,
	findExistingOnKayit,
	type OnKayitInput,
	refreshOnKayit,
} from "../../../program/on-kayit";

/**
 * Public pre-registration ("ön kayıt") for a program. No sign-up and no payment: the record lands
 * in the teacher's call list and the teacher phones the parent. A member's JWT, when one is sent,
 * links the record to their account.
 */

const bad = (ctx, message: string) => ctx.badRequest(message);

/** "Ad Soyad" with single spaces, or null unless it is 3–100 characters and has a surname. */
const fullName = (value: unknown): string | null => {
	const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
	return name.length >= 3 && name.length <= 100 && name.includes(" ") ? name : null;
};

/** Id of the signed-in member (a valid JWT was sent), or null for anonymous visitors. */
const signedInUser = (ctx): number | null => {
	const id = ctx.state?.user?.id;
	return typeof id === "number" ? id : null;
};

export default {
	async submit(ctx) {
		const body = ctx.request.body ?? {};

		// Honeypot: a hidden field people never fill in. A bot gets the usual answer; nothing is stored.
		if (typeof body.website === "string" && body.website.trim()) {
			ctx.body = {
				data: {
					telefon: maskMobile(normalizeMobile(body.telefon) ?? "5000000000"),
					denemeEklendi: false,
				},
			};
			return;
		}

		const program = await strapi.db
			.query(PROGRAM_UIDS.program)
			.findOne({ where: { slug: String(ctx.params.slug), aktif: true } });
		if (!program) return ctx.notFound("Program bulunamadı.");
		if (kayitKapandi(program)) return bad(ctx, "Bu kampın kayıt süresi doldu.");

		const ogrenciAdSoyad = fullName(body.ogrenciAdSoyad);
		if (!ogrenciAdSoyad) return bad(ctx, "Öğrencinin adını ve soyadını girin.");

		// A number from the form; a numeric string (a plain <select> value) is accepted too.
		const sinif =
			typeof body.sinif === "string" && /^\d{1,2}$/.test(body.sinif.trim())
				? Number(body.sinif.trim())
				: body.sinif;
		if (!Number.isInteger(sinif)) return bad(ctx, "Öğrencinin sınıfını seçin.");
		const [minSinif, maxSinif] = sinifAraligi(program);
		if (sinif < minSinif || sinif > maxSinif) {
			const siniflar = minSinif === maxSinif ? `${minSinif}.` : `${minSinif}–${maxSinif}.`;
			return bad(ctx, `Bu program ${siniflar} sınıf öğrencileri için.`);
		}

		const veliAdSoyad = fullName(body.veliAdSoyad);
		if (!veliAdSoyad) return bad(ctx, "Velinin adını ve soyadını girin.");
		const telefon = normalizeMobile(body.telefon);
		if (!telefon) return bad(ctx, "Velinin cep telefonu numarasını girin (05xx xxx xx xx).");

		const mesaj = typeof body.mesaj === "string" ? body.mesaj.trim() : "";
		if (mesaj.length > MAX_MESAJ_LENGTH) {
			return bad(ctx, `Not en fazla ${MAX_MESAJ_LENGTH} karakter olabilir.`);
		}
		// Only the notice is acknowledged. The call itself needs no consent box: the parent asks
		// for it by sending the form (KVKK principle decision 2026/347).
		if (body.kvkkOnayi !== true) {
			return bad(ctx, "Devam etmek için aydınlatma metnini okuduğunuzu işaretleyin.");
		}

		const input: OnKayitInput = {
			ogrenciAdSoyad,
			sinif,
			veliAdSoyad,
			veliTelefonu: telefon,
			mesaj: mesaj || null,
			onaySurumu: typeof body.onaySurumu === "string" ? body.onaySurumu.slice(0, 20) : null,
			kaynak: typeof body.kaynak === "string" ? body.kaynak.slice(0, 100) : "dogrudan",
			kullanici: signedInUser(ctx),
			raporAnahtari:
				typeof body.raporAnahtari === "string" && body.raporAnahtari.length <= 100
					? body.raporAnahtari
					: null,
		};

		// The same parent, student and program again: the existing record is updated instead.
		const existing = await findExistingOnKayit(strapi, program, telefon, ogrenciAdSoyad);
		if (existing) {
			const result = await refreshOnKayit(strapi, existing, input);
			ctx.body = { data: { telefon: maskMobile(telefon), ...result } };
			return;
		}

		if ((await countRecentOnKayit(strapi, telefon)) >= MAX_REQUESTS_PER_PHONE_PER_DAY) {
			return ctx.tooManyRequests(
				"Bu numarayla bugün yeterince ön kayıt yapıldı, yarın tekrar deneyin.",
			);
		}

		const result = await createOnKayit(strapi, program, input);
		ctx.body = { data: { telefon: maskMobile(telefon), ...result } };
	},
};
