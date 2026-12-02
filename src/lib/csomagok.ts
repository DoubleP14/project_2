// src/lib/csomagok.ts
// Előre fizetett havi csomagok: minden fizetés ELOFIZETESI_IDOSZAK_NAP nap hozzáférést ad, automatikus megújítás nincs.
// A webhook (jóváírás) és a fizetési oldal (előnézet) is ezt a számítást használja, így a kettő mindig egyezik.

export const ELOFIZETESI_IDOSZAK_NAP = 30;
const NAP_MS = 24 * 60 * 60 * 1000;

export const FIZETOS_CSOMAGOK = {
    pro: { nev: 'Pro Analyst Csomag', ar: 2990 },
    enterprise: { nev: 'Enterprise Csomag', ar: 9990 }
} as const;

// A csomagok tartalma EGY helyen: a kezdőlap, a Beállítások és a fizetési oldal is ezt mutatja.
// Csak olyan korlát szerepelhet itt, amelyet a szerver ténylegesen ellenőriz.
export const CSOMAG_LISTA = [
    {
        tier: 'starter',
        nev: 'Starter',
        ar: 0,
        leiras: 'Ismerkedéshez és kisebb hírfigyeléshez.',
        funkciok: ['Legfeljebb 3 aktív RSS-forrás', 'AI-összefoglaló, hírérték és clickbait-jelzés', 'Riasztás e-mailben']
    },
    {
        tier: 'pro',
        nev: 'Pro Analyst',
        ar: FIZETOS_CSOMAGOK.pro.ar,
        leiras: 'Elemzőknek, akik sok forrást figyelnek.',
        funkciok: ['A Starter minden funkciója', 'Korlátlan RSS- és YouTube-forrás', 'Riasztás Discordon és Telegramon is']
    },
    {
        tier: 'enterprise',
        nev: 'Enterprise',
        ar: FIZETOS_CSOMAGOK.enterprise.ar,
        leiras: 'Cégeknek, akik az adatokkal tovább dolgoznak.',
        funkciok: ['A Pro Analyst minden funkciója', 'CSV-export a hírekről és elemzésekről', 'API-hozzáférés és PDF-export (tervezett)']
    }
] as const;

// Az új fiókok csomagja az adatbázisban "alap", a lejárt előfizetésé "starter": mindkettő az ingyenes Starter
export const megjelenitettCsomag = (tier: string | null | undefined) =>
    CSOMAG_LISTA.find((c) => c.tier === tier) ?? CSOMAG_LISTA[0];

export type FizetosCsomag = keyof typeof FIZETOS_CSOMAGOK;

export const fizetosCsomagE = (tier: string | null | undefined): tier is FizetosCsomag =>
    tier === 'pro' || tier === 'enterprise';

// Új lejárat egy fizetés után:
//  - ugyanaz a csomag és még aktív  -> a meglévő lejárathoz adódik a 30 nap (nem vész el egy nap sem)
//  - másik fizetős csomag és aktív  -> a hátralévő napok ÉRTÉKARÁNYOSAN átszámolódnak az új csomagra, + 30 nap
//  - nincs aktív fizetős csomag     -> mostantól 30 nap
export function ujLejaratSzamitasa(
    jelenlegiTier: string | null | undefined,
    jelenlegiLejarat: Date | null | undefined,
    ujTier: FizetosCsomag,
    most: Date = new Date()
): { lejarat: Date; jovairtNap: number } {
    let kezdet = most.getTime();
    let jovairtNap = 0;

    if (fizetosCsomagE(jelenlegiTier) && jelenlegiLejarat && jelenlegiLejarat.getTime() > kezdet) {
        const hatralevoMs = jelenlegiLejarat.getTime() - kezdet;
        const arany = FIZETOS_CSOMAGOK[jelenlegiTier].ar / FIZETOS_CSOMAGOK[ujTier].ar; // azonos csomagnál 1
        const jovairtMs = hatralevoMs * arany;
        kezdet += jovairtMs;
        jovairtNap = Math.floor(jovairtMs / NAP_MS);
    }

    return { lejarat: new Date(kezdet + ELOFIZETESI_IDOSZAK_NAP * NAP_MS), jovairtNap };
}

export const hatralevoNapok = (lejarat: Date | string | null | undefined, most: Date = new Date()) =>
    lejarat ? Math.max(0, Math.ceil((new Date(lejarat).getTime() - most.getTime()) / NAP_MS)) : 0;

// A CSV adatexport az Enterprise csomag része (az admin a rendszer ellenőrzéséhez szintén használhatja)
export const csvExportEngedelyezett = (user: { subscription_tier?: string | null; role?: string | null }) =>
    user.subscription_tier === 'enterprise' || user.role === 'admin';
