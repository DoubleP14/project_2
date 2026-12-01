import { describe, expect, it } from 'vitest';
import {
    ALAP_KERDES,
    ALAP_SZABALYOK,
    ALAP_SZEMPONTOK,
    MAX_SZEMPONT_HOSSZ,
    SZEMPONT_SABLONOK,
    elemzoBevezeto,
    hirertekPromptResz,
    szempontokMentesre
} from './hirertekSzempontok';

// A dolgozat AI-kiértékelése ezzel a szöveggel készült: az alapértelmezett promptnak betűre egyeznie kell vele
const MERT_3_PONT = `## 3. pontszam: hírérték 0-100 – ${ALAP_KERDES}\n${ALAP_SZABALYOK}`;

describe('alapértelmezett prompt', () => {
    it.each([null, undefined, '', '   ', ALAP_SZEMPONTOK, `\n${ALAP_SZEMPONTOK.replace(/\n/g, '\r\n')}  `])(
        'egyedi szöveg nélkül (vagy az alappal egyezőnél) a mért prompt marad: %j',
        (bemenet) => {
            expect(hirertekPromptResz(bemenet)).toBe(MERT_3_PONT);
            expect(elemzoBevezeto(bemenet)).toContain('cégvezetőknek és elemzőknek');
        }
    );

    it('a mért prompt a cégvezetői nézőpontot és a sport felső korlátját tartalmazza', () => {
        expect(MERT_3_PONT).toContain('cégvezető vagy elemző számára');
        expect(MERT_3_PONT).toContain('sport soha nem kaphat 70 fölött');
    });
});

describe('egyedi szempontok', () => {
    const GAMER = SZEMPONT_SABLONOK.find((s) => s.id === 'gamer')!.szoveg;

    it('a felhasználó szövege kerül a 3. pontba, a cégvezetői nézőpont nélkül', () => {
        const resz = hirertekPromptResz(GAMER);
        expect(resz.startsWith('## 3. pontszam: hírérték 0-100')).toBe(true);
        expect(resz).toContain('videojátékokat követő játékos');
        expect(resz).not.toContain('cégvezető vagy elemző számára');
        expect(resz).toContain('a válasz formátumára vonatkozó szabályok változatlanul érvényesek');
        expect(elemzoBevezeto(GAMER)).not.toContain('cégvezető');
    });

    it('a túl hosszú szöveget a promptban is levágja', () => {
        const hosszu = 'x'.repeat(MAX_SZEMPONT_HOSSZ + 500);
        expect(hirertekPromptResz(hosszu).match(/x+/)![0].length).toBe(MAX_SZEMPONT_HOSSZ);
    });
});

describe('mentés előtti ellenőrzés', () => {
    it('üres vagy alappal egyező szöveg null-ként mentődik', () => {
        expect(szempontokMentesre('')).toEqual({ ertek: null });
        expect(szempontokMentesre(null)).toEqual({ ertek: null });
        expect(szempontokMentesre(`  ${ALAP_SZEMPONTOK}\n`)).toEqual({ ertek: null });
    });

    it('a kiegészített alapszöveg egyedinek számít', () => {
        const kiegeszitett = `${ALAP_SZEMPONTOK}\nA játékipari hírek nekem is fontosak.`;
        expect(szempontokMentesre(kiegeszitett)).toEqual({ ertek: kiegeszitett });
    });

    it('a hosszkorlát felett hibát ad', () => {
        const eredmeny = szempontokMentesre('a'.repeat(MAX_SZEMPONT_HOSSZ + 1));
        expect(eredmeny).toHaveProperty('hiba');
    });

    it('minden sablon belefér a hosszkorlátba, és egyedi azonosítója van', () => {
        for (const s of SZEMPONT_SABLONOK) expect(s.szoveg.length).toBeLessThanOrEqual(MAX_SZEMPONT_HOSSZ);
        expect(new Set(SZEMPONT_SABLONOK.map((s) => s.id)).size).toBe(SZEMPONT_SABLONOK.length);
    });
});
