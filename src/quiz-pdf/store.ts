import { createHash } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { siteUrl } from "../deneme/config";
import { type QuizPdfQuestion, renderQuizPdf } from "./render";

/**
 * Printable quiz PDFs, generated once and kept in the database (api::quiz-pdf.quiz-pdf).
 *
 * - Publishing a quiz deletes its stored PDF and builds a new one in the background.
 * - Unpublishing or deleting a quiz deletes its stored PDF.
 * - A download with no stored PDF (quizzes from before this feature, or a background build
 *   that failed) builds it on the spot and stores it.
 * - Each stored PDF carries a hash of the published content it was made from; a download
 *   whose hash no longer matches rebuilds it, so an edit the hooks missed never serves a stale file.
 *
 * Only the published version counts: draft edits don't change what students see.
 */

const QUIZ = "api::quiz.quiz";
const QUIZ_PDF = "api::quiz-pdf.quiz-pdf";
/** Bump when the PDF layout changes, so stored PDFs are rebuilt with the new layout. */
const RENDER_VERSION = "1";

type PublishedQuiz = {
	documentId: string;
	title: string;
	description?: string | null;
	questions?: QuizPdfQuestion[] | null;
};

/** Builds already running, by quiz: a second request waits for the first instead of rendering again. */
const inFlight = new Map<string, Promise<Buffer | null>>();

async function loadPublishedQuiz(strapi: Core.Strapi, documentId: string) {
	return (await strapi.documents(QUIZ).findOne({
		documentId,
		status: "published",
		populate: { questions: { populate: ["options"] } },
	})) as unknown as PublishedQuiz | null;
}

/** Only what goes into the PDF: no isCorrect, no explanation. */
function printableQuestions(quiz: PublishedQuiz): QuizPdfQuestion[] {
	return (quiz.questions ?? []).map((q) => ({
		text: q.text ?? [],
		type: q.type,
		order: q.order ?? null,
		options: (q.options ?? []).map((o) => ({ text: o.text, order: o.order ?? null })),
	}));
}

function contentHash(quiz: PublishedQuiz, questions: QuizPdfQuestion[]) {
	return createHash("sha256")
		.update(
			JSON.stringify([RENDER_VERSION, quiz.title, quiz.description ?? "", questions, siteUrl()]),
		)
		.digest("hex");
}

/** The lesson page that uses the quiz, linked from the PDF ("cevaplarını sitede kontrol et"). */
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

export async function deleteQuizPdf(strapi: Core.Strapi, documentId: string) {
	const deleted = await strapi.db
		.query(QUIZ_PDF)
		.deleteMany({ where: { quizDocumentId: documentId } });
	if (deleted?.count) strapi.log.info(`🗑️  Removed the stored PDF of quiz ${documentId}`);
}

async function build(strapi: Core.Strapi, documentId: string): Promise<Buffer | null> {
	const quiz = await loadPublishedQuiz(strapi, documentId);
	if (!quiz?.questions?.length) {
		await deleteQuizPdf(strapi, documentId);
		return null;
	}
	const questions = printableQuestions(quiz);
	const hash = contentHash(quiz, questions);
	const query = strapi.db.query(QUIZ_PDF);
	const stored = await query.findOne({ where: { quizDocumentId: documentId } });
	if (stored && stored.contentHash === hash) return Buffer.from(stored.pdf, "base64");

	const pdf = await renderQuizPdf({
		documentId,
		title: quiz.title,
		description: quiz.description,
		questions,
		pageUrl: await quizPageUrl(strapi, documentId),
	});
	const data = { contentHash: hash, pdf: pdf.toString("base64"), size: pdf.length };
	if (stored) {
		await query.update({ where: { id: stored.id }, data });
	} else {
		await query.create({ data: { ...data, quizDocumentId: documentId } });
	}
	strapi.log.info(`📄 Stored the PDF of quiz ${documentId} (${Math.round(pdf.length / 1024)} KB)`);
	return pdf;
}

/** The quiz's PDF: the stored one when it's up to date, otherwise built now and stored. */
export function getQuizPdf(strapi: Core.Strapi, documentId: string): Promise<Buffer | null> {
	const running = inFlight.get(documentId);
	if (running) return running;
	const job = build(strapi, documentId).finally(() => inFlight.delete(documentId));
	inFlight.set(documentId, job);
	return job;
}

/**
 * Hooks on quiz changes. Runs after the change is saved; the rebuild happens in the
 * background so the admin panel doesn't wait for the PDF.
 */
export function registerQuizPdfHooks(strapi: Core.Strapi) {
	strapi.documents.use(async (context, next) => {
		if (context.uid !== QUIZ) return next();
		const documentId = (context.params as { documentId?: string })?.documentId;
		const result = await next();
		if (!documentId) return result;

		if (["publish", "unpublish", "delete"].includes(context.action)) {
			await deleteQuizPdf(strapi, documentId).catch((error) =>
				strapi.log.error(`[quiz-pdf] Could not remove PDF of ${documentId}: ${error.message}`),
			);
		}
		if (context.action === "publish") {
			setImmediate(() => {
				getQuizPdf(strapi, documentId).catch((error) =>
					strapi.log.error(`[quiz-pdf] Could not build PDF of ${documentId}: ${error.message}`),
				);
			});
		}
		return result;
	});
}
