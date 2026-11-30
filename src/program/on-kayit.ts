import type { Core } from "@strapi/strapi";
import { UIDS } from "../deneme/config";
import { sendTeacherEmail } from "../deneme/notify";
import { PROGRAM_UIDS } from "./config";

/** A validated pre-registration form (the checks are in the on-kayit controller). */
export type OnKayitInput = {
	ogrenciAdSoyad: string;
	sinif: number;
	veliAdSoyad: string;
	/** The parent's mobile in national form, "5XXXXXXXXX". */
	veliTelefonu: string;
	mesaj: string | null;
	onaySurumu: string | null;
	kaynak: string;
	/** The signed-in member, if any. */
	kullanici: number | null;
	/** A report key saved on the visitor's device, if any. */
	raporAnahtari: string | null;
};

export type ProgramRow = { id: number; documentId: string; ad: string; fiyat: number };

export type ExistingOnKayit = {
	id: number;
	documentId: string;
	ogrenciAdSoyad: string;
	durum: string;
	sinavSonucu?: { id: number } | null;
	kullanici?: { id: number } | null;
};

/** The exam result attached to a pre-registration, so the teacher sees the student's level. */
type Deneme = {
	sinavSonucu: string;
	denemeBaslik: string | null;
	net: number | null;
	raporLinki: string | null;
};

/** Names are compared without case and extra spaces: "ali  YILMAZ" is "Ali Yılmaz". */
const nameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");

/**
 * The member's latest exam result; without one, the result behind a report key saved on the
 * visitor's device. Null when the student hasn't solved an exam we can find.
 */
async function findDeneme(strapi: Core.Strapi, input: OnKayitInput): Promise<Deneme | null> {
	if (input.kullanici) {
		const sonuc = await strapi.db.query(UIDS.sonuc).findOne({
			where: { kullanici: { id: input.kullanici } },
			select: ["id", "documentId", "denemeBaslik", "net"],
			orderBy: { createdAt: "desc" },
		});
		if (sonuc) {
			// The first request of a result is the student's own report (as in deneme.mine).
			const talep = await strapi.db.query(UIDS.talep).findOne({
				where: { sinavSonucu: { id: sonuc.id } },
				select: ["raporLinki"],
				orderBy: { createdAt: "asc" },
			});
			return {
				sinavSonucu: sonuc.documentId,
				denemeBaslik: sonuc.denemeBaslik ?? null,
				net: sonuc.net == null ? null : Number(sonuc.net),
				raporLinki: talep?.raporLinki ?? null,
			};
		}
	}
	if (input.raporAnahtari) {
		const talep = await strapi.db.query(UIDS.talep).findOne({
			where: { raporAnahtari: input.raporAnahtari },
			select: ["raporLinki"],
			populate: { sinavSonucu: { select: ["documentId", "denemeBaslik", "net"] } },
		});
		const sonuc = talep?.sinavSonucu;
		if (sonuc) {
			return {
				sinavSonucu: sonuc.documentId,
				denemeBaslik: sonuc.denemeBaslik ?? null,
				net: sonuc.net == null ? null : Number(sonuc.net),
				raporLinki: talep.raporLinki ?? null,
			};
		}
	}
	return null;
}

/** The pre-registration this parent already made for this student and program, if any. */
export async function findExistingOnKayit(
	strapi: Core.Strapi,
	program: ProgramRow,
	veliTelefonu: string,
	ogrenciAdSoyad: string,
): Promise<ExistingOnKayit | null> {
	const candidates: ExistingOnKayit[] = await strapi.db.query(PROGRAM_UIDS.onKayit).findMany({
		where: { veliTelefonu, program: { id: program.id } },
		select: ["id", "documentId", "ogrenciAdSoyad", "durum"],
		populate: { sinavSonucu: { select: ["id"] }, kullanici: { select: ["id"] } },
		orderBy: { createdAt: "desc" },
		limit: 50,
	});
	const key = nameKey(ogrenciAdSoyad);
	return candidates.find((c) => nameKey(String(c.ogrenciAdSoyad ?? "")) === key) ?? null;
}

/** New pre-registrations from a phone number in the last 24 hours (for the abuse limit). */
export function countRecentOnKayit(strapi: Core.Strapi, veliTelefonu: string): Promise<number> {
	const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
	return strapi.db
		.query(PROGRAM_UIDS.onKayit)
		.count({ where: { veliTelefonu, createdAt: { $gte: since } } });
}

/** Stores a new pre-registration and e-mails the teacher in the background. */
export async function createOnKayit(
	strapi: Core.Strapi,
	program: ProgramRow,
	input: OnKayitInput,
): Promise<{ denemeEklendi: boolean }> {
	const deneme = await findDeneme(strapi, input);
	// Document Service (not db.query): the call notes are a component.
	const onKayit = await strapi.documents(PROGRAM_UIDS.onKayit).create({
		data: {
			ogrenciAdSoyad: input.ogrenciAdSoyad,
			sinif: input.sinif,
			veliAdSoyad: input.veliAdSoyad,
			veliTelefonu: input.veliTelefonu,
			mesaj: input.mesaj,
			durum: "Aranacak",
			aramaNotlari: [],
			program: program.documentId,
			// Snapshots: the call is about what the parent saw, even if the program changes later.
			programAdi: program.ad,
			fiyat: program.fiyat,
			kvkkOnayi: true,
			aramaOnayi: true,
			onaySurumu: input.onaySurumu,
			kaynak: input.kaynak,
			kullanici: input.kullanici,
			...(deneme ?? {}),
		},
	});
	notifyInBackground(strapi, Number(onKayit.id), false);
	return { denemeEklendi: Boolean(deneme) };
}

