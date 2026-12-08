import { siteUrl, UIDS } from "../deneme/config";
import { LETTERS } from "../deneme/scoring";
import type { PdfSource } from "./cache";
import { blockImageUrls, blocksToText } from "./render";

type Media = { url?: string | null } | null | undefined;
type PublishedDeneme = {
	baslik: string;
	slug: string;
	aciklama?: string | null;
	sinavTuru?: string | null;
	sureDakika?: number | null;
	sorular?: {
		metin?: unknown[] | null;
		gorsel?: Media;
		secenekler?: { metin?: string | null; gorsel?: Media }[] | null;
	}[];
};

// biome-ignore lint/suspicious/noExplicitAny: populate typing doesn't cover components in components
const QUESTION_POPULATE: any = {
	sorular: { populate: { gorsel: true, secenekler: { populate: { gorsel: true } } } },
};

/** Mock exams: questions and options only; dogruSecenek and cozum are never read. */
export const denemePdf: PdfSource = {
	sourceUid: UIDS.deneme,
	cacheUid: "api::deneme-pdf.deneme-pdf",
	keyField: "denemeDocumentId",
	label: "deneme",
	async load(strapi, documentId) {
		const deneme = (await strapi.documents(UIDS.deneme).findOne({
			documentId,
			status: "published",
			populate: QUESTION_POPULATE,
		})) as unknown as PublishedDeneme | null;
		if (!deneme) return null;
		const sorular = deneme.sorular ?? [];
		const meta = [
			deneme.sinavTuru && deneme.sinavTuru !== "Okul" ? deneme.sinavTuru : null,
			`${sorular.length} soru`,
			deneme.sureDakika ? `${deneme.sureDakika} dakika` : null,
		]
			.filter(Boolean)
			.join(" · ");
		return {
			kind: "Deneme Sınavı",
			title: deneme.baslik,
			description: deneme.aciklama,
			meta,
			questions: sorular.map((soru) => ({
				// biome-ignore lint/suspicious/noExplicitAny: blocks JSON
				text: blocksToText(soru.metin as any[]),
				imageUrls: [
					...(soru.gorsel?.url ? [soru.gorsel.url] : []),
					// biome-ignore lint/suspicious/noExplicitAny: blocks JSON
					...blockImageUrls(soru.metin as any[]),
				],
				options: (soru.secenekler ?? []).slice(0, LETTERS.length).map((secenek, i) => ({
					label: `${LETTERS[i]})`,
					text: secenek.metin ?? "",
					imageUrl: secenek.gorsel?.url ?? null,
				})),
			})),
			pageUrl: `${siteUrl()}/deneme-sinavlari/${deneme.slug}`,
			ctaTitle: "Netini ve konu analizini öğren",
			ctaText:
				"Cevaplarını KetaLearn'de işaretle; netini, konu konu analizini ve çözümleri hemen gör →",
		};
	},
};
