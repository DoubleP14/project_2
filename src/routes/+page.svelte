<script lang="ts">
    import { BullhornOutline, TagOutline, LayersOutline, EyeOutline, FileLinesOutline, ChartMixedOutline, FaceGrinOutline, ThumbsDownOutline, CheckCircleSolid } from 'flowbite-svelte-icons';
    import { CSOMAG_LISTA } from '$lib/csomagok';

    // A riasztás négy oka (a szabályok: $lib/hirSzabalyok és aiModule)
    const okok = [
        { ikon: TagOutline, cim: 'Figyelt kulcsszó', leiras: 'A megadott szó (például a céged neve) szerepel a hír címében vagy összefoglalójában.' },
        { ikon: LayersOutline, cim: 'Kiemelt témakör', leiras: 'A bejelölt témakörödben legalább 71 pontos hírértékű cikk jelent meg.' },
        { ikon: BullhornOutline, cim: 'Bombahír', leiras: 'Ugyanarról a legalább 60 pontos eseményről három vagy több különböző forrásod írt.' },
        { ikon: EyeOutline, cim: 'Hiányzó hír', leiras: 'Más forrás már írt egy eseményről, de a saját médiumod még nem.' }
    ];

    const elemzes = [
        { ikon: FileLinesOutline, cim: 'Összefoglaló', leiras: 'Egy-két mondat magyarul, idegen nyelvű cikkről is.' },
        { ikon: ChartMixedOutline, cim: 'Hírérték', leiras: '0–100 pont. Te döntöd el, kinek a szemszögéből pontozzon.' },
        { ikon: FaceGrinOutline, cim: 'Hangulat', leiras: 'Pozitív, negatív vagy semleges az esemény jellege szerint.' },
        { ikon: ThumbsDownOutline, cim: 'Clickbait-jelzés', leiras: 'A hatásvadász című cikkek hátrébb kerülnek a listában.' }
    ];

    const lepesek = [
        { cim: 'Add meg a forrásaidat', leiras: 'Elég a hírportál címe, az RSS-csatornáját megkeressük. A Pro csomagtól YouTube-csatornát is felvehetsz.' },
        { cim: 'Add meg az AI-kulcsodat', leiras: 'OpenAI, Anthropic, Google vagy Groq. A cikkek csak az általad választott szolgáltatóhoz jutnak el.' },
        { cim: 'Állítsd be, miről szóljunk', leiras: 'Kulcsszavak, témakörök és értesítési csatorna. Innentől a rendszer óránként figyel.' }
    ];
</script>

<svelte:head>
    <title>News Trends – hírfigyelés és riasztás mesterséges intelligenciával</title>
</svelte:head>

<div class="bg-white font-sans text-slate-900">

    <!-- NYITÓ SZEKCIÓ: a termék lényege maga a riasztás, ezért az látszik először -->
    <section class="bg-slate-50">
        <div class="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:px-8">
            <div>
                <h1 class="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                    Szólunk, ha fontos hír jelenik meg a témáidban
                </h1>
                <p class="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                    A News Trends óránként átnézi a hírforrásaidat, mesterséges intelligenciával elemzi az új cikkeket, és csak akkor küld üzenetet, ha valamelyik megfelel a beállításaidnak.
                </p>
                <div class="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
                    <a href="/register" class="rounded-md bg-blue-600 px-6 py-3 text-center text-sm font-semibold text-white hover:bg-blue-500">
                        Ingyenes regisztráció
                    </a>
                    <a href="#riasztasok" class="text-center text-sm font-semibold text-slate-900 underline underline-offset-4 hover:text-blue-600">
                        Mikor küld riasztást?
                    </a>
                </div>
                <p class="mt-4 text-sm text-slate-500">Bankkártya nem kell. Az elemzéshez saját AI-kulcs szükséges.</p>
            </div>

            <!-- Minta riasztás: ugyanaz a felépítés, mint a valódi e-mailé ($lib/server/ertesitesSablon) -->
            <figure class="mx-auto w-full max-w-lg">
                <div class="rounded-lg border border-slate-300 bg-white">
                    <div class="border-b border-slate-200 px-5 py-4 text-sm">
                        <p class="font-semibold text-slate-900">Gazdaság – Váratlanul kamatot emelt a jegybank</p>
                        <p class="mt-0.5 text-slate-500">Feladó: News Trends</p>
                    </div>
                    <div class="space-y-4 p-5">
                        <p class="rounded-md bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900">
                            <strong>Miért kaptad?</strong><br />
                            Kiemelt hír a figyelt témakörödben: Gazdaság
                        </p>
                        <div>
                            <p class="text-lg font-bold leading-snug text-slate-900">Váratlanul kamatot emelt a jegybank</p>
                            <p class="mt-1 text-sm text-slate-500">Forrás: Példa Hírportál</p>
                        </div>
                        <p class="text-sm leading-6 text-slate-700">A monetáris tanács 50 bázisponttal emelte az irányadó kamatot az inflációs kockázatok miatt. A lépés drágítja a hitelfelvételt.</p>
                        <p class="text-sm text-slate-500">Hírérték: 90/100 (kiemelt), hangulat: negatív</p>
                    </div>
                </div>
                <figcaption class="mt-3 text-sm text-slate-500">Kitalált példa egy e-mailes riasztásra.</figcaption>
            </figure>
        </div>
    </section>

    <!-- MIKOR RIASZT -->
    <section id="riasztasok" class="scroll-mt-16 py-16 sm:py-24">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 class="text-3xl font-bold tracking-tight text-slate-900">Négy esetben kapsz riasztást</h2>
            <p class="mt-3 max-w-2xl text-lg leading-8 text-slate-600">
                Minden üzenet megírja, melyik miatt jött. Ugyanarról az eseményről csak egyszer szólunk: e-mailben, a Pro csomagtól Discordon vagy Telegramon is.
            </p>
            <ul class="mt-10 grid gap-x-12 gap-y-8 sm:grid-cols-2">
                {#each okok as ok}
                    <li class="flex gap-4">
                        <svelte:component this={ok.ikon} class="mt-0.5 h-6 w-6 shrink-0 text-blue-600" />
                        <div>
                            <h3 class="font-semibold text-slate-900">{ok.cim}</h3>
                            <p class="mt-1 leading-7 text-slate-600">{ok.leiras}</p>
                        </div>
                    </li>
                {/each}
            </ul>

            <h2 class="mt-16 text-2xl font-bold tracking-tight text-slate-900">Amit minden cikkhez megkapsz</h2>
            <ul class="mt-8 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
                {#each elemzes as e}
                    <li class="border-t border-slate-200 pt-4">
                        <svelte:component this={e.ikon} class="h-5 w-5 text-slate-500" />
                        <h3 class="mt-3 font-semibold text-slate-900">{e.cim}</h3>
                        <p class="mt-1 text-sm leading-6 text-slate-600">{e.leiras}</p>
                    </li>
                {/each}
            </ul>
        </div>
    </section>

    <!-- HOGYAN MŰKÖDIK -->
    <section id="how" class="scroll-mt-16 bg-slate-50 py-16 sm:py-24">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 class="text-3xl font-bold tracking-tight text-slate-900">Három lépés a beállítás</h2>
            <ol class="mt-10 grid gap-8 md:grid-cols-3">
                {#each lepesek as l, i}
                    <li>
                        <span class="flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{i + 1}</span>
                        <h3 class="mt-4 font-semibold text-slate-900">{l.cim}</h3>
                        <p class="mt-1 leading-7 text-slate-600">{l.leiras}</p>
                    </li>
                {/each}
            </ol>
        </div>
    </section>

    <!-- ÁRAZÁS (a csomagok tartalma: $lib/csomagok). Fizetni csak bejelentkezve lehet, ezért a gombok a regisztrációra visznek. -->
    <section id="pricing" class="scroll-mt-16 py-16 sm:py-24">
        <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 class="text-3xl font-bold tracking-tight text-slate-900">Csomagok</h2>
            <p class="mt-3 max-w-2xl text-lg leading-8 text-slate-600">Kezdheted ingyen. A fizetős csomagok 30 napra szólnak, előre fizetve, automatikus megújítás nélkül.</p>
            <div class="mt-10 grid gap-6 lg:grid-cols-3">
                {#each CSOMAG_LISTA as csomag}
                    <div class="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6">
                        <div>
                            <h3 class="text-xl font-bold text-slate-900">{csomag.nev}</h3>
                            <p class="mt-2 text-sm leading-6 text-slate-600">{csomag.leiras}</p>
                            <p class="mt-6 flex items-baseline gap-x-1">
                                <span class="text-4xl font-bold tracking-tight text-slate-900">{csomag.ar.toLocaleString('hu-HU')}</span>
                                <span class="text-sm font-semibold text-slate-600">Ft / 30 nap</span>
                            </p>
                            <ul class="mt-6 space-y-3 text-sm leading-6 text-slate-600">
                                {#each csomag.funkciok as funkcio}
                                    <li class="flex gap-x-3"><CheckCircleSolid class="mt-1 h-4 w-4 shrink-0 text-blue-600" /> {funkcio}</li>
                                {/each}
                            </ul>
                        </div>
                        <a href="/register" class="mt-8 block rounded-md px-3 py-2.5 text-center text-sm font-semibold {csomag.tier === 'starter' ? 'bg-blue-600 text-white hover:bg-blue-500' : 'text-blue-700 ring-1 ring-inset ring-blue-300 hover:bg-blue-50'}">
                            {csomag.tier === 'starter' ? 'Ingyenes regisztráció' : 'Regisztráció és előfizetés'}
                        </a>
                    </div>
                {/each}
            </div>
            <p class="mt-8 max-w-3xl text-sm leading-6 text-slate-500">
                Az AI-elemzés minden csomagban a saját AI-szolgáltatói kulcsoddal fut. A fizetős csomagok regisztráció után a Beállításokban aktiválhatók. A fizetés teszt módban működik (Stripe), valódi pénz nem mozog.
            </p>
        </div>
    </section>
</div>
