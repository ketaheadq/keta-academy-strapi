import type { Core } from "@strapi/strapi";
import { PROGRAM_UIDS } from "./config";

/**
 * The programs the site opens with. They are written once, while the Program list is empty;
 * after that prices, lessons, grades and camp dates are edited in the admin panel only.
 */

type DefaultProgram = {
	ad: string;
	slug: string;
	kademe: "ortaokul" | "lise";
	sinav: "lgs" | "ortaokul" | "tyt" | "ayt_sayisal" | "ayt_esit_agirlik" | "ayt_sozel" | "genel";
	tur: "tek_ders" | "paket" | "kamp";
	minSinif: number;
	maxSinif: number;
	aciklama: string;
	dersler: { ders: string; haftalikSaat: number }[];
	/** Set for camps (a one-off price for N weeks); empty means a monthly price. */
	sureHafta: number | null;
	fiyat: number;
	eskiFiyat: number | null;
	minKisi: number;
	maxKisi: number;
	/** One item per line in the panel. */
	ozellikler: string[];
	etiket: string | null;
	oneCikan: boolean;
};

const GRUP = "4–6 kişilik gruplar";
const LISE_PAKET_OZELLIK = [
	GRUP,
	"Ayda 1 deneme ve konu bazlı rapor",
	"Veliye aylık gelişim özeti",
];
const ORTAOKUL_PAKET_OZELLIK = [
	GRUP,
	"Ayda 1 LGS denemesi ve konu bazlı rapor",
	"Veliye aylık gelişim özeti",
];
const KAMP_OZELLIK = ["Kamp başında ve sonunda deneme", "Önce/sonra net karşılaştırması"];

