<script lang="ts">
    import { Card, Badge, Button, Input } from 'flowbite-svelte';
    import { SearchOutline, CogSolid } from 'flowbite-svelte-icons';
    import { formatDate } from '$lib/utils/format-date';
    import { biztonsagosHref } from '$lib/biztonsagosUrl';
    import { eloszurtE } from '$lib/hirSzabalyok';
    import { KATEGORIA_SZOTAR } from '$lib/kategoriak';

    export let data;
    
    // --- KATEGÓRIÁK DEFINIÁLÁSA A GOMBOKHOZ ---
    const kategoriak = [
        { id: 'osszes', nev: 'Összes hír' },
        ...Object.entries(KATEGORIA_SZOTAR).map(([id, { nev }]) => ({ id, nev }))
    ];

    // --- GAP ANALYSIS (HIÁNYZÓ HÍREK) LOGIKA ---
    $: sajatKlaszterek = new Set(
        data.cikkek
            .filter((e: any) => e.hir.forras?.is_own_source)
            .map((e: any) => e.hir.cluster_id)
            .filter((id: any) => id !== null)
    );

    $: konkurenciaCikkek = data.cikkek.filter((e: any) => !e.hir.forras?.is_own_source);

    // --- KLIENSOLDALI PAGINATION (MUTASS TÖBBET) LOGIKA ---
    let visibleCount = 10; // Alapból csak 10 db hírt mutat meg
    $: megjelenitettCikkek = konkurenciaCikkek.slice(0, visibleCount);

    // --- ELSŐ LÉPÉSEK ---
    // Addig látszik, amíg az első elemzés el nem készül
    $: lepesek = [
        {
            kesz: data.vanApiKulcs,
            cim: 'Add meg az AI kulcsodat',
            leiras: 'A hírek elemzése a saját kulcsoddal történik (OpenAI, Anthropic, Google vagy Groq).',
            link: '/settings',
            gomb: 'API kulcs megadása'
        },
        {
            kesz: data.forrasokSzama > 0,
            cim: 'Vegyél fel legalább egy hírforrást',
            leiras: 'Elég a hírportál címe, a rendszer megpróbálja megkeresni az RSS csatornáját.',
            link: '/settings?tab=forrasok',
            gomb: 'Forrás hozzáadása'
        },
        {
            kesz: data.elemzesekSzama > 0,
            cim: 'Várd meg az első elemzést',
            leiras: 'A rendszer óránként gyűjti és elemzi a híreket, ezért az első eredmény legfeljebb egy-két órán belül megjelenik.',
            link: '',
            gomb: ''
        }
    ];
    $: elsoLepesekLatszik = data.elemzesekSzama === 0;

    // URL építő: megtartja az aktuális szűrőket, csak a megadott paramétert írja felül
    function szuroLink(valtozas: Record<string, string>) {
        const params = new URLSearchParams();
        const ertekek = { kategoria: data.aktivKategoria, q: data.keresoKifejezes, rendezes: data.rendezes, ...valtozas };
        if (ertekek.kategoria && ertekek.kategoria !== 'osszes') params.set('kategoria', ertekek.kategoria);
        if (ertekek.q) params.set('q', ertekek.q);
        if (ertekek.rendezes === 'friss') params.set('rendezes', 'friss');
        const qs = params.toString();
        return qs ? `?${qs}` : '?';
    }
</script>

<svelte:head>
    <title>Hírek – News Trends</title>
</svelte:head>

<div class="container mx-auto p-4 mt-8 max-w-7xl">
    
    <h1 class="mb-6 text-3xl font-extrabold text-gray-900 dark:text-white">Hírek</h1>

    <!-- ELSŐ LÉPÉSEK -->
    {#if elsoLepesekLatszik}
        <section class="mb-8 rounded-xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-900 dark:bg-blue-900/20" aria-labelledby="elso-lepesek">
            <h2 id="elso-lepesek" class="text-lg font-bold text-gray-900 dark:text-white">Első lépések</h2>
            <ol class="mt-4 space-y-4">
                {#each lepesek as lepes, i}
                    <li class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div class="flex items-start gap-3">
                            <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold {lepes.kesz ? 'bg-green-600 text-white' : 'bg-white text-blue-700 ring-1 ring-blue-300 dark:bg-gray-800 dark:text-blue-300 dark:ring-blue-800'}">
                                {lepes.kesz ? '✓' : i + 1}
                            </span>
                            <div>
                                <p class="font-semibold text-gray-900 dark:text-white {lepes.kesz ? 'line-through opacity-70' : ''}">
                                    {lepes.cim}<span class="sr-only">{lepes.kesz ? ' (kész)' : ''}</span>
                                </p>
                                {#if !lepes.kesz}
                                    <p class="mt-0.5 text-sm text-gray-600 dark:text-gray-300">{lepes.leiras}</p>
                                {/if}
                            </div>
                        </div>
                        {#if !lepes.kesz && lepes.link}
                            <Button href={lepes.link} color="blue" size="sm" class="shrink-0 font-semibold">{lepes.gomb}</Button>
                        {/if}
                    </li>
                {/each}
            </ol>
        </section>
    {/if}

    <!-- BYOK FIGYELMEZTETÉS (az első lépések lista ezt már tartalmazza) -->
    {#if !data.vanApiKulcs && !elsoLepesekLatszik}
        <div class="mb-8 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-800 rounded-xl">
            <div>
                <h3 class="font-bold text-yellow-800 dark:text-yellow-300">Nincs beállítva AI API-kulcs</h3>
                <p class="text-sm text-yellow-700 dark:text-yellow-200 mt-1">
                    A hírek automatikus elemzéséhez (összefoglaló, hangulat, hírérték) add meg a saját AI szolgáltatód API kulcsát. Kulcs nélkül a rendszer nem végez elemzést.
                </p>
            </div>
            <Button href="/settings" color="yellow" class="shrink-0 font-semibold">
                <CogSolid class="w-4 h-4 me-2" /> API kulcs megadása
            </Button>
        </div>
    {/if}

    <!-- HIBÁS / KIKAPCSOLT FORRÁSOK FIGYELMEZTETÉS -->
    {#if data.problemasForrasok.length > 0}
        <div class="mb-8 p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-red-50 dark:bg-red-900/20 border border-red-300 dark:border-red-800 rounded-xl">
            <div>
                <h3 class="font-bold text-red-800 dark:text-red-300">
                    {data.problemasForrasok.length} hírforrásod nem frissül
                </h3>
                <p class="text-sm text-red-700 dark:text-red-200 mt-1">
                    {data.problemasForrasok.map((f: { forras_nev: string | null; forras_url: string }) => f.forras_nev || f.forras_url).join(', ')}
                    {#if data.problemasForrasok.some((f: { kikapcsolas_oka: string | null }) => f.kikapcsolas_oka === 'AUTO')}
                        – a tartósan hibás forrásokat a rendszer kikapcsolta.
                    {/if}
                </p>
            </div>
            <Button href="/settings?tab=forrasok" color="red" class="shrink-0 font-semibold">
                <CogSolid class="w-4 h-4 me-2" /> Források megnyitása
            </Button>
        </div>
    {/if}

    <!-- SZŰRŐK: egy sor témakör, egy sor keresés és rendezés, hogy a hírek minél előbb látszódjanak -->
    <div class="mb-8 space-y-4">
        <nav class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Témakörök">
            {#each kategoriak as kat}
                <Button
                    href={szuroLink({ kategoria: kat.id })}
                    color={data.aktivKategoria === kat.id ? 'blue' : 'light'}
                    size="sm"
                    class="shrink-0 font-semibold"
                    aria-current={data.aktivKategoria === kat.id ? 'page' : undefined}
                >
                    {kat.nev}
                </Button>
            {/each}
        </nav>

        <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form method="GET" class="flex w-full gap-2 lg:max-w-lg" role="search">
                <!-- Megtartja a kategóriát és a rendezést -->
                {#if data.aktivKategoria !== 'osszes'}
                    <input type="hidden" name="kategoria" value={data.aktivKategoria} />
                {/if}
                {#if data.rendezes === 'friss'}
                    <input type="hidden" name="rendezes" value="friss" />
                {/if}
                <Input name="q" size="md" placeholder="Keresés a hírekben" aria-label="Keresés a hírekben" value={data.keresoKifejezes} />
                <Button type="submit" color="blue" class="shrink-0" aria-label="Keresés"><SearchOutline class="h-4 w-4" /></Button>
                {#if data.keresoKifejezes}
                    <Button href={szuroLink({ q: '' })} color="light" class="shrink-0">Törlés</Button>
                {/if}
            </form>

            <div class="flex shrink-0 items-center gap-2 text-sm">
                <span class="text-gray-500 dark:text-gray-400">Rendezés:</span>
                <Button href={szuroLink({ rendezes: 'fontossag' })} size="xs" color={data.rendezes === 'fontossag' ? 'blue' : 'light'} title="A kiemelt hírek előre, a clickbait és az alacsony hírértékű cikkek hátra kerülnek">Fontosság</Button>
                <Button href={szuroLink({ rendezes: 'friss' })} size="xs" color={data.rendezes === 'friss' ? 'blue' : 'light'}>Legfrissebb</Button>
            </div>
        </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-6">
        
        {#each megjelenitettCikkek as elemzes}
            
            {@const isHianyozo = data.vanSajatForras && elemzes.hir.cluster_id && !sajatKlaszterek.has(elemzes.hir.cluster_id)}

                <Card size="xl" class="max-w-none flex flex-col justify-between h-full shadow-sm">
                    <div class="mb-4">
                        <h2 class="mb-1 text-xl font-bold leading-snug text-gray-900 dark:text-white">
                            {elemzes.hir.cim}
                        </h2>
                        <p class="mb-3 text-sm text-gray-500 dark:text-gray-400">
                            {elemzes.hir.forras?.forras_nev || 'Ismeretlen forrás'}{#if elemzes.hir.datum}, {formatDate('%Y. $m %d.', elemzes.hir.datum)}{/if}
                        </p>

                        <!-- Színek: zöld és piros csak a hangulaté, a hírérték kék vagy szürke, a figyelmeztetés sárga -->
                        <div class="flex flex-wrap items-center gap-2 mb-4">
                            {#if isHianyozo}
                                <Badge color="yellow" class="font-semibold" title="A saját forrásod még nem írt erről az eseményről">Hiányzó hír</Badge>
                            {/if}

                            {#if elemzes.pontszam !== undefined && elemzes.pontszam !== null}
                                <Badge color={elemzes.pontszam > 70 ? 'blue' : 'dark'} class="font-semibold">Hírérték: {elemzes.pontszam}</Badge>
                            {/if}

                            {#if eloszurtE(elemzes.hasznalt_modell)}
                                <Badge color="dark" class="border border-dashed border-gray-500" title="Az előszűrő alacsony hírértékűnek ítélte, ezért nem készült róla AI-elemzés">Előszűrt</Badge>
                            {:else if elemzes.hangulat === 'POZITIV'}
                                <Badge color="green">Pozitív</Badge>
                            {:else if elemzes.hangulat === 'NEGATIV'}
                                <Badge color="red">Negatív</Badge>
                            {:else}
                                <Badge color="dark">Semleges</Badge>
                            {/if}

                            <!-- Az előszűrő clickbait-pontszáma tényszerű címekre is magas, ezért kiszűrt cikknél nem jelenítjük meg -->
                            {#if elemzes.clickbait !== undefined && elemzes.clickbait !== null && !eloszurtE(elemzes.hasznalt_modell)}
                                {#if elemzes.clickbait >= 71}
                                    <Badge color="yellow" class="font-semibold">Clickbait</Badge>
                                {:else if elemzes.clickbait >= 31}
                                    <Badge color="yellow">Hatásvadász cím</Badge>
                                {:else}
                                    <Badge color="dark">Tényszerű cím</Badge>
                                {/if}
                            {/if}
                        </div>

                        <p class="font-normal text-gray-700 dark:text-gray-400 leading-relaxed">
                            {elemzes.osszefoglalo}
                        </p>
                    </div>

                    <Button href={biztonsagosHref(elemzes.hir.url)} target="_blank" rel="noopener noreferrer" color="alternative" class="w-full mt-4 font-semibold">
                        Cikk megnyitása
                    </Button>
                </Card>
        {/each}

        {#if konkurenciaCikkek.length > visibleCount}
            <div class="col-span-full flex justify-center mt-6 mb-4">
                <Button color="alternative" size="lg" class="font-semibold" on:click={() => visibleCount += 6}>
                    További hírek ({konkurenciaCikkek.length - visibleCount})
                </Button>
            </div>
        {/if}

        {#if konkurenciaCikkek.length === 0 && !elsoLepesekLatszik}
            <Card size="xl" class="col-span-full w-full max-w-none py-12 text-center shadow-sm">
                <h2 class="mb-2 text-xl font-bold text-gray-900 dark:text-white">Nincs a szűrésnek megfelelő hír</h2>
                <p class="mx-auto mb-6 max-w-xl text-gray-500 dark:text-gray-400">
                    Válassz másik témakört, vagy módosítsd a keresést. A híreket 7 napig őrizzük meg.
                </p>
                <div><Button href="?kategoria=osszes" color="blue" class="font-semibold">Összes hír mutatása</Button></div>
            </Card>
        {/if}

    </div>
</div>
