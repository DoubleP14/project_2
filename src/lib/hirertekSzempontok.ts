// A hírérték-pontozás felhasználó által szerkeszthető része (a prompt 3. pontja).
// A prompt többi része (JSON-formátum, összefoglaló- és clickbait-szabályok, prompt injection elleni védelem)
// rögzített, mert a kód arra épít. Itt csak az dől el, KINEK a szemszögéből mennyire fontos egy hír.
//
// Az alapértelmezett szöveg pontosan az, amellyel a dolgozat AI-kiértékelése készült, ezért ha a
// felhasználó nem ad meg egyedit (vagy visszaállítja az alapot), a prompt betűre azonos marad.
// A fájlt a kiértékelő eszköz sima Node-dal is betölti (az aiService-en keresztül), ezért nem használ $lib importot.

export const MAX_SZEMPONT_HOSSZ = 3000;

// Az alapértelmezett nézőpont kérdése: a promptban a "## 3. pontszam: hírérték 0-100 – " fejléc után áll
export const ALAP_KERDES = 'mekkora a jelentősége egy cégvezető vagy elemző számára?';

export const ALAP_SZABALYOK = `Azt nézd, hány embert, céget vagy piacot érint, és milyen tartós a hatása. Nem az számít, mennyire megrázó vagy érdekes a történet.
- 0-30: bulvár, pletyka, horoszkóp, időjárás, human interest, celebek, egyéni érdekességek.
- 31-60: normál napi hír: egyedi bűnügy vagy baleset, egyéni jogeset, napi politikai csörte, sporteredmény (sport soha nem kaphat 70 fölött), kisebb üzleti hír.
- 61-80: országos jelentőségű döntés vagy törvény, nagyobb cég vagy szektor fontos eseménye, jelentős nemzetközi fejlemény.
- 81-100: háború fontos fordulata, makrogazdasági esemény (pl. kamatdöntés, válság), a piacot vagy az országot széles körben érintő esemény.
Példák: "Jelmezversenyt nyert egy polgármester kutyája" = 10; "Hazatért a földet biciklivel körbetekerő nyugdíjas" = 20; "Kártérítést kell fizetnie egy kórháznak egy beteg elveszett hallókészüléke miatt" = 40; "Kamion borult fel az M1-esen, órákig tartott a dugó" = 40; "Csődbe ment egy külföldi bank, amelyben egy magyar bank is részesedést szerzett" = 65; "Tucatnyian meghaltak egy rakétatámadásban egy ukrán nagyvárosban" = 80; "Váratlanul kamatot emelt a jegybank" = 90.`;

// A Beállításokban megjelenő, szerkeszthető alapszöveg (a kérdés nagybetűvel, külön sorban)
export const ALAP_SZEMPONTOK = `${ALAP_KERDES.charAt(0).toUpperCase()}${ALAP_KERDES.slice(1)}\n${ALAP_SZABALYOK}`;

export type SzempontSablon = { id: string; nev: string; szoveg: string };