/** In the order they are listed on the site (`sira`). Camps start without dates ("tarih yakında"). */
const DEFAULT_PROGRAMS: DefaultProgram[] = [
	{
		ad: "AYT Sayısal Paketi",
		slug: "ayt-sayisal-paketi",
		kademe: "lise",
		sinav: "ayt_sayisal",
		tur: "paket",
		minSinif: 12,
		maxSinif: 12,
		aciklama: "Sayısal öğrencisi için matematik, fizik, kimya ve biyoloji bir arada.",
		dersler: [
			{ ders: "Matematik", haftalikSaat: 2 },
			{ ders: "Fizik", haftalikSaat: 1 },
			{ ders: "Kimya", haftalikSaat: 1 },
			{ ders: "Biyoloji", haftalikSaat: 1 },
		],
		sureHafta: null,
		fiyat: 6750,
		eskiFiyat: 7500,
		minKisi: 5,
		maxKisi: 6,
		ozellikler: LISE_PAKET_OZELLIK,
		etiket: "En çok tercih edilen",
		oneCikan: true,
	},
	{
		ad: "AYT Eşit Ağırlık Paketi",
		slug: "ayt-ea-paketi",
		kademe: "lise",
		sinav: "ayt_esit_agirlik",
		tur: "paket",
		minSinif: 12,
		maxSinif: 12,
		aciklama: "Matematik ve edebiyat-sosyal dersleri tek programda.",
		dersler: [
			{ ders: "Matematik", haftalikSaat: 2 },
			{ ders: "Edebiyat", haftalikSaat: 1 },
			{ ders: "Tarih", haftalikSaat: 1 },
			{ ders: "Coğrafya", haftalikSaat: 1 },
		],
		sureHafta: null,
		fiyat: 6750,
		eskiFiyat: 7500,
		minKisi: 5,
		maxKisi: 6,
		ozellikler: LISE_PAKET_OZELLIK,
		etiket: null,
		oneCikan: false,
	},
	{
		ad: "TYT Paketi",
		slug: "tyt-paketi",
		kademe: "lise",
		sinav: "tyt",
		tur: "paket",
		minSinif: 11,
		maxSinif: 12,
		aciklama: "TYT'nin temeli: matematik, Türkçe ve fen.",
		dersler: [
			{ ders: "Matematik", haftalikSaat: 2 },
			{ ders: "Türkçe", haftalikSaat: 1 },
			{ ders: "Fen Bilimleri", haftalikSaat: 1 },
		],
		sureHafta: null,
		fiyat: 5400,
		eskiFiyat: 6000,
		minKisi: 5,
		maxKisi: 6,
		ozellikler: LISE_PAKET_OZELLIK,
		etiket: null,
		oneCikan: false,
	},
	{
		ad: "Matematik (TYT-AYT)",
		slug: "lise-matematik",
		kademe: "lise",
		sinav: "genel",
		tur: "tek_ders",
		minSinif: 11,
		maxSinif: 12,
		aciklama: "Sadece matematiğe ağırlık vermek isteyenler için haftada 2 ders.",
		dersler: [{ ders: "Matematik", haftalikSaat: 2 }],
		sureHafta: null,
		fiyat: 3000,
		eskiFiyat: null,
		minKisi: 4,
		maxKisi: 6,
		ozellikler: [GRUP, "Konu sonu mini testler"],
		etiket: null,
		oneCikan: false,
	},
	{
		ad: "Tek Ders (Fizik, Kimya, Biyoloji…)",
		slug: "lise-tek-ders",
		kademe: "lise",
		sinav: "genel",
		tur: "tek_ders",
		minSinif: 9,
		maxSinif: 12,
		aciklama: "Eksik olduğunuz tek derse haftada 1 saat.",
		dersler: [{ ders: "Seçtiğiniz ders", haftalikSaat: 1 }],
		sureHafta: null,
		fiyat: 1500,
		eskiFiyat: null,
		minKisi: 4,
		maxKisi: 6,
		ozellikler: [GRUP, "Dilediğiniz ay bırakabilirsiniz"],
		etiket: null,
		oneCikan: false,
	},
	{
		ad: "Matematik Kampı",
		slug: "lise-matematik-kampi",
		kademe: "lise",
		sinav: "genel",
		tur: "kamp",
		minSinif: 11,
		maxSinif: 12,
		aciklama: "4 haftada yoğun tekrar: haftada 3 ders, en çok çıkan konular.",
		dersler: [{ ders: "Matematik", haftalikSaat: 3 }],
		sureHafta: 4,
		fiyat: 4500,
		eskiFiyat: null,
		minKisi: 4,
		maxKisi: 6,
		ozellikler: KAMP_OZELLIK,
		etiket: "Tatil dönemi",
		oneCikan: false,
	},
	{
		ad: "LGS Paketi",
		slug: "lgs-paketi",
		kademe: "ortaokul",
		sinav: "lgs",
		tur: "paket",
		minSinif: 8,
		maxSinif: 8,
		aciklama: "8. sınıf için LGS'nin bütün sayısal ve sözel dersleri.",
		dersler: [
			{ ders: "Matematik", haftalikSaat: 2 },
			{ ders: "Fen Bilimleri", haftalikSaat: 2 },
			{ ders: "Türkçe", haftalikSaat: 1 },
			{ ders: "İnkılap / İngilizce", haftalikSaat: 1 },
		],
		sureHafta: null,
		fiyat: 5400,
		eskiFiyat: 6000,
		minKisi: 5,
		maxKisi: 6,
		ozellikler: ORTAOKUL_PAKET_OZELLIK,
		etiket: "LGS 2027",
		oneCikan: true,
	},
	{
		ad: "Matematik + Fen (5–7. sınıf)",
		slug: "ortaokul-mat-fen",
		kademe: "ortaokul",
		sinav: "ortaokul",
		tur: "paket",
		minSinif: 5,
		maxSinif: 7,
		aciklama: "Okulda geride kalmamak ve LGS'ye erken temel atmak için.",
		dersler: [
			{ ders: "Matematik", haftalikSaat: 2 },
			{ ders: "Fen Bilimleri", haftalikSaat: 1 },
		],
		sureHafta: null,
		fiyat: 2700,
		eskiFiyat: 3000,
		minKisi: 5,
		maxKisi: 6,
		ozellikler: [GRUP, "Okul sınavlarına hazırlık"],
		etiket: null,
		oneCikan: false,
	},
	{
		ad: "Tek Ders (Ortaokul)",
		slug: "ortaokul-tek-ders",
		kademe: "ortaokul",
		sinav: "ortaokul",
		tur: "tek_ders",
		minSinif: 5,
		maxSinif: 8,
		aciklama: "Matematik, fen ya da Türkçe; haftada 1 saat.",
		dersler: [{ ders: "Seçtiğiniz ders", haftalikSaat: 1 }],
		sureHafta: null,
		fiyat: 1000,
		eskiFiyat: null,
		minKisi: 4,
		maxKisi: 6,
		ozellikler: [GRUP, "Dilediğiniz ay bırakabilirsiniz"],
		etiket: null,
		oneCikan: false,
	},
	{
		ad: "LGS Matematik Kampı",
		slug: "lgs-matematik-kampi",
		kademe: "ortaokul",
		sinav: "lgs",
		tur: "kamp",
		minSinif: 8,
		maxSinif: 8,
		aciklama: "4 haftada LGS matematiğinin en çok çıkan konuları.",
		dersler: [{ ders: "Matematik", haftalikSaat: 3 }],
		sureHafta: 4,
		fiyat: 3000,
		eskiFiyat: null,
		minKisi: 4,
		maxKisi: 6,
		ozellikler: KAMP_OZELLIK,
		etiket: null,
		oneCikan: false,
	},
];

/** Writes the default programs when there are none yet. Runs on every start; fills only once. */
export async function seedDefaultPrograms(strapi: Core.Strapi) {
	if ((await strapi.db.query(PROGRAM_UIDS.program).count()) > 0) return;
	// Document Service (not db.query): the weekly lessons are a component.
	const programs = strapi.documents(PROGRAM_UIDS.program);
	for (const [index, program] of DEFAULT_PROGRAMS.entries()) {
		await programs.create({
			data: {
				...program,
				ozellikler: program.ozellikler.join("\n"),
				sira: index + 1,
				aktif: true,
			},
		});
	}
	strapi.log.info(
		`📚 Program listesi boştu: ${DEFAULT_PROGRAMS.length} varsayılan program yazıldı (admin panelinden düzenlenebilir)`,
	);
}