/**
 * The same parent sent the form again for the same student and program: no second record.
 * A confirmed one ("Kesinleşti") is left alone. One the teacher has already worked on goes back
 * to "Aranacak" with a system note and a new e-mail. One still waiting for its first call only
 * gets the new details, so sending the form over and over can't flood the notes or the inbox.
 */
export async function refreshOnKayit(
	strapi: Core.Strapi,
	existing: ExistingOnKayit,
	input: OnKayitInput,
): Promise<{ denemeEklendi: boolean }> {
	const hadDeneme = Boolean(existing.sinavSonucu);
	if (existing.durum === "Kesinlesti") return { denemeEklendi: hadDeneme };

	const deneme = hadDeneme ? null : await findDeneme(strapi, input);
	const reopened = existing.durum !== "Aranacak";
	const onKayitlar = strapi.documents(PROGRAM_UIDS.onKayit);
	// biome-ignore lint/suspicious/noExplicitAny: built up field by field
	const data: Record<string, any> = {
		sinif: input.sinif,
		veliAdSoyad: input.veliAdSoyad,
		mesaj: input.mesaj,
		kvkkOnayi: true,
		aramaOnayi: true,
		onaySurumu: input.onaySurumu,
		...(deneme ?? {}),
	};
	// An unowned record becomes the member's; an owned one never changes owner.
	if (input.kullanici && !existing.kullanici) data.kullanici = input.kullanici;
	if (reopened) {
		const current = await onKayitlar.findOne({
			documentId: existing.documentId,
			populate: { aramaNotlari: true },
		});
		// biome-ignore lint/suspicious/noExplicitAny: populated component
		const notes = (((current as any)?.aramaNotlari ?? []) as any[]).map((note) => ({
			id: note.id,
			tarih: note.tarih,
			not: note.not,
		}));
		data.durum = "Aranacak";
		data.aramaNotlari = [...notes, { tarih: new Date(), not: "Sistem: form yeniden gönderildi." }];
	}
	await onKayitlar.update({ documentId: existing.documentId, data });
	if (reopened) notifyInBackground(strapi, existing.id, true);
	return { denemeEklendi: hadDeneme || Boolean(deneme) };
}

function notifyInBackground(strapi: Core.Strapi, id: number, resent: boolean) {
	setImmediate(() => {
		notifyTeacher(strapi, id, resent).catch((error) =>
			strapi.log.error(`[program] Notification failed for ön kayıt #${id}: ${error.message}`),
		);
	});
}

/** E-mails the teacher about a pre-registration; a failure is stored on the record. */
async function notifyTeacher(strapi: Core.Strapi, id: number, resent: boolean) {
	const onKayitlar = strapi.db.query(PROGRAM_UIDS.onKayit);
	const kayit = await onKayitlar.findOne({ where: { id } });
	if (!kayit) return;
	// A link to the record only when the public address is configured (the default is localhost).
	const adminUrl = (process.env.STRAPI_PUBLIC_URL || "").trim().replace(/\/$/, "");
	const lines = [
		`Program: ${kayit.programAdi}${kayit.fiyat == null ? "" : ` (${kayit.fiyat} TL)`}`,
		`Öğrenci: ${kayit.ogrenciAdSoyad} — ${kayit.sinif}. sınıf`,
		`Veli: ${kayit.veliAdSoyad}`,
		`Telefon: 0${kayit.veliTelefonu}`,
		`Not: ${kayit.mesaj || "—"}`,
		kayit.denemeBaslik
			? `Deneme: ${kayit.denemeBaslik} — net ${kayit.net}`
			: "Deneme: bulunamadı (çözmemiş ya da sonucu bu kayda bağlanamadı)",
		...(kayit.raporLinki ? [`Rapor: ${kayit.raporLinki}?onizleme=1`] : []),
		`Kaynak: ${kayit.kaynak || "doğrudan"}`,
		`Durum: ${kayit.durum}`,
		...(adminUrl
			? [
					"",
					`Kayıt: ${adminUrl}/admin/content-manager/collection-types/${PROGRAM_UIDS.onKayit}/${kayit.documentId}`,
				]
			: []),
	];
	try {
		await sendTeacherEmail(
			`${resent ? "Ön kayıt yeniden gönderildi" : "Yeni ön kayıt"}: ${kayit.programAdi} – ${kayit.ogrenciAdSoyad}`,
			lines.join("\n"),
		);
		if (kayit.bildirimHatasi) {
			await onKayitlar.update({ where: { id }, data: { bildirimHatasi: null } });
		}
	} catch (error) {
		const message = (error as Error).message;
		strapi.log.error(`[program] Teacher e-mail failed for ön kayıt #${id}: ${message}`);
		await onKayitlar.update({ where: { id }, data: { bildirimHatasi: message } });
	}
}
