// src/lib/server/modules/aiModule.ts
import type { Services } from '../index';
import { decrypt } from '../crypto';
import { KATEGORIA_SZOTAR, illeszkedoKategoria } from '$lib/kategoriak';
import { modellValasztas } from '$lib/aiModellek';
import { bombahirE, ELOSZURES_MODELL, kulcsszoTalalat, kulonbozoForrasokSzama, temakorRiasztasE } from '$lib/hirSzabalyok';
import { egyediSzempontokE } from '$lib/hirertekSzempontok';
import { createJevEloszuro } from '../services/jevService';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Egy futás alatt felhasználónként legfeljebb ennyi hír kerül elemzésre
const ELEMZESI_LIMIT = 10;

// Tokentakarékosság: az elemzéshez a cikk szövegéből legfeljebb ennyi karaktert küldünk
// (az RSS leírások jellemzően rövidebbek, de egyes portálok a teljes cikket beleteszik)
const MAX_SZOVEG_HOSSZ = 2500;

// Ennyi egymást követő hiba után leáll az adott felhasználó elemzése (pl. hibás kulcsnál felesleges tovább próbálkozni)
const MAX_EGYMAS_UTANI_HIBA = 3;

// Szünet a cikkek között az API sebességkorlátok kímélésére (sikeres hívás után hosszabb)
const SZUNET_SIKER_MS = 4000;
const SZUNET_HIBA_MS = 1000;

export type ElemzesStatisztika = { sikeres: number; hibas: number; kihagyva: boolean; eloszurt: number };

// A szolgáltatók kulcsainak jellemző előtagja – a leggyakoribb hiba, hogy a kulcs nem a kiválasztott szolgáltatóhoz tartozik
const KULCS_ELOTAGOK: Record<string, string[]> = {
    GROQ: ['gsk_'],
    OPENAI: ['sk-'],
    ANTHROPIC: ['sk-ant-'],
    GOOGLE: ['AIza']
};
const kulcsSzolgaltatoTipp = (provider: string, apiKey: string): string => {
    const elvart = KULCS_ELOTAGOK[provider];
    // Az Anthropic kulcs is "sk-"-val kezdődik, ezért az OpenAI-nál külön kizárjuk
    const illeszkedik = elvart?.some(e => apiKey.startsWith(e)) && !(provider === 'OPENAI' && apiKey.startsWith('sk-ant-'));
    if (!elvart || illeszkedik) return '';
    const valoszinu = Object.entries(KULCS_ELOTAGOK).find(([p, e]) => p !== provider && e.some(x => apiKey.startsWith(x)))?.[0];
    return valoszinu
        ? ` Tipp: a megadott kulcs ${valoszinu} kulcsnak tűnik, de a beállított szolgáltató ${provider}.`
        : ` Tipp: a kulcs formátuma nem jellemző a(z) ${provider} szolgáltatóra – ellenőrizd a Beállításokban.`;
};

