// A Beállítások titkos mezői: mi jut a böngészőbe, és mi történik üres, új, törölt vagy hibás értéknél.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
    felhasznalok: { findUnique: vi.fn(), update: vi.fn() },
    hirForrasok: { findMany: vi.fn().mockResolvedValue([]) },
    ertesitesek: { findMany: vi.fn().mockResolvedValue([]) },
    felhasznaloKulcsszavak: { findMany: vi.fn().mockResolvedValue([]) }
}));
const ertesitesKuldese = vi.hoisted(() => vi.fn());
vi.mock('$lib/server', () => ({ services: { db, notify: { ertesitesKuldese } } }));
vi.mock('$lib/server/crypto', () => ({ encrypt: (s: string) => `titkos(${s})` }));
vi.mock('$lib/server/services/loggerService', () => ({ logger: { info: vi.fn() } }));
vi.mock('$lib/server/jelszoReset', () => ({ jelszoResetLinkKuldese: vi.fn() }));
vi.mock('$lib/server/fiokTorles', () => ({ torlesLinkKuldese: vi.fn() }));
vi.mock('$lib/server/rssLetolto', () => ({ csatornaLetoltese: vi.fn(), rssFelderites: vi.fn() }));

import { actions, load } from './+page.server';

const locals = { user: { id: 1, role: 'user', subscription_tier: 'alap' } };
const mentes = (mezok: Record<string, string>) => {
    const form = new FormData();
    for (const [nev, ertek] of Object.entries({ ai_provider: 'GROQ', preferalt_csatorna: 'EMAIL', ...mezok })) form.set(nev, ertek);
    return actions.saveSettings({ locals, request: new Request('http://localhost', { method: 'POST', body: form }) } as never) as Promise<any>;
};
const mentett = () => db.felhasznalok.update.mock.calls[0][0].data;

beforeEach(() => {
    db.felhasznalok.update.mockReset().mockResolvedValue({});
    db.felhasznalok.findUnique.mockReset();
    ertesitesKuldese.mockReset();
});

describe('titkos mezők mentése', () => {
    it('üresen hagyva a mentett kulcs érintetlen marad', async () => {
        await mentes({ api_key: '', jev_api_key: '  ' });
        expect(mentett()).not.toHaveProperty('api_key');
        expect(mentett()).not.toHaveProperty('jev_api_key');
    });

    it('az új értéket titkosítva menti', async () => {
        await mentes({ api_key: ' uj-kulcs ' });
        expect(mentett().api_key).toBe('titkos(uj-kulcs)');
    });

    it('csak külön jelzésre töröl', async () => {
        await mentes({ torles_api_key: 'true' });
        expect(mentett().api_key).toBeNull();
        expect(mentett()).not.toHaveProperty('discord_webhook');
    });

    it('kitakaró pontokat tartalmazó értéknél hibát jelez, nem sikert', async () => {
        expect((await mentes({ api_key: '••••uj-kulcs' })).status).toBe(400);
        expect(db.felhasznalok.update).not.toHaveBeenCalled();
    });

    it('idegen címet nem fogad el Discord webhookként', async () => {
        expect((await mentes({ discord_webhook: 'https://example.org/hook' })).status).toBe(400);
    });
});

it('a böngészőbe csak az jut el, hogy be van-e állítva a kulcs, maga az érték nem', async () => {
    db.felhasznalok.findUnique.mockResolvedValue({ id: 1, email: 'a@example.org', api_key: 'TITOK1', discord_webhook: 'TITOK2', jev_api_key: null, password_hash: 'TITOK3' });
    const adat = (await load({ locals } as never)) as any;
    expect(JSON.stringify(adat)).not.toContain('TITOK');
    expect(adat.beallitva).toMatchObject({ api_key: true, discord_webhook: true, jev_api_key: false });
});

describe('tesztüzenet', () => {
    const teszt = () => actions.testNotification({ locals } as never) as Promise<any>;

    it('nem kapcsolódik hírhez, így nem tartja vissza a hír valódi riasztását', async () => {
        db.felhasznalok.findUnique.mockResolvedValue({ preferalt_csatorna: 'EMAIL' });
        ertesitesKuldese.mockResolvedValue(true);
        expect((await teszt()).success).toBe(true);
        expect(ertesitesKuldese.mock.calls[0][1]).toBeNull();
    });

    it('sikertelen küldésnél és belső hibánál sem jelez sikert', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        db.felhasznalok.findUnique.mockResolvedValue({ preferalt_csatorna: 'DISCORD' });
        ertesitesKuldese.mockResolvedValue(false);
        expect((await teszt()).status).toBe(400);
        ertesitesKuldese.mockRejectedValue(new Error('adatbázishiba'));
        expect((await teszt()).status).toBe(500);
    });
});
