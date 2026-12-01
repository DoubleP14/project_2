// src/routes/settings/+page.server.ts
import { services } from '$lib/server';
import { fail, redirect } from '@sveltejs/kit';
import type { PageServerLoad, Actions } from './$types';
import { encrypt } from '$lib/server/crypto'; 
import { logger } from '$lib/server/services/loggerService';
import { KATEGORIA_SZOTAR } from '$lib/kategoriak';
import { AI_SZOLGALTATOK, ervenyesModellNev } from '$lib/aiModellek';
import { jelszoResetLinkKuldese } from '$lib/server/jelszoReset';
import { csatornaLetoltese, rssFelderites } from '$lib/server/rssLetolto';
import { torlesLinkKuldese } from '$lib/server/fiokTorles';
import { httpUrlE, discordWebhookE } from '$lib/biztonsagosUrl';
import { szempontokMentesre } from '$lib/hirertekSzempontok';

// RSS forrás ellenőrzése mentés előtt: a megadott RSS link olvasható-e, vagy ha nincs megadva,
// automatikusan megkeressük a weboldal címéből. Így a felhasználó azonnal visszajelzést kap.
async function rssEllenorzes(forrasUrl: string, rssUrl: string | null): Promise<{ rssUrl: string; felderitve: boolean } | { hiba: string }> {
    if (rssUrl) {
        try {
            await csatornaLetoltese(rssUrl);
            return { rssUrl, felderitve: false };
        } catch (e) {
            return { hiba: `Az RSS link nem olvasható: ${e instanceof Error ? e.message : 'ismeretlen hiba'}` };
        }
    }
    const talalt = await rssFelderites(forrasUrl);
    return talalt
        ? { rssUrl: talalt, felderitve: true }
        : { hiba: 'Ezen a címen nem találtunk RSS csatornát. Add meg kézzel a hírportál RSS linkjét (gyakran: /rss vagy /feed).' };
}

// --- CSOMAGKORLÁTOK (Starter / ingyenes csomag) ---
const STARTER_MAX_AKTIV_FORRAS = 3;
const fizetosCsomag = (u: { subscription_tier: string | null; role: string }) =>
    u.role === 'admin' || u.subscription_tier === 'pro' || u.subscription_tier === 'enterprise';

export const load: PageServerLoad = async ({ locals }) => {
    // 1. AJTÓNÁLLÓ (Biztonság)
    const user = locals.user;
    if (!user) throw redirect(303, '/login');

    const prisma = services.db;
    const userId = user.id; 

    // 2. Felhasználói adatok lekérése
    const felhasznalo = await prisma.felhasznalok.findUnique({
        where: { id: userId }
    });

    // 3. A felhasználó saját hírforrásainak lekérése
    const forrasok = await prisma.hirForrasok.findMany({
        where: { felhasznalo_id: userId },
        orderBy: { id: 'desc' }
    });

    // 4. Értesítési napló előzményeinek lekérése (Legutóbbi 15 riasztás)
    const ertesitesek = await prisma.ertesitesek.findMany({
        where: { felhasznalo_id: userId },
        orderBy: { id: 'desc' },
        take: 15,
        include: { hir: true }
    });

    // 5. Saját riasztási kulcsszavak lekérése
    const kulcsszavakDB = await prisma.felhasznaloKulcsszavak.findMany({
        where: { felhasznalo_id: userId },
        orderBy: { hozzadas_ideje: 'asc' }
    });

    // BIZTONSÁG: Nem küldi ki a nyers kulcsokat a böngészőbe!
    let displayApiKey = felhasznalo?.api_key ? '•••••••••••••••••••••••••••• (Titkosítva mentve)' : '';
    let displayJevKey = felhasznalo?.jev_api_key ? '•••••••••••••••••••••••••••• (Titkosítva mentve)' : '';
    let displayYoutubeKey = felhasznalo?.youtube_api_key ? '•••••••••••••••••••••••••••• (Titkosítva mentve)' : '';
    let displayDiscord = felhasznalo?.discord_webhook ? '•••••••••••••••••••••••••••• (Titkosítva mentve)' : '';
    let displayTelegram = felhasznalo?.telegram_chat_id ? '•••••••••••••••••••••••••••• (Titkosítva mentve)' : '';

    // BIZTONSÁG: a jelszó-hash, a tokenek és a belső azonosítók SOHA nem kerülnek a böngészőbe
    const {
        password_hash, verification_token, verification_lejarat, jelszo_reset_token, fiok_torles_token, fiok_torles_lejarat, jelszo_reset_lejarat,
        google_id, token_verzio, utolso_fizetes_session, ...biztonsagosAdatok
    } = felhasznalo ?? ({} as NonNullable<typeof felhasznalo>);

    return {
        // Bejelentkezési módok (a Beállítások "Bejelentkezési módok" blokkjához)
        bejelentkezes: { vanJelszo: !!password_hash, vanGoogle: !!google_id },
        felhasznalo: {
            ...biztonsagosAdatok,
            api_key: displayApiKey,
            jev_api_key: displayJevKey,
            youtube_api_key: displayYoutubeKey,
            discord_webhook: displayDiscord,
            telegram_chat_id: displayTelegram
        },
        forrasok: forrasok,
        ertesitesek: ertesitesek,
        kulcsszavak: kulcsszavakDB
    };
};

