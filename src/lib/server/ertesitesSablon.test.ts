import { describe, expect, it } from 'vitest';
import { discordRiasztas, emailRiasztas, ertekelesSzoveg, kezbesitesiHiba, naploCim, telegramRiasztas, type RiasztasAdatok } from './ertesitesSablon';

const alap: RiasztasAdatok = {
    cim: 'Új gyár épül',
    cimke: 'Kulcsszó: gyár',
    ok: 'Figyelt kulcsszó: gyár',
    forras: 'Példa Hírportál',
    osszefoglalo: 'Rövid összefoglaló.',
    hangulat: 'POZITIV',
    pontszam: 72,
    url: 'https://example.org/cikk'
};

describe('mindhárom csatorna megírja a riasztás okát és a forrást', () => {
    const uzenetek = {
        email: emailRiasztas(alap).html,
        discord: JSON.stringify(discordRiasztas(alap)),
        telegram: telegramRiasztas(alap)
    };
    it.each(Object.entries(uzenetek))('%s', (_csatorna, uzenet) => {
        for (const reszlet of ['Miért kaptad?', alap.ok, 'Példa Hírportál', alap.cim, 'Rövid összefoglaló.', '72/100 (kiemelt)', 'hangulat: pozitív', 'https://example.org/cikk']) {
            expect(uzenet).toContain(reszlet);
        }
    });

    it('az e-mail tárgya a rövid megnevezéssel kezdődik, és egysoros', () => {
        expect(emailRiasztas({ ...alap, cim: 'Első\r\nBcc: x@example.org' }).subject).toBe('Kulcsszó: gyár – Első Bcc: x@example.org');
    });
});

describe('külső szöveg biztonságos beillesztése', () => {
    const rossz = { ...alap, cim: '<img src=x onerror=alert(1)>', forras: '<b>f</b>', ok: 'Figyelt kulcsszó: <i>', url: 'javascript:alert(1)' };

    it('az e-mailben és a Telegramon a HTML escape-elődik, a veszélyes link lecserélődik', () => {
        for (const uzenet of [emailRiasztas(rossz).html, telegramRiasztas(rossz)]) {
            expect(uzenet).not.toContain('<img');
            expect(uzenet).not.toContain('<b>f</b>');
            expect(uzenet).not.toContain('<i>');
            expect(uzenet).not.toContain('javascript:');
        }
    });

    it('a Discord-üzenet nem válthat ki megemlítést, és betartja a hosszkorlátot', () => {
        const uzenet = discordRiasztas({ ...rossz, cim: '@everyone '.repeat(100) });
        expect(uzenet.allowed_mentions.parse).toEqual([]);
        expect(uzenet.embeds[0].title.length).toBeLessThanOrEqual(256);
        expect(uzenet.embeds[0].url).toBe('https://newstrends.hu');
    });
});

describe('értékelés szövege', () => {
    it.each([
        [0, 'alacsony'],
        [30, 'alacsony'],
        [31, 'normál'],
        [70, 'normál'],
        [71, 'kiemelt']
    ])('%i pont: %s', (pontszam, szint) => {
        expect(ertekelesSzoveg({ ...alap, pontszam })).toContain(`${pontszam}/100 (${szint})`);
    });

    it('pontszám nélkül (tesztüzenet) nem ír 0 pontot', () => {
        expect(ertekelesSzoveg({ ...alap, pontszam: undefined, hangulat: undefined })).toBe('');
        expect(emailRiasztas({ ...alap, pontszam: undefined }).html).not.toContain('/100');
    });
});

it('a törölt hír riasztása nem látszik tesztüzenetnek a naplóban', () => {
    expect(naploCim('Cím', 'Figyelt kulcsszó: x')).toBe('Cím');
    expect(naploCim(null, 'Tesztüzenet: a Beállításokban kérted')).toBe('Tesztüzenet');
    expect(naploCim(null, 'Figyelt kulcsszó: x')).toContain('törlődött');
    expect(naploCim(null, null)).toContain('törlődött');
});

describe('a naplóban megjelenő hibaszöveg', () => {
    it('a régi, nyers szolgáltatói hibát és a szerver beállításneveit nem adja ki', () => {
        expect(kezbesitesiHiba('Hiba történt a küldéskor: Resend API hiba (403): admin@example.org')).toBe('A küldés nem sikerült.');
        expect(kezbesitesiHiba('Hiba: A TELEGRAM_BOT_TOKEN nincs beállítva a .env fájlban!')).toBe('A küldés nem sikerült.');
        expect(kezbesitesiHiba(null)).toBe('A küldés nem sikerült.');
    });

    it('a felhasználónak szóló okot megjeleníti', () => {
        expect(kezbesitesiHiba('Nincs megadva Discord webhook a Beállításokban.')).toBe('Nincs megadva Discord webhook a Beállításokban.');
    });
});