export function createAiModule(services: Services) {
    return {
        ujHirekFeldolgozasa: async (userId: number): Promise<ElemzesStatisztika> => {
            const stat: ElemzesStatisztika = { sikeres: 0, hibas: 0, kihagyva: false, eloszurt: 0 };

            // --- 1. KULCS VISSZAFEJTÉSE (Szigorú BYOK: csak a felhasználó saját kulcsa használható) ---
            const user = await services.db.felhasznalok.findUnique({ where: { id: userId } });

            if (!user || !user.api_key) {
                console.log(`A(z) ${userId}. felhasználónak nincs saját AI API kulcsa. AI elemzés kihagyva.`);
                return { ...stat, kihagyva: true };
            }

            const apiKey = decrypt(user.api_key);
            if (!apiKey) {
                console.log(`A(z) ${userId}. felhasználó API kulcsa nem fejthető vissza. AI elemzés kihagyva.`);
                await services.db.rendszerNaplo.create({
                    data: { felhasznalo_id: userId, esemeny_tipus: 'AI_ERROR', leiras: 'Az AI API kulcs nem fejthető vissza (megváltozott az ENCRYPTION_KEY?) – a kulcsot újra meg kell adni a Beállításokban.' }
                });
                return { ...stat, kihagyva: true };
            }

            // 4 AI szolgáltató kezelése: a felhasználó egyedi modellje, vagy a szolgáltató alapértelmezettje
            const { szolgaltato: provider, modell: valasztottModell } = modellValasztas(user.ai_provider, user.ai_modell);

            // --- 2. ÚJ HÍREK LEKÉRÉSE ---
            const hirek = await services.hirRepo.getFeldolgozatlanHirek(ELEMZESI_LIMIT, userId);

            if (hirek.length === 0) return stat;
            console.log(`\n${hirek.length} db friss hír AI elemzése és klaszterezése indul... (Modell: ${valasztottModell})`);

            // --- 3. REFERENCIA HÍREK LEKÉRÉSE ---
            const tegnap = new Date(Date.now() - 12 * 60 * 60 * 1000);
            const frissKeszHirek = await services.db.hirek.findMany({
                where: { 
                    cluster_id: { not: null }, 
                    datum: { gte: tegnap }, 
                    archivalt: false,
                    forras: { felhasznalo_id: userId }
                }
            });

            // --- FELHASZNÁLÓI KULCSSZAVAK LEKÉRÉSE A RIASZTÁSHOZ ---
            const userKulcsszavak = await services.db.felhasznaloKulcsszavak.findMany({
                where: { felhasznalo_id: userId }
            });

            const figyeltKulcsszavak = userKulcsszavak.map((k: { kulcsszo: string }) => k.kulcsszo);

            // Gap analízis csak akkor értelmes, ha a felhasználónak van saját forrása
            const vanSajatForras = (await services.db.hirForrasok.count({
                where: { felhasznalo_id: userId, is_own_source: true }
            })) > 0;

            // Opcionális Jev előszűrő (a felhasználó saját kulcsával); hiba esetén az adott futásra kikapcsol
            // A Jev kérdése fixen üzleti szemléletű, ezért egyedi hírérték-szempontoknál szünetel: különben kiszűrné
            // azokat a cikkeket, amelyek a felhasználó nézőpontjából fontosak (pl. játékipari hírek)
            const jevKulcs = user.jev_api_key && !egyediSzempontokE(user.hirertek_szempontok) ? decrypt(user.jev_api_key) : '';
            let jevEloszuro = jevKulcs ? createJevEloszuro(jevKulcs) : null;

            // --- 4. FELDOLGOZÁS ---
            let egymasUtaniHibak = 0;
            let utolsoHibaUzenet = '';

            for (const [index, hir] of hirek.entries()) {
                let sikerult = false;
                try {
                    // --- 1. VÉDELMI VONAL (Race Condition ellen) ---
                    const marFeldolgozva = await services.db.aiElemzesek.findFirst({ where: { hir_id: hir.id } });
                    if (marFeldolgozva) {
                        console.log(`[Duplikáció Védelem] A '${hir.cim}' már kielemezve. Átugrás...`);
                        continue; 
                    }

                    console.log(`- Elemzés alatt: ${hir.cim}`);
                    const szoveg = (hir.tartalom || hir.cim).slice(0, MAX_SZOVEG_HOSSZ);

                    // ELŐSZŰRÉS: a nyilvánvalóan alacsony értékű cikkre nem hívunk LLM-et.
                    // Figyelt kulcsszót tartalmazó cikket sosem szűrünk ki, hogy ne maradjon el riasztás.
                    const kulcsszavasCikk = kulcsszoTalalat(hir.cim + ' ' + szoveg, figyeltKulcsszavak) !== null;
                    if (jevEloszuro && !kulcsszavasCikk) {
                        try {
                            const jev = await jevEloszuro(hir.cim, szoveg);
                            if (jev.szurendo) {
                                await services.hirRepo.saveAiElemzes(
                                    hir.id,
                                    'Az előszűrő alacsony hírértékűnek vagy clickbaitnek ítélte, ezért nem készült AI-összefoglaló.',
                                    'SEMLEGES',
                                    ELOSZURES_MODELL,
                                    jev.hirertek,
                                    jev.clickbait,
                                    []
                                );
                                stat.eloszurt++;
                                console.log(`  [Jev] Előszűrve (hírérték: ${jev.hirertek}, clickbait: ${jev.clickbait})`);
                                continue;
                            }
                        } catch (jevHiba) {
                            // A Jev hibája nem állítja meg az elemzést: a cikkek a szokásos módon az LLM-hez mennek
                            const uzenet = jevHiba instanceof Error ? jevHiba.message : String(jevHiba);
                            console.warn('[Jev] Az előszűrés hibára futott, ebben a futásban kikapcsolva:', uzenet);
                            await services.db.rendszerNaplo.create({
                                data: { felhasznalo_id: userId, esemeny_tipus: 'JEV_WARNING', leiras: `A Jev előszűrés hibára futott, a hírek szűrés nélkül mennek az AI elemzéshez. ${uzenet.substring(0, 200)}` }
                            });
                            jevEloszuro = null;
                        }
                    }
                    
                    // A) AI elemzés és B) klaszterezés
                    const aiEredmeny = await services.ai.hirElemzese(hir.cim, szoveg, provider, valasztottModell, apiKey, user.hirertek_szempontok);

                    // Sikertelen elemzést NEM mentünk el, így a hír a következő futáskor újra sorra kerül
                    if (aiEredmeny.hiba === 'QUOTA') {
                        console.warn('[AI] Kvóta kimerült, a ciklus leáll. A maradék hírek a következő futáskor kerülnek sorra.');
                        await services.db.rendszerNaplo.create({
                            data: { felhasznalo_id: userId, esemeny_tipus: 'AI_QUOTA', leiras: `Az AI szolgáltató kerete kimerült (${provider}), a maradék hírek a következő futáskor kerülnek sorra. ${aiEredmeny.hibaUzenet ?? ''}`.trim() }
                        });
                        break;
                    }
                    if (aiEredmeny.hiba) {
                        throw new Error(aiEredmeny.hibaUzenet || 'Az AI szolgáltató nem adott értékelhető választ.');
                    }

                    const clusterId = await services.ai.hírKlaszterezes(hir, frissKeszHirek, apiKey, provider, valasztottModell);

                    // C) Elemzés mentése és D) a hír klaszterhez kötése
                    await services.hirRepo.saveAiElemzes(
                        hir.id, 
                        aiEredmeny.osszefoglalo || "Nem sikerült összefoglalni.", 
                        aiEredmeny.hangulat || "SEMLEGES",
                        valasztottModell,
                        aiEredmeny.pontszam,
                        aiEredmeny.clickbait,
                        aiEredmeny.kulcsszavak
                    );

                    await services.db.hirek.update({
                        where: { id: hir.id },
                        data: { cluster_id: clusterId }
                    });

                    frissKeszHirek.push({ ...hir, cluster_id: clusterId } as any);

                    // --- E) PROFI ÉRTESÍTÉSI LOGIKA ---
                    let riasztasOka = "";
                    let riasztasCimke = ""; // rövid megnevezés az üzenet tárgyába

                    const klaszterCikkek = frissKeszHirek.filter((h: any) => h.cluster_id === clusterId);
                    // Bombahír: ugyanazt az eseményt legalább 3 KÜLÖNBÖZŐ forrás hozta le, és a hír jelentős is
                    const kulonbozoForrasok = kulonbozoForrasokSzama(klaszterCikkek.map((h: any) => h.forras_id));
                    if (bombahirE(kulonbozoForrasok, aiEredmeny.pontszam)) {
                        riasztasCimke = "Bombahír";
                        riasztasOka = `Bombahír: ${kulonbozoForrasok} különböző forrás is írt róla`;
                    }

                    if (!riasztasOka) {
                        const talalat = kulcsszoTalalat(hir.cim + " " + (aiEredmeny.osszefoglalo || ""), figyeltKulcsszavak);
                        if (talalat) {
                            riasztasCimke = `Kulcsszó: ${talalat}`;
                            riasztasOka = `Figyelt kulcsszó: ${talalat}`;
                        }
                    }

                    // Feliratkozott témakör: csak kiemelt hírértékű (71+) hírnél, hogy ne legyen spam
                    if (!riasztasOka && temakorRiasztasE(aiEredmeny.pontszam)) {
                        const katId = illeszkedoKategoria(aiEredmeny.kulcsszavak, user.feliratkozott_kategoriak);
                        if (katId) {
                            riasztasCimke = KATEGORIA_SZOTAR[katId].nev;
                            riasztasOka = `Kiemelt hír a figyelt témakörödben: ${KATEGORIA_SZOTAR[katId].nev}`;
                        }
                    }

                    if (!riasztasOka && vanSajatForras && hir.forras_id) {
                        const aktualisForras = await services.db.hirForrasok.findUnique({ where: { id: hir.forras_id } });
                        if (aktualisForras && !aktualisForras.is_own_source) {
                            const vanSajat = await services.db.hirek.findFirst({
                                where: { cluster_id: clusterId, forras: { is_own_source: true } }
                            });
                            if (!vanSajat) {
                                riasztasCimke = "Hiányzó hír";
                                riasztasOka = "Hiányzó hír: a saját forrásod még nem írt erről az eseményről";
                            }
                        }
                    }

                    // --- 2. VÉDELMI VONAL SPAM SZŰRŐ ---
                    let marKuldtunk = false;
                    if (riasztasOka !== "") {
                        const klaszterHirIdk = klaszterCikkek.map((h: any) => h.id);
                        const korabbiErtesites = await services.db.ertesitesek.findFirst({
                            where: {
                                felhasznalo_id: userId,
                                sikeres: true,
                                OR: [
                                    { hir_id: { in: klaszterHirIdk } }, 
                                    { hir: { cim: hir.cim } }          
                                ]
                            }
                        });

                        if (korabbiErtesites) {
                            marKuldtunk = true;
                            console.log(`[Spam Szűrő] Ehhez a témához (Klaszter: ${clusterId} vagy Cím) már küldtünk értesítést. Blokk.`);
                        }
                    }

                    if (riasztasOka !== "" && !marKuldtunk) {
                        console.log(`[Riasztás] Ok: ${riasztasOka} -> Értesítés küldése a kiválasztott csatornára...`);
                        const elkuldve = await services.notify.ertesitesKuldese(userId, hir.id, {
                            cim: hir.cim,
                            cimke: riasztasCimke,
                            ok: riasztasOka,
                            forras: hir.forras?.forras_nev,
                            osszefoglalo: aiEredmeny.osszefoglalo,
                            hangulat: aiEredmeny.hangulat,
                            url: hir.url,
                            pontszam: aiEredmeny.pontszam 
                        });

                        // A sikertelen küldés is naplózódik, de nem "elküldve" jelzéssel
                        await services.db.rendszerNaplo.create({
                            data: { 
                                felhasznalo_id: userId, 
                                esemeny_tipus: elkuldve ? 'NOTIFICATION_SENT' : 'NOTIFICATION_FAILED', 
                                leiras: `${elkuldve ? 'Riasztás elküldve' : 'A riasztás küldése nem sikerült'} (${riasztasOka}): ${hir.cim.substring(0, 50)}...` 
                            }
                        });
                    }
                    
                    sikerult = true;
                } catch (error) {
                    console.error(`Hiba a '${hir.cim}' hír elemzésekor:`, error);
                    utolsoHibaUzenet = error instanceof Error ? error.message : String(error);

                    // AI elemzési hiba – a pontos okkal, hogy az Admin felületen is látható legyen
                    await services.db.rendszerNaplo.create({
                        data: {
                            felhasznalo_id: userId,
                            esemeny_tipus: 'AI_ERROR',
                            leiras: `Hiba a hír AI elemzésekor („${hir.cim.substring(0, 40)}…”): ${utolsoHibaUzenet.substring(0, 200)}`
                        }
                    });
                }

                if (sikerult) {
                    stat.sikeres++;
                    egymasUtaniHibak = 0;
                } else {
                    stat.hibas++;
                    egymasUtaniHibak++;

                    // Több egymást követő hiba: valószínűleg rendszerszintű ok (rossz kulcs, kivezetett modell) – leállunk
                    if (egymasUtaniHibak >= MAX_EGYMAS_UTANI_HIBA) {
                        const tipp = kulcsSzolgaltatoTipp(provider, apiKey);
                        console.warn(`[AI] ${MAX_EGYMAS_UTANI_HIBA} egymás utáni hiba, a(z) ${userId}. felhasználó elemzése leáll.`);
                        await services.db.rendszerNaplo.create({
                            data: {
                                felhasznalo_id: userId,
                                esemeny_tipus: 'AI_ABORT',
                                leiras: `${MAX_EGYMAS_UTANI_HIBA} egymás utáni hiba miatt az elemzés leállt (${provider}, ${valasztottModell}). Utolsó hiba: ${utolsoHibaUzenet.substring(0, 150)}.${tipp}`
                            }
                        });
                        break;
                    }
                }

                // Szünet az API kvóták kímélése érdekében (az utolsó cikk után nem várunk)
                if (index < hirek.length - 1) {
                    await sleep(sikerult ? SZUNET_SIKER_MS : SZUNET_HIBA_MS);
                }
            }
            console.log(`AI elemzési ciklus befejeződött: ${stat.sikeres} sikeres, ${stat.hibas} hibás, ${stat.eloszurt} előszűrve.\n`);
            return stat;
        }
    };
}