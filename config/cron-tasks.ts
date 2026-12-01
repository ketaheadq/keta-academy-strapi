import type { Core } from "@strapi/strapi";
import { retentionDays, UIDS } from "../src/deneme/config";
import { PROGRAM_UIDS } from "../src/program/config";

export default {
	/**
	 * Every night at 03:30: delete report requests, exam results and unconfirmed pre-registrations
	 * older than the retention period (DENEME_RETENTION_DAYS, default 365, minimum 90 so report
	 * links stay open at least 90 days). Confirmed pre-registrations ("Kesinleşti") are kept: they
	 * are the record of who is enrolled. Contact-form messages follow the same period.
	 */
	denemeVerisiTemizligi: {
		task: async ({ strapi }: { strapi: Core.Strapi }) => {
			const before = new Date(Date.now() - retentionDays() * 24 * 60 * 60 * 1000);
			const talepler = await strapi.db
				.query(UIDS.talep)
				.deleteMany({ where: { createdAt: { $lt: before } } });
			const sonuclar = await strapi.db
				.query(UIDS.sonuc)
				.deleteMany({ where: { createdAt: { $lt: before } } });

			// One by one through the Document Service, so their call notes (a component) go too.
			const eskiOnKayitlar = await strapi.db.query(PROGRAM_UIDS.onKayit).findMany({
				where: { createdAt: { $lt: before }, durum: { $ne: "Kesinlesti" } },
				select: ["documentId"],
			});
			for (const onKayit of eskiOnKayitlar) {
				await strapi.documents(PROGRAM_UIDS.onKayit).delete({ documentId: onKayit.documentId });
			}

			const mesajlar = await strapi.db
				.query("api::iletisim-mesaji.iletisim-mesaji")
				.deleteMany({ where: { createdAt: { $lt: before } } });

			strapi.log.info(
				`[deneme] Retention cleanup: ${talepler.count} requests, ${sonuclar.count} results, ${eskiOnKayitlar.length} pre-registrations and ${mesajlar.count} contact messages older than ${before.toISOString()} deleted`,
			);
		},
		options: { rule: "30 3 * * *", tz: "Europe/Istanbul" },
	},
};