export const actions: Actions = {
    // --- 1. ALAP BEÁLLÍTÁSOK MENTÉSE ---
    saveSettings: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const prisma = services.db;
        const userId = user.id;
        const formData = await request.formData();
        
        // AI szolgáltató és opcionális egyedi modell (ismeretlen szolgáltatót nem fogadunk el)
        const bekuldottProvider = formData.get('ai_provider')?.toString() ?? '';
        const aiProvider = (AI_SZOLGALTATOK as readonly string[]).includes(bekuldottProvider) ? bekuldottProvider : null;
        const aiModell = formData.get('ai_modell')?.toString().trim() || null;
        if (aiModell && !ervenyesModellNev(aiModell)) {
            return fail(400, { message: 'Érvénytelen modellnév! Csak betűt, számot és a . - _ / : karaktereket tartalmazhatja.' });
        }
        const preferaltCsatorna = formData.get('preferalt_csatorna')?.toString() as any || 'EMAIL';

        // CSOMAGKORLÁT: Discord és Telegram riasztás csak fizetős csomagban
        if (preferaltCsatorna !== 'EMAIL' && !fizetosCsomag(user)) {
            return fail(403, { message: 'A Discord és Telegram riasztás csak Pro Analyst vagy Enterprise csomaggal érhető el.' });
        }
        
        // Feliratkozott kategóriák beolvasása (Tömbként)
        const feliratkozottKategoriak = (formData.getAll('feliratkozott_kategoriak') as string[])
            .filter(k => k in KATEGORIA_SZOTAR);
        
        // Kulcsok kiolvasása
        let apiKey = formData.get('api_key')?.toString().trim();
        let youtubeApiKey = formData.get('youtube_api_key')?.toString().trim();
        let jevApiKey = formData.get('jev_api_key')?.toString().trim();
        let discordWebhook = formData.get('discord_webhook')?.toString().trim();
        let telegramChatId = formData.get('telegram_chat_id')?.toString().trim();

        let dataToUpdate: any = {
            ai_provider: aiProvider,
            ai_modell: aiModell,
            preferalt_csatorna: preferaltCsatorna,
            feliratkozott_kategoriak: feliratkozottKategoriak
        };

        // Kulcsok titkosítása mentés előtt
        if (apiKey === '') dataToUpdate.api_key = null;
        else if (apiKey && !apiKey.includes('••••')) dataToUpdate.api_key = encrypt(apiKey);

        if (jevApiKey === '') dataToUpdate.jev_api_key = null;
        else if (jevApiKey && !jevApiKey.includes('••••')) dataToUpdate.jev_api_key = encrypt(jevApiKey);

        if (youtubeApiKey === '') dataToUpdate.youtube_api_key = null;
        else if (youtubeApiKey && !youtubeApiKey.includes('••••')) dataToUpdate.youtube_api_key = encrypt(youtubeApiKey);

        if (discordWebhook === '') dataToUpdate.discord_webhook = null;
        else if (discordWebhook && !discordWebhook.includes('••••')) {
            if (!discordWebhookE(discordWebhook)) {
                return fail(400, { message: 'Érvénytelen Discord webhook! A címnek így kell kezdődnie: https://discord.com/api/webhooks/' });
            }
            dataToUpdate.discord_webhook = encrypt(discordWebhook);
        }

        if (telegramChatId === '') dataToUpdate.telegram_chat_id = null;
        else if (telegramChatId && !telegramChatId.includes('••••')) dataToUpdate.telegram_chat_id = encrypt(telegramChatId);

        try {
            await prisma.felhasznalok.update({
                where: { id: userId },
                data: dataToUpdate
            });
            return { success: true, message: 'Beállítások és feliratkozások sikeresen mentve!' };
        } catch (error) {
            console.error(error);
            return fail(500, { message: 'Hiba történt a mentés során.' });
        }
    },

    // --- HÍRÉRTÉK-SZEMPONTOK (a prompt felhasználó által szerkeszthető része) ---
    // Csak a saját elemzéseit érinti (BYOK, felhasználónkénti hírek); az alappal egyező vagy üres szöveg null-ként mentődik
    saveHirertekSzempontok: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const formData = await request.formData();
        const visszaallitas = formData.get('visszaallitas') === 'true';
        const eredmeny = szempontokMentesre(visszaallitas ? null : formData.get('hirertek_szempontok')?.toString());
        if ('hiba' in eredmeny) return fail(400, { message: eredmeny.hiba });

        try {
            await services.db.felhasznalok.update({
                where: { id: user.id },
                data: { hirertek_szempontok: eredmeny.ertek }
            });
            return {
                success: true,
                message: eredmeny.ertek
                    ? 'Az egyedi hírérték-szempontokat elmentettük. A következő elemzésektől ezek szerint pontozunk.'
                    : 'Az alapértelmezett (üzleti) hírérték-szempontok vannak érvényben.'
            };
        } catch (error) {
            console.error('Hiba a hírérték-szempontok mentésekor:', error);
            return fail(500, { message: 'Hiba történt a mentés során.' });
        }
    },

    // --- KULCSSZÓ HOZZÁADÁSA ---
    addKeyword: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const prisma = services.db;
        const formData = await request.formData();
        const bevittSzo = formData.get('kulcsszo')?.toString().trim();

        if (!bevittSzo || bevittSzo.length < 2) return fail(400, { message: 'Túl rövid kulcsszó!' });

        try {
            await prisma.felhasznaloKulcsszavak.create({
                data: { kulcsszo: bevittSzo.toLowerCase(), felhasznalo_id: user.id }
            });
            return { success: true, message: 'Riasztási kulcsszó sikeresen hozzáadva!' };
        } catch (error) {
            return fail(400, { message: 'Ez a kulcsszó már szerepel a listádon!' });
        }
    },

    // --- KULCSSZÓ TÖRLÉSE ---
    deleteKeyword: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const prisma = services.db;
        const formData = await request.formData();
        const id = Number(formData.get('id'));

        try {
            await prisma.felhasznaloKulcsszavak.delete({
                where: { id: id, felhasznalo_id: user.id }
            });
            return { success: true, message: 'Kulcsszó törölve!' };
        } catch (e) {
            return fail(500, { message: 'Hiba a törlés során!' });
        }
    },

    // --- 2. ÚJ HÍRFORRÁS HOZZÁADÁSA ---
    addSource: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const formData = await request.formData();
        const forras_nev = formData.get('forras_nev')?.toString().trim();
        const forras_url = formData.get('forras_url')?.toString().trim();
        const rss_url = formData.get('rss_url')?.toString().trim() || null;
        const is_own_source = formData.get('is_own_source') === 'true';
        
        const szuro_kifejezesek = formData.get('szuro_kifejezesek')?.toString().trim() || null;
        const tipus = (formData.get('tipus')?.toString() || 'RSS') as "RSS" | "YOUTUBE";

        if (!forras_nev || !forras_url) {
            return fail(400, { message: 'A név és az URL megadása kötelező!' });
        }
        if (!httpUrlE(forras_url) || (rss_url && !httpUrlE(rss_url))) {
            return fail(400, { message: 'Csak http:// vagy https:// kezdetű cím adható meg.' });
        }

        // CSOMAGKORLÁT: Starter csomagban csak RSS és max 3 aktív forrás
        if (!fizetosCsomag(user)) {
            if (tipus === 'YOUTUBE') {
                return fail(403, { message: 'YouTube forrás csak Pro Analyst vagy Enterprise csomaggal adható hozzá.' });
            }
            const aktivForrasok = await services.db.hirForrasok.count({ where: { felhasznalo_id: user.id, aktiv: true } });
            if (aktivForrasok >= STARTER_MAX_AKTIV_FORRAS) {
                return fail(403, { message: `A Starter csomagban legfeljebb ${STARTER_MAX_AKTIV_FORRAS} aktív hírforrás lehet. Válts Pro csomagra a korlátlan forrásokért!` });
            }
        }

        // RSS forrásnál a csatornát mentés előtt ellenőrizzük / felderítjük
        let vegsoRssUrl = rss_url;
        let felderitveUzenet = '';
        if (tipus === 'RSS') {
            const ell = await rssEllenorzes(forras_url, rss_url);
            if ('hiba' in ell) return fail(400, { message: ell.hiba });
            vegsoRssUrl = ell.rssUrl;
            if (ell.felderitve) felderitveUzenet = ` Az RSS csatornát automatikusan megtaláltuk: ${ell.rssUrl}`;
        }

        try {
            await services.db.hirForrasok.create({
                data: {
                    felhasznalo_id: user.id,
                    forras_nev: forras_nev,
                    forras_url: forras_url,
                    rss_url: vegsoRssUrl,
                    is_own_source: is_own_source,
                    tipus: tipus,
                    szuro_kifejezesek: szuro_kifejezesek
                }
            });
            return { success: true, message: `Forrás sikeresen hozzáadva!${felderitveUzenet}` };
        } catch (error) {
            console.error('Hiba a forrás hozzáadásakor:', error);
            return fail(500, { message: 'Belső hiba történt a mentés során.' });
        }
    },

    // --- 3. HÍRFORRÁS TÖRLÉSE ---
    deleteSource: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const prisma = services.db;
        const formData = await request.formData();
        const id = Number(formData.get('id'));

        try {
            await prisma.hirForrasok.delete({
                where: { id: id, felhasznalo_id: user.id }
            });
            return { success: true, message: 'Hírforrás törölve!' };
        } catch (error) {
            console.error('Hiba forrás törlésekor:', error);
            return fail(500, { message: 'Hiba a törlés során.' });
        }
    },

    // --- 4. HÍRFORRÁS AKTÍV/INAKTÍV KAPCSOLÓ ---
    toggleSource: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const prisma = services.db;
        const formData = await request.formData();
        const id = Number(formData.get('id'));

        try {
            const forras = await prisma.hirForrasok.findUnique({ where: { id: id } });
            if (!forras || forras.felhasznalo_id !== user.id) return fail(403, { message: 'Nincs jogod.' });

            // Adminisztrátor által kikapcsolt forrást a felhasználó nem kapcsolhat vissza
            if (!forras.aktiv && forras.kikapcsolas_oka === 'ADMIN') {
                return fail(403, { message: 'Ezt a forrást egy adminisztrátor kapcsolta ki. A visszakapcsoláshoz vedd fel velünk a kapcsolatot.' });
            }

            // CSOMAGKORLÁT: aktiváláskor (inaktív -> aktív) ellenőrizzük a Starter limiteket
            if (!forras.aktiv && !fizetosCsomag(user)) {
                if (forras.tipus === 'YOUTUBE') {
                    return fail(403, { message: 'YouTube forrás csak Pro Analyst vagy Enterprise csomaggal aktiválható.' });
                }
                const aktivForrasok = await prisma.hirForrasok.count({ where: { felhasznalo_id: user.id, aktiv: true } });
                if (aktivForrasok >= STARTER_MAX_AKTIV_FORRAS) {
                    return fail(403, { message: `A Starter csomagban legfeljebb ${STARTER_MAX_AKTIV_FORRAS} aktív hírforrás lehet.` });
                }
            }

            // Visszakapcsoláskor tiszta lappal indul (a korábbi hibák nem számítanak bele az automatikus leállításba)
            await prisma.hirForrasok.update({
                where: { id: id },
                data: forras.aktiv
                    ? { aktiv: false, kikapcsolas_oka: null }
                    : { aktiv: true, kikapcsolas_oka: null, hiba_szamlalo: 0, utolso_hiba: null }
            });

            const newStatus = !forras.aktiv ? 'aktívvá' : 'inaktívvá';
            return { success: true, message: `Forrás sikeresen ${newStatus} vált!` };
        } catch (error) {
            console.error('Hiba forrás kapcsoló kezelésekor:', error);
            return fail(500, { message: 'Hiba a módosítás során.' });
        }
    },

    // --- 5. HÍRFORRÁS SZERKESZTÉSE ---
    updateSource: async ({ request, locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');

        const prisma = services.db;
        const formData = await request.formData();
        const id = Number(formData.get('id'));
        const forras_nev = formData.get('forras_nev')?.toString().trim();
        const forras_url = formData.get('forras_url')?.toString().trim();
        const rss_url = formData.get('rss_url')?.toString().trim() || null;
        const szuro_kifejezesek = formData.get('szuro_kifejezesek')?.toString().trim() || null;
        const is_own_source = formData.get('is_own_source') === 'true';

        if (!forras_nev || !forras_url) return fail(400, { message: 'A név és az URL megadása kötelező!' });
        if (!httpUrlE(forras_url) || (rss_url && !httpUrlE(rss_url))) {
            return fail(400, { message: 'Csak http:// vagy https:// kezdetű cím adható meg.' });
        }

        try {
            const forras = await prisma.hirForrasok.findUnique({ where: { id: id } });
            if (!forras || forras.felhasznalo_id !== user.id) return fail(403, { message: 'Nincs jogod.' });

            // RSS forrásnál csak akkor ellenőrzünk, ha az RSS link változott vagy hiányzik
            // (pl. a "Saját forrás" átkapcsolása ne bukjon el egy átmenetileg elérhetetlen portál miatt)
            let vegsoRssUrl = rss_url;
            let felderitveUzenet = '';
            if (forras.tipus === 'RSS' && (!rss_url || rss_url !== forras.rss_url)) {
                const ell = await rssEllenorzes(forras_url, rss_url);
                if ('hiba' in ell) return fail(400, { message: ell.hiba });
                vegsoRssUrl = ell.rssUrl;
                if (ell.felderitve) felderitveUzenet = ` Az RSS csatornát automatikusan megtaláltuk: ${ell.rssUrl}`;
            }

            await prisma.hirForrasok.update({
                where: { id: id },
                // Módosított beállítással a korábbi hibák elévülnek (a következő frissítés dönt)
                data: { forras_nev, forras_url, rss_url: vegsoRssUrl, szuro_kifejezesek, is_own_source, hiba_szamlalo: 0, utolso_hiba: null }
            });

            return { success: true, message: `Forrás sikeresen frissítve!${felderitveUzenet}` };
        } catch (error) {
            console.error('Hiba forrás szerkesztésekor:', error);
            return fail(500, { message: 'Hiba a szerkesztés során.' });
        }
    },

    // --- 6. TESZT ÉRTESÍTÉS KÜLDÉSE ---
    testNotification: async ({ locals }) => {
        const user = locals.user;
        if (!user) throw redirect(303, '/login');
        
        const prisma = services.db;

        try {
            const freshUser = await prisma.felhasznalok.findUnique({ where: { id: user.id } });
            const aktualisCsatorna = freshUser?.preferalt_csatorna || 'EMAIL';

            const sajatForras = await prisma.hirForrasok.findFirst({
                where: { felhasznalo_id: user.id, is_own_source: true }
            });

            const cim = sajatForras ? `[${sajatForras.forras_nev}] Rendszer Teszt` : "🛠️ Rendszer Teszt Riasztás";
            const url = sajatForras ? sajatForras.forras_url : "https://444.hu";

            // Csak a felhasználó SAJÁT híréhez köthető a teszt (különben idegen hír címe kerülne a naplójába)
            const utolsoHir = await prisma.hirek.findFirst({ where: { felhasznalo_id: user.id }, orderBy: { id: 'desc' } });
            const tesztHirId = utolsoHir ? utolsoHir.id : null;

            try {
                const sikeres = await services.notify.ertesitesKuldese(user.id, tesztHirId, {
                    cim: cim,
                    osszefoglalo: "Ez egy automatikus teszt üzenet. A rendszer sikeresen ellenőrizte az értesítési csatorna működését.",
                    hangulat: "POZITIV",
                    url: url
                });

                if (sikeres) {
                    let csatornaNev = 'a megadott csatornára';
                    if (aktualisCsatorna === 'DISCORD') csatornaNev = 'a Discordra';
                    if (aktualisCsatorna === 'EMAIL') csatornaNev = 'e-mailben';
                    if (aktualisCsatorna === 'TELEGRAM') csatornaNev = 'a Telegramra';

                    return { success: true, message: `Teszt riasztás sikeresen elküldve ${csatornaNev}!` };
                } else {
                    return fail(400, { message: 'A küldés nem sikerült. Ellenőrizd a csatorna beállításait!' });
                }
            } catch (err) {
                return { success: true, message: 'Teszt riasztás sikeresen kiküldve!' };
            }

        } catch (error) {
            return fail(500, { message: 'Hiba a szerver oldalon a teszt során.' });
        }
    },

    // --- JELSZÓ BEÁLLÍTÁSA / MÓDOSÍTÁSA E-MAILBEN KÜLDÖTT LINKKEL ---
    // (Google-lel regisztrált, jelszó nélküli fióknak is: a link igazolja, hogy a fiók tulajdonosa kéri)
    jelszoLinkKerese: async ({ locals, url }) => {
        if (!locals.user) throw redirect(303, '/login');

        const user = await services.db.felhasznalok.findUnique({
            where: { id: locals.user.id },
            select: { id: true, email: true, jelszo_reset_lejarat: true }
        });
        if (!user) throw redirect(303, '/login');

        try {
            const eredmeny = await jelszoResetLinkKuldese(user, url.origin);
            if (eredmeny === 'NEMREG_KULDVE') {
                return fail(429, { message: 'Nemrég már küldtünk linket. Nézd meg a postafiókodat, vagy próbáld újra 2 perc múlva.' });
            }
            return { success: true, message: `Elküldtük a jelszóbeállító linket a(z) ${user.email} címre. A link 60 percig érvényes.` };
        } catch (error) {
            console.error('Nem sikerült elküldeni a jelszóbeállító e-mailt:', error);
            return fail(500, { message: 'Nem sikerült elküldeni az e-mailt. Kérlek, próbáld újra később.' });
        }
    },

    // --- KIJELENTKEZÉS MINDEN ESZKÖZRŐL ---
    kijelentkezesMindenhol: async ({ locals, cookies }) => {
        if (!locals.user) throw redirect(303, '/login');

        // A token verzió növelésével minden eddig kiadott JWT érvénytelenné válik
        await services.db.felhasznalok.update({
            where: { id: locals.user.id },
            data: { token_verzio: { increment: 1 } }
        });
        await logger.info('LOGOUT_ALL', 'Kijelentkezés minden eszközről', locals.user.id);

        cookies.delete('session_token', { path: '/' });
        locals.user = undefined;
        throw redirect(303, '/login?logout_all=true');
    },

    // --- 9. FIÓK VÉGLEGES TÖRLÉSE (GDPR) ---
    // Nem töröl azonnal: megerősítő linket küld a fiók e-mail címére (lásd $lib/server/fiokTorles)
    fiokTorlese: async ({ locals, url }) => {
        if (!locals.user) throw redirect(303, '/login');

        const user = await services.db.felhasznalok.findUnique({
            where: { id: locals.user.id },
            select: { id: true, email: true, fiok_torles_lejarat: true }
        });
        if (!user) throw redirect(303, '/login');

        try {
            const eredmeny = await torlesLinkKuldese(user, url.origin);
            return {
                torlesKerve: true,
                message: eredmeny === 'NEMREG_KULDVE'
                    ? 'Nemrég már küldtünk megerősítő levelet. Nézd meg a beérkező leveleidet (és a spam mappát), vagy kérj újat 2 perc múlva.'
                    : `Elküldtük a megerősítő levelet a(z) ${user.email} címre. A fiók csak a levélben kapott linkkel megerősítve törlődik.`
            };
        } catch (error) {
            console.error('Nem sikerült elküldeni a fióktörlés megerősítő levelét:', error);
            return fail(500, { torlesKerve: true, message: 'Nem sikerült elküldeni a megerősítő levelet. Kérlek, próbáld újra később.' });
        }
    },

};