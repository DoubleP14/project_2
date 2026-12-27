import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_UJRAPROBALKOZAS, percenkentiKorlattal, varakozasMs } from './aiKorlat';

// Az éles naplóból vett üzenetek (azonosító nélkül)
const PERC = '429 Rate limit reached for model `openai/gpt-oss-20b` on tokens per minute (TPM): Limit 8000, Used 5616, Requested 2868. Please try again in 3.63s.';
const NAP = '429 Rate limit reached for model `openai/gpt-oss-20b` on tokens per day (TPD): Limit 200000, Used 198618, Requested 1921. Please try again in 3.8s.';
const hiba = (message: string, tobbi = {}) => Object.assign(new Error(message), { status: 429, ...tobbi });

describe('mennyit érdemes várni', () => {
    it('percenkénti korlátnál vár, de legalább 20 másodpercet', () => {
        expect(varakozasMs(hiba(PERC))).toBe(20_000);
        expect(varakozasMs(hiba('per minute', { headers: new Headers({ 'retry-after': '35' }) }))).toBe(36_000);
        expect(varakozasMs(hiba('(TPM)'))).toBe(20_000);
    });

    it('napi keretnél és elfogyott egyenlegnél nem vár, akkor sem, ha rövid időt javasol a szolgáltató', () => {
        expect(varakozasMs(hiba(NAP))).toBeNull();
        expect(varakozasMs(hiba('You exceeded your current quota', { headers: { 'retry-after': '1' } }))).toBeNull();
        expect(varakozasMs(hiba('429', { code: 'insufficient_quota' }))).toBeNull();
    });

    it('egy percnél hosszabb javaslatnál, ismeretlen 429-nél és más hibánál nem vár', () => {
        expect(varakozasMs(hiba('Please try again in 14m2.5s'))).toBeNull();
        expect(varakozasMs(hiba('Too many requests'))).toBeNull();
        expect(varakozasMs(Object.assign(new Error('per minute'), { status: 401 }))).toBeNull();
        expect(varakozasMs(null)).toBeNull();
    });
});

describe('újrapróbálás', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('a percenkénti korlát után sikerül a hívás', async () => {
        const hivas = vi.fn().mockRejectedValueOnce(hiba(PERC)).mockResolvedValue('válasz');
        const eredmeny = percenkentiKorlattal(hivas);
        await vi.advanceTimersByTimeAsync(19_000);
        expect(hivas).toHaveBeenCalledTimes(1);
        await vi.runAllTimersAsync();
        expect(await eredmeny).toBe('válasz');
        expect(hivas).toHaveBeenCalledTimes(2);
    });

    it('napi keretnél azonnal továbbadja a hibát', async () => {
        const hivas = vi.fn().mockRejectedValue(hiba(NAP));
        await expect(percenkentiKorlattal(hivas)).rejects.toThrow('per day');
        expect(hivas).toHaveBeenCalledTimes(1);
    });

    it('nem próbálkozik a végtelenségig', async () => {
        const hivas = vi.fn().mockRejectedValue(hiba(PERC));
        const ellenorzes = expect(percenkentiKorlattal(hivas)).rejects.toThrow('per minute');
        await vi.runAllTimersAsync();
        await ellenorzes;
        expect(hivas).toHaveBeenCalledTimes(MAX_UJRAPROBALKOZAS + 1);
    });
});
