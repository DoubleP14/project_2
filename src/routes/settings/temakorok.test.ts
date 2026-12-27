// A mentett témaköröknek bejelölve kell megjelenniük. Korábban a jelölőnégyzetek mindig üresen indultak, ezért
// a következő mentés csendben törölte a felhasználó témaköreit, és elmaradtak a riasztásai.
import { readable } from 'svelte/store';
import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';

vi.mock('$app/stores', () => ({ page: readable({ url: new URL('http://localhost/settings') }) }));
vi.mock('$app/forms', () => ({ enhance: () => {} }));

import Beallitasok from './+page.svelte';

const oldal = (temakorok: string[]) =>
    render(Beallitasok as never, {
        props: {
            form: null,
            data: {
                felhasznalo: { feliratkozott_kategoriak: temakorok, preferalt_csatorna: 'EMAIL', subscription_tier: 'alap' },
                bejelentkezes: { vanJelszo: true, vanGoogle: false },
                beallitva: {},
                forrasok: [],
                ertesitesek: [],
                kulcsszavak: []
            }
        }
    } as never).body;

const bejeloltek = (html: string) =>
    [...html.matchAll(/<input[^>]*>/g)]
        .map((m) => m[0])
        .filter((i) => i.includes('name="feliratkozott_kategoriak"') && /\schecked/.test(i))
        .map((i) => i.match(/value="(\w+)"/)![1]);

it('a mentett témakörök bejelölve jelennek meg, a többi nem', () => {
    expect(bejeloltek(oldal(['gazdasag', 'kulfold']))).toEqual(['gazdasag', 'kulfold']);
    expect(bejeloltek(oldal([]))).toEqual([]);
});
