import type { Core } from "@strapi/strapi";
import { siteUrl } from "../deneme/config";
import type { PdfSource } from "./cache";
import { blockImageUrls, blocksToText } from "./render";

const LETTERS = "ABCDEFGHIJ";

type Ordered = { order?: number | null };
type QuizQuestion = Ordered & {
	text?: unknown[] | null;
	type: string;
	options?: (Ordered & { text: string })[] | null;
};
type PublishedQuiz = {
	title: string;
	description?: string | null;
	questions?: QuizQuestion[] | null;
};

const byOrder = <T extends Ordered>(items: T[]) =>
	items
		.map((item, i) => ({ item, i }))
		.sort((a, b) => (a.item.order ?? 0) - (b.item.order ?? 0) || a.i - b.i)
		.map(({ item }) => item);

/** The lesson page that uses the quiz, linked from the PDF. */
async function quizPageUrl(strapi: Core.Strapi, documentId: string) {
	const link = await strapi.db.query("api::course-lesson.course-lesson").findOne({
		where: {
			lesson: { quiz: { documentId }, publishedAt: { $notNull: true } },
			course: { publishedAt: { $notNull: true } },
		},
		populate: { lesson: { select: ["slug"] }, course: { select: ["slug"] } },
		orderBy: { id: "asc" },
	});
	if (!link?.lesson?.slug || !link?.course?.slug) return null;
	return `${siteUrl()}/kurslar/${link.course.slug}?ders_ismi=${encodeURIComponent(link.lesson.slug)}`;
}

/** Quizzes: questions and options only; isCorrect and explanation are never read. */
export const quizPdf: PdfSource = {
	sourceUid: "api::quiz.quiz",
	cacheUid: "api::quiz-pdf.quiz-pdf",
	keyField: "quizDocumentId",
	label: "quiz",
	async load(strapi, documentId) {
		const quiz = (await strapi.documents("api::quiz.quiz").findOne({
			documentId,
			status: "published",
			populate: { questions: { populate: ["options"] } },
		})) as unknown as PublishedQuiz | null;
		if (!quiz) return null;
		const questions = byOrder(quiz.questions ?? []);
		return {
			kind: "Quiz",
			title: quiz.title,
			description: quiz.description,
			meta: `${questions.length} soru`,
			questions: questions.map((q) => ({
				// biome-ignore lint/suspicious/noExplicitAny: blocks JSON
				text: blocksToText(q.text as any[]),
				// biome-ignore lint/suspicious/noExplicitAny: blocks JSON
				imageUrls: blockImageUrls(q.text as any[]),
				options: byOrder(q.options ?? []).map((o, i) => ({
					label: q.type === "trueFalse" ? "○" : `${LETTERS[i] ?? i + 1})`,
					text: o.text,
				})),
			})),
			pageUrl: await quizPageUrl(strapi, documentId),
			ctaTitle: "Cevaplarını kontrol et",
			ctaText: "Bu quizi KetaLearn'de çöz; sonucunu ve çözümleri hemen gör →",
		};
	},
};
