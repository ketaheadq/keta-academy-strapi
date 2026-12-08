import { createHash } from "node:crypto";
import type { Core } from "@strapi/strapi";
import { siteUrl } from "../deneme/config";
import { type PrintableInput, renderPrintablePdf } from "./render";

/**
 * Printable PDFs (quizzes, mock exams), generated once and kept in the database.
 *
 * - Publishing the source deletes its stored PDF and builds a new one in the background.
 * - Unpublishing or deleting the source deletes its stored PDF.
 * - A download with no stored PDF (content from before this feature, or a background build
 *   that failed) builds it on the spot and stores it.
 * - Each stored PDF carries a hash of the published content it was made from; a download
 *   whose hash no longer matches rebuilds it, so an edit the hooks missed never serves a stale file.
 *
 * Only the published version counts: draft edits don't change what students see.
 */

/** Bump when the PDF layout changes, so stored PDFs are rebuilt with the new layout. */
const RENDER_VERSION = "2";

export type PdfSource = {
	/** Content type whose documents the PDFs are made from. */
	sourceUid: string;
	/** Collection that stores the PDFs: { <keyField>, contentHash, pdf (base64), size }. */
	cacheUid: string;
	keyField: string;
	/** Published content → what is printed, or null when there's nothing to print. */
	load(strapi: Core.Strapi, documentId: string): Promise<PrintableInput | null>;
	label: string;
};

/** Builds already running: a second request waits for the first instead of rendering again. */
const inFlight = new Map<string, Promise<Buffer | null>>();

function contentHash(input: PrintableInput) {
	return createHash("sha256")
		.update(JSON.stringify([RENDER_VERSION, input, siteUrl()]))
		.digest("hex");
}

export async function deleteStoredPdf(strapi: Core.Strapi, source: PdfSource, documentId: string) {
	const deleted = await strapi.db
		.query(source.cacheUid)
		.deleteMany({ where: { [source.keyField]: documentId } });
	if (deleted?.count) strapi.log.info(`🗑️  Removed the stored PDF of ${source.label} ${documentId}`);
}

async function build(strapi: Core.Strapi, source: PdfSource, documentId: string) {
	const input = await source.load(strapi, documentId);
	if (!input?.questions.length) {
		await deleteStoredPdf(strapi, source, documentId);
		return null;
	}
	const hash = contentHash(input);
	const query = strapi.db.query(source.cacheUid);
	const stored = await query.findOne({ where: { [source.keyField]: documentId } });
	if (stored && stored.contentHash === hash) return Buffer.from(stored.pdf, "base64");

	const pdf = await renderPrintablePdf(input);
	const data = { contentHash: hash, pdf: pdf.toString("base64"), size: pdf.length };
	if (stored) {
		await query.update({ where: { id: stored.id }, data });
	} else {
		await query.create({ data: { ...data, [source.keyField]: documentId } });
	}
	strapi.log.info(
		`📄 Stored the PDF of ${source.label} ${documentId} (${Math.round(pdf.length / 1024)} KB)`,
	);
	return pdf;
}

/** The PDF: the stored one when it's up to date, otherwise built now and stored. */
export function getPdf(
	strapi: Core.Strapi,
	source: PdfSource,
	documentId: string,
): Promise<Buffer | null> {
	const key = `${source.sourceUid}:${documentId}`;
	const running = inFlight.get(key);
	if (running) return running;
	const job = build(strapi, source, documentId).finally(() => inFlight.delete(key));
	inFlight.set(key, job);
	return job;
}

/**
 * Hooks on source changes. Runs after the change is saved; the rebuild happens in the
 * background so the admin panel doesn't wait for the PDF.
 */
export function registerPdfHooks(strapi: Core.Strapi, sources: PdfSource[]) {
	const byUid = new Map(sources.map((source) => [source.sourceUid, source]));
	strapi.documents.use(async (context, next) => {
		const source = byUid.get(context.uid);
		if (!source) return next();
		const documentId = (context.params as { documentId?: string })?.documentId;
		const result = await next();
		if (!documentId) return result;

		if (["publish", "unpublish", "delete"].includes(context.action)) {
			await deleteStoredPdf(strapi, source, documentId).catch((error) =>
				strapi.log.error(`[pdf] Could not remove PDF of ${documentId}: ${error.message}`),
			);
		}
		if (context.action === "publish") {
			setImmediate(() => {
				getPdf(strapi, source, documentId).catch((error) =>
					strapi.log.error(`[pdf] Could not build PDF of ${documentId}: ${error.message}`),
				);
			});
		}
		return result;
	});
}
