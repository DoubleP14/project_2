// src/lib/server/services/notificationService.ts
import type { PrismaClient } from "@prisma/client";
import { levelKuldese, levelkuldesBeallitva } from "./mailer";
// A titkosítva tárolt Discord webhook és Telegram azonosító visszafejtéséhez
import { decrypt } from "../crypto";
import { discordWebhookE } from "$lib/biztonsagosUrl";
import { discordRiasztas, emailRiasztas, telegramRiasztas, type RiasztasAdatok } from "../ertesitesSablon";

export function createNotificationService(prisma: PrismaClient) {
    
    // --- SEGÉDFÜGGVÉNY: Biztonságos visszafejtés (Plain Text / Ciphertext hibrid kezelés) ---
    const biztonsagosVisszafejtes = (szoveg: string | null): string => {
        if (!szoveg) return "";
        // A decrypt hiba esetén üres stringet ad vissza: ez azt jelenti, hogy a mező
        // nem titkosított (régi, nyílt szöveges adat), ezért az eredeti szöveget használjuk
        return decrypt(szoveg) || szoveg;
    };

    // --- 1. Discord Webhook Helper ---
    const sendDiscordWebhook = async (webhookUrl: string, hirAdatok: RiasztasAdatok) => {
        // Csak a Discord saját címére küldünk (régebben mentett, vagy módosított értékre sem hívunk ki máshová)
        if (!discordWebhookE(webhookUrl)) throw new Error('Érvénytelen Discord webhook cím.');

        const response = await fetch(webhookUrl, {
            redirect: 'error',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(discordRiasztas(hirAdatok))
        });
        if (!response.ok) throw new Error(`Discord API hiba: ${response.status} ${response.statusText}`);
    };

    // --- 2. Telegram Bot Helper ---
    const sendTelegramMessage = async (botToken: string, chatId: string, hirAdatok: RiasztasAdatok) => {
        const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text: telegramRiasztas(hirAdatok), parse_mode: 'HTML' })
        });
        if (!response.ok) throw new Error(`Telegram API hiba: ${response.status}`);
    };

    // A felhasználó naplójába kerülő hibaszöveg csatornánként: mit tehet ő (a technikai részlet a szerver naplójában van)
    const KULDESI_HIBA: Record<string, string> = {
        EMAIL: 'A levélküldő szolgáltatás hibát jelzett, az e-mail nem ment ki.',
        DISCORD: 'Az üzenetet nem sikerült kézbesíteni a Discordra. Ellenőrizd, hogy létezik-e még a webhook.',
        TELEGRAM: 'Az üzenetet nem sikerült kézbesíteni a Telegramra. Ellenőrizd a Chat ID-t, és hogy elindítottad-e a botot.'
    };

    // --- 3. A fő funkció, amit a rendszer meghív ---
    return {
        ertesitesKuldese: async (felhasznaloId: number, hirId: number | null, hirAdatok: RiasztasAdatok) => {
            const user = await prisma.felhasznalok.findUnique({
                where: { id: felhasznaloId },
                select: { preferalt_csatorna: true, discord_webhook: true, email: true, telegram_chat_id: true }
            });

            if (!user) return false;

            let sikeres = false;
            let uzenetLog = "Értesítés elküldve";

            try {
                if (user.preferalt_csatorna === 'DISCORD' && user.discord_webhook) {
                    // Intelligens visszafejtés használat előtt (nyílt szövegre is felkészítve)
                    const tisztaWebhook = biztonsagosVisszafejtes(user.discord_webhook);
                    await sendDiscordWebhook(tisztaWebhook, hirAdatok);
                    sikeres = true;
                } else if (user.preferalt_csatorna === 'EMAIL' && user.email) {
                    if (!levelkuldesBeallitva()) {
                        uzenetLog = "A szerveren nincs beállítva a levélküldés.";
                        console.error("[Notification Service] Nincs levélküldés: RESEND_API_KEY vagy SMTP_USER/SMTP_PASS hiányzik a .env-ből.");
                    } else {
                        await levelKuldese({ to: user.email, ...emailRiasztas(hirAdatok) });
                        sikeres = true;
                    }
                } else if (user.preferalt_csatorna === 'TELEGRAM' && user.telegram_chat_id) {
                    if (!process.env.TELEGRAM_BOT_TOKEN) {
                        uzenetLog = "A szerveren nincs beállítva a Telegram bot.";
                        console.error("[Notification Service] A TELEGRAM_BOT_TOKEN hiányzik a .env-ből.");
                    } else {
                        // Intelligens visszafejtés használat előtt (nyílt szövegre is felkészítve)
                        const tisztaChatId = biztonsagosVisszafejtes(user.telegram_chat_id);
                        await sendTelegramMessage(process.env.TELEGRAM_BOT_TOKEN, tisztaChatId, hirAdatok);
                        sikeres = true;
                    }
                } else if (user.preferalt_csatorna === 'DISCORD' && !user.discord_webhook) {
                    uzenetLog = "Nincs megadva Discord webhook a Beállításokban.";
                } else {
                    uzenetLog = "A kiválasztott értesítési csatorna adatai hiányoznak a Beállításokból.";
                }
            } catch (error) {
                sikeres = false;
                uzenetLog = KULDESI_HIBA[user.preferalt_csatorna] ?? "A küldés nem sikerült.";
                console.error("[Notification Service] Hiba:", error);
            }

            await prisma.ertesitesek.create({
                data: {
                    felhasznalo_id: felhasznaloId,
                    hir_id: hirId,
                    csatorna: user.preferalt_csatorna,
                    ok: hirAdatok.ok,
                    uzenet: uzenetLog,
                    sikeres: sikeres
                }
            });

            return sikeres;
        }
    };
}