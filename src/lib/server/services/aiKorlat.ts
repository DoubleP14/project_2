// Az AI-szolgáltatók 429-es (túl sok kérés) hibájának értelmezése.
// A percenkénti korlát fél-egy perc alatt feltöltődik, ezért érdemes megvárni. A napi keretnél vagy elfogyott
// egyenlegnél a várakozás nem segít: ilyenkor a futás leáll, és a cikkek a következő futásra maradnak.

// Legalább ennyit várunk: a szolgáltató által javasolt 1-2 másodperc alatt csak annyi token töltődne vissza,
// amennyi az aktuális kéréshez kell, és a következő kérés azonnal újra a korlátba ütközne
const MIN_VARAKOZAS_MS = 20_000;
// Ennél hosszabb várakozásra már nem percenkénti korlát utal
const MAX_VARAKOZAS_MS = 60_000;
// Egy kérésnél ennyiszer várunk legfeljebb, hogy a futás ne nyúljon át a következő órába
export const MAX_UJRAPROBALKOZAS = 2;

const TARTOS_KORLAT = /per day|\((TPD|RPD)\)|insufficient_quota|exceeded your current quota/i;

// Hány ezredmásodpercet érdemes várni az újrapróbálás előtt; null = nem érdemes várni
export function varakozasMs(hiba: unknown): number | null {
    const h = hiba as { status?: number; message?: string; code?: string; headers?: unknown } | null;
    if (h?.status !== 429) return null;
    const uzenet = `${h.message ?? ''} ${h.code ?? ''}`;
    if (TARTOS_KORLAT.test(uzenet)) return null;

    const fejlecek = h.headers as { get?: (nev: string) => string | null } & Record<string, string | undefined> | undefined;
    const fejlec = typeof fejlecek?.get === 'function' ? fejlecek.get('retry-after') : fejlecek?.['retry-after'];
    // Groq: "Please try again in 1m2.5s" vagy "in 3.63s" vagy "in 850ms"
    const szoveg = uzenet.match(/try again in (?:(\d+)m(?!s))?(?:([\d.]+)(ms|s))?/i);
    let ms: number | null = fejlec && Number.isFinite(Number(fejlec)) ? Number(fejlec) * 1000 : null;
    if (ms === null && szoveg && (szoveg[1] || szoveg[2])) {
        ms = Number(szoveg[1] ?? 0) * 60_000 + Number(szoveg[2] ?? 0) * (szoveg[3] === 'ms' ? 1 : 1000);
    }
    if (ms === null) return /per minute|\((TPM|RPM)\)/i.test(uzenet) ? MIN_VARAKOZAS_MS : null;
    return ms > MAX_VARAKOZAS_MS ? null : Math.max(ms + 1000, MIN_VARAKOZAS_MS);
}

// Lefuttatja a hívást, és percenkénti korlátnál várakozás után újrapróbálja
export async function percenkentiKorlattal<T>(hivas: () => Promise<T>): Promise<T> {
    for (let proba = 0; ; proba++) {
        try {
            return await hivas();
        } catch (hiba) {
            const ms = proba < MAX_UJRAPROBALKOZAS ? varakozasMs(hiba) : null;
            if (ms === null) throw hiba;
            console.warn(`[AI] Percenkénti korlát, várakozás ${Math.round(ms / 1000)} mp, majd újrapróbálás.`);
            await new Promise((r) => setTimeout(r, ms));
        }
    }
}
