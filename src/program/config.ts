/** Paid group programs ("Program": tek ders, paket, kamp) and their pre-registrations ("ön kayıt"). */

export const PROGRAM_UIDS = {
	program: "api::program.program",
	onKayit: "api::on-kayit.on-kayit",
} as const;

/** Longest note the pre-registration form accepts. */
export const MAX_MESAJ_LENGTH = 500;

/** Grades a program is open to while its own minSinif / maxSinif are empty. */
const KADEME_SINIFLARI: Record<string, [number, number]> = {
	ortaokul: [5, 8],
	lise: [9, 12],
};

/** The grades a program accepts. A range typed the wrong way round in the panel still works. */
export function sinifAraligi(program: {
	kademe?: string | null;
	minSinif?: number | null;
	maxSinif?: number | null;
}): [number, number] {
	const [defaultMin, defaultMax] = KADEME_SINIFLARI[program.kademe ?? ""] ?? [5, 12];
	const min = Number.isInteger(program.minSinif) ? (program.minSinif as number) : defaultMin;
	const max = Number.isInteger(program.maxSinif) ? (program.maxSinif as number) : defaultMax;
	return min <= max ? [min, max] : [max, min];
}

/** A date in Istanbul as "YYYY-MM-DD", the form Strapi `date` fields use. */
export function todayInIstanbul(now = new Date()): string {
	const parts = new Intl.DateTimeFormat("en-US", {
		timeZone: "Europe/Istanbul",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).formatToParts(now);
	const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
	return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * Whether pre-registration has closed. Only camps close: the last registration day itself is
 * still open, the day after is not. Tek ders and paket programs have no dates.
 */
export function kayitKapandi(
	program: { tur?: string | null; sonKayitTarihi?: unknown },
	today = todayInIstanbul(),
): boolean {
	if (program.tur !== "kamp" || !program.sonKayitTarihi) return false;
	const sonKayit = String(program.sonKayitTarihi).slice(0, 10);
	return /^\d{4}-\d{2}-\d{2}$/.test(sonKayit) && today > sonKayit;
}