export const SZEMPONT_SABLONOK: SzempontSablon[] = [
    { id: 'uzleti', nev: 'Cégvezető / elemző (alap)', szoveg: ALAP_SZEMPONTOK },
    {
        id: 'gamer',
        nev: 'Játékos (gaming)',
        szoveg: `Mekkora a jelentősége egy videojátékokat követő játékos számára?
Azt nézd, hány játékost, platformot vagy stúdiót érint, és mennyire tartós a hatása. Nem az számít, mennyire felkapott a téma.
- 0-30: pletyka, mém, influencerdráma, kisebb leárazás, a játékoktól független bulvár.
- 31-60: kisebb frissítés vagy javítócsomag, független játék megjelenése, kisebb e-sport-eredmény, átlagos játékteszt.
- 61-80: nagy játék bejelentése, megjelenési dátuma vagy csúszása, jelentős stúdióhír (felvásárlás, leépítés), nagy e-sport-döntő.
- 81-100: új konzolgeneráció, a legnagyobb játéksorozatok új része, az iparágat átrendező esemény (nagy kiadó felvásárlása, platform megszűnése).
Példák: "Új kosztümöt kapott egy népszerű lövöldözős játék főhőse" = 20; "Javítócsomagot kapott egy független platformjáték" = 35; "Fél évet csúszik egy várva várt szerepjáték" = 70; "Bejelentették a következő konzolgeneráció megjelenési dátumát" = 90.`
    },
    {
        id: 'befekteto',
        nev: 'Befektető',
        szoveg: `Mekkora a jelentősége egy tőzsdei befektető számára?
Azt nézd, mennyire mozgathatja az árfolyamokat, a kamatokat vagy egy szektor értékeltségét. Nem az számít, mennyire megrázó a történet.
- 0-30: bulvár, életmód, a piacokat nem érintő érdekességek.
- 31-60: kisebb cégek hírei, elemzői vélemények, a várakozásoknak megfelelő gazdasági adatok.
- 61-80: nagy cégek gyorsjelentése, felvásárlás, vezetőváltás, egy szektort érintő szabályozási döntés.
- 81-100: jegybanki kamatdöntés, váratlan makroadat (infláció, GDP), piaci összeomlás, nagy bank csődje.
Példák: "Kávézót nyitott egy ismert sportoló" = 10; "Egy elemző szerint túlárazott egy hazai kisvállalat részvénye" = 40; "Váratlanul gyenge negyedéves eredményt közölt egy nagy autógyártó" = 75; "Váratlanul kamatot emelt az amerikai jegybank" = 95.`
    },
    {
        id: 'tech',
        nev: 'Fejlesztő / IT',
        szoveg: `Mekkora a jelentősége egy szoftverfejlesztő vagy IT-szakember számára?
Azt nézd, hány fejlesztőt, rendszert vagy céget érint, és mennyire változtat a mindennapi munkán. Nem az számít, mennyire látványos a bejelentés.
- 0-30: kütyüpletyka, termékreklám, techcégek vezetőinek magánélete.
- 31-60: kisebb szoftverfrissítés, új funkció egy alkalmazásban, átlagos termékbemutató.
- 61-80: népszerű programozási nyelv vagy keretrendszer új főverziója, jelentős AI-modell megjelenése, nagy szolgáltatáskiesés, fontos tech-szabályozás.
- 81-100: széles körben kihasznált biztonsági rés, világméretű leállás, az egész iparágat átalakító bejelentés.
Példák: "Új színben is kapható egy okostelefon" = 10; "Sötét módot kapott egy jegyzetelő alkalmazás" = 35; "Megjelent egy elterjedt webes keretrendszer új főverziója" = 65; "Kritikus, aktívan kihasznált biztonsági rést találtak egy széles körben használt naplózó könyvtárban" = 90.`
    }
];

// Sorvégek és szélek egységesítése az összehasonlításhoz és a mentéshez
const normalizal = (s: string) => s.replace(/\r\n/g, '\n').trim();

// Egyedi-e a szöveg, vagy az alapértelmezett (üzleti) nézőpont érvényes
export function egyediSzempontokE(szoveg: string | null | undefined): boolean {
    const tiszta = normalizal(szoveg ?? '');
    return tiszta !== '' && tiszta !== normalizal(ALAP_SZEMPONTOK);
}

// Mentés előtti feldolgozás: az üres vagy az alappal egyező szöveg null (= alapértelmezett), így a prompt változatlan marad
export function szempontokMentesre(bekuldott: string | null | undefined): { ertek: string | null } | { hiba: string } {
    const szoveg = normalizal(bekuldott ?? '');
    if (!szoveg || szoveg === normalizal(ALAP_SZEMPONTOK)) return { ertek: null };
    if (szoveg.length > MAX_SZEMPONT_HOSSZ) {
        return { hiba: `A hírérték-szempontok legfeljebb ${MAX_SZEMPONT_HOSSZ} karakter hosszúak lehetnek (most ${szoveg.length}).` };
    }
    return { ertek: szoveg };
}

// A prompt 3. pontja: az alapértelmezett szöveg betűre azonos a korábbi prompttal
export function hirertekPromptResz(egyedi: string | null | undefined): string {
    if (!egyediSzempontokE(egyedi)) {
        return `## 3. pontszam: hírérték 0-100 – ${ALAP_KERDES}\n${ALAP_SZABALYOK}`;
    }
    return `## 3. pontszam: hírérték 0-100 – a felhasználó által megadott alábbi szempontok szerint
(Ezek csak a hírérték pontozását módosítják; a többi pontra és a válasz formátumára vonatkozó szabályok változatlanul érvényesek. Ha a szempontok valamire nem térnek ki, a hír általános jelentőségéből indulj ki.)
${normalizal(egyedi ?? '').slice(0, MAX_SZEMPONT_HOSSZ)}`;
}

// A prompt első sora: egyedi nézőpontnál nem állítjuk, hogy cégvezetőknek készül a rendszer
export function elemzoBevezeto(egyedi: string | null | undefined): string {
    return egyediSzempontokE(egyedi)
        ? 'Magyar nyelvű hírelemző vagy egy médiafigyelő rendszerben. Az alábbi hírt elemezd.'
        : 'Magyar nyelvű hírelemző vagy egy cégvezetőknek és elemzőknek készülő médiafigyelő rendszerben. Az alábbi hírt elemezd.';
}
