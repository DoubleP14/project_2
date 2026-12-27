// A riasztások szövege a három csatornára. Tiszta függvények (nincs adatbázis és hálózat), így önállóan tesztelhetők.
// Mindhárom üzenet ugyanazt tartalmazza, ugyanabban a sorrendben: miért jött, mi a hír, honnan származik, mennyire fontos.
import { biztonsagosHref } from '$lib/biztonsagosUrl';

export type RiasztasAdatok = {
    cim: string;
    // Rövid megnevezés a tárgyba (pl. "Bombahír"), és a teljes indoklás (pl. "Bombahír: 3 különböző forrás is írt róla")
    cimke: string;
    ok: string;
    forras?: string | null;
    osszefoglalo?: string | null;
    hangulat?: string | null;
    pontszam?: number | null;
    url?: string | null;
};

// HTML escape: a hírek címe, forrása és összefoglalója külső forrásból jön
export const escapeHtml = (szoveg: unknown): string =>
    String(szoveg ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const HANGULAT_NEVEK: Record<string, string> = { POZITIV: 'pozitív', NEGATIV: 'negatív', SEMLEGES: 'semleges' };

const cikkLink = (url?: string | null) => (biztonsagosHref(url) === '#' ? 'https://newstrends.hu' : (url as string));

const osszefoglaloSzoveg = (a: RiasztasAdatok) => a.osszefoglalo || 'Nincs elérhető összefoglaló.';

// Pl. "Hírérték: 85/100 (kiemelt), hangulat: negatív". Pontszám nélkül (pl. tesztüzenet) csak a hangulat marad.
export function ertekelesSzoveg(a: RiasztasAdatok): string {
    const reszek: string[] = [];
    if (typeof a.pontszam === 'number') {
        const szint = a.pontszam <= 30 ? 'alacsony' : a.pontszam <= 70 ? 'normál' : 'kiemelt';
        reszek.push(`hírérték: ${a.pontszam}/100 (${szint})`);
    }
    const hangulat = HANGULAT_NEVEK[a.hangulat ?? ''];
    if (hangulat) reszek.push(`hangulat: ${hangulat}`);
    const szoveg = reszek.join(', ');
    return szoveg.charAt(0).toUpperCase() + szoveg.slice(1);
}

export function emailRiasztas(a: RiasztasAdatok): { subject: string; html: string } {
    const url = escapeHtml(cikkLink(a.url));
    const ertekeles = ertekelesSzoveg(a);
    return {
        // A tárgy egysoros: a külső forrásból jövő sortöréseket szóközre cseréljük
        subject: `${a.cimke} – ${a.cim}`.replace(/\s+/g, ' ').trim(),
        html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #334155; line-height: 1.6;">
                <p style="font-size: 18px; font-weight: 800; color: #0f172a; margin: 0 0 20px 0;">News <span style="color: #2563eb;">Trends</span></p>
                <p style="background: #eff6ff; border-radius: 6px; color: #1e3a8a; padding: 12px 16px; margin: 0 0 24px 0;">
                    <strong>Miért kaptad?</strong><br/>${escapeHtml(a.ok)}
                </p>
                <h2 style="color: #0f172a; font-size: 20px; line-height: 1.35; margin: 0 0 4px 0;">${escapeHtml(a.cim)}</h2>
                ${a.forras ? `<p style="color: #64748b; font-size: 14px; margin: 0 0 16px 0;">Forrás: ${escapeHtml(a.forras)}</p>` : ''}
                <p style="margin: 0 0 16px 0;">${escapeHtml(osszefoglaloSzoveg(a))}</p>
                ${ertekeles ? `<p style="color: #64748b; font-size: 14px; margin: 0 0 24px 0;">${escapeHtml(ertekeles)}</p>` : ''}
                <a href="${url}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">Cikk megnyitása</a>
                <p style="border-top: 1px solid #e2e8f0; color: #64748b; font-size: 12px; margin-top: 32px; padding-top: 16px;">
                    Az összefoglalót és az értékelést mesterséges intelligencia készítette. A riasztásaidat a
                    <a href="https://newstrends.hu/settings" style="color: #2563eb;">Beállításokban</a> módosíthatod.
                </p>
            </div>
        `
    };
}

const DISCORD_SZINEK: Record<string, number> = { POZITIV: 0x16a34a, NEGATIV: 0xdc2626 };

// A Discord hosszkorlátjai: cím 256, mezőérték 1024, leírás 4096 karakter (túllépésnél az egész üzenetet elutasítja)
export function discordRiasztas(a: RiasztasAdatok) {
    const mezok = [{ name: 'Miért kaptad?', value: a.ok.slice(0, 1024) }];
    if (a.forras) mezok.push({ name: 'Forrás', value: a.forras.slice(0, 1024) });
    const ertekeles = ertekelesSzoveg(a);
    if (ertekeles) mezok.push({ name: 'Értékelés', value: ertekeles });
    return {
        // A külső forrásból jövő szöveg ne tudjon megemlítést (@everyone) kiváltani a csatornán
        allowed_mentions: { parse: [] as string[] },
        embeds: [
            {
                title: a.cim.slice(0, 256),
                description: osszefoglaloSzoveg(a).slice(0, 4096),
                url: cikkLink(a.url),
                color: DISCORD_SZINEK[a.hangulat ?? ''] ?? 0x2563eb,
                fields: mezok,
                footer: { text: 'News Trends' },
                timestamp: new Date().toISOString()
            }
        ]
    };
}

// HTML mód + escape: a Markdown mód a címekben lévő _ * [ karaktereken elhasalna (400-as hiba)
export function telegramRiasztas(a: RiasztasAdatok): string {
    const ertekeles = ertekelesSzoveg(a);
    return [
        `<b>${escapeHtml(a.cim)}</b>${a.forras ? `\nForrás: ${escapeHtml(a.forras)}` : ''}`,
        `<b>Miért kaptad?</b>\n${escapeHtml(a.ok)}`,
        escapeHtml(osszefoglaloSzoveg(a)),
        ertekeles ? escapeHtml(ertekeles) : '',
        `<a href="${escapeHtml(cikkLink(a.url))}">Cikk megnyitása</a>`
    ]
        .filter(Boolean)
        .join('\n\n');
}

// A napló sorának címe. A riasztás túléli a hírt: 7 nap után a hír törlődik, a naplóbejegyzés megmarad,
// ezért a hír hiánya önmagában nem jelent tesztüzenetet.
export function naploCim(hirCim: string | null | undefined, ok: string | null | undefined): string {
    if (hirCim) return hirCim;
    return ok?.startsWith('Tesztüzenet') ? 'Tesztüzenet' : 'A hír már törlődött (7 napig őrizzük meg)';
}

// A naplóban tárolt hibaszöveg felhasználónak megjeleníthető változata. A régebbi bejegyzésekben a szolgáltató
// nyers hibaüzenete is benne van (ez belső adatot, pl. e-mail címet tartalmazhat), ezért azt nem adjuk ki.
export function kezbesitesiHiba(uzenet: string | null | undefined): string {
    if (!uzenet || uzenet.startsWith('Hiba történt a küldéskor') || /_(API_KEY|TOKEN|PASS)|\.env/.test(uzenet)) {
        return 'A küldés nem sikerült.';
    }
    return uzenet.replace(/^Hiba: /, '');
}
