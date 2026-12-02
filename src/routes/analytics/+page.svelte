<script lang="ts">
    import { biztonsagosHref } from '$lib/biztonsagosUrl';
    import { Card, Badge, Button, Chart } from 'flowbite-svelte';
    import { ExclamationCircleSolid } from 'flowbite-svelte-icons';
    import { onMount, onDestroy } from 'svelte';

    export let data;

    let labelObserver: MutationObserver | null = null;
    let themeObserver: MutationObserver | null = null;

    function applyLabelColor() {
    const isDark = document.documentElement.classList.contains('dark');
    const color = isDark ? '#D1D5DB' : '#111827';

    document.querySelectorAll('.apexcharts-datalabel-label').forEach((el) => {
        const svgEl = el as SVGElement;
            if (svgEl.getAttribute('style') !== `fill: ${color} !important`) {
                svgEl.setAttribute('style', `fill: ${color} !important`);
            }
        });
    }

    function fixDonutLabel() {
        setTimeout(() => {
            applyLabelColor();

            if (!labelObserver) {
                const chartCanvas = document.querySelector('.apexcharts-canvas');
                if (chartCanvas) {
                    labelObserver = new MutationObserver(applyLabelColor);
                    labelObserver.observe(chartCanvas, {
                        subtree: true,
                        attributes: true,
                        attributeFilter: ['fill', 'style']
                    });
                }
            }
        }, 50);
    }

        onMount(() => {
            themeObserver = new MutationObserver(() => fixDonutLabel());
            themeObserver.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ['class']
            });
        });

        onDestroy(() => {
            labelObserver?.disconnect();
            themeObserver?.disconnect();
        });
    
    // --- 1. GRAFIKON: HANGULAT (FÁNK DIAGRAM) ---
    $: donutOptions = {
        series: [data.stat.POZITIV, data.stat.NEGATIV, data.stat.SEMLEGES],
        colors: ['#31C48D', '#F05252', '#9CA3AF'],
        chart: {
            height: 320,
            type: 'donut' as 'donut',
            fontFamily: 'Inter, sans-serif',
            foreColor: '#E5E7EB',
            events: {
                mounted: () => fixDonutLabel(),
                updated: () => fixDonutLabel(),
            }
        },
        stroke: {
            colors: ['transparent'],
            lineCap: 'round' as 'round',
        },
        plotOptions: {
            pie: {
                donut: {
                    size: '70%',
                    labels: {
                        show: true,
                        name: {
                            show: true,
                            fontFamily: 'Inter, sans-serif',
                            offsetY: 20,
                            color: '#D1D5DB' 
                        },
                        total: {
                            showAlways: true,
                            show: true,
                            label: 'Összes hír',
                            fontFamily: 'Inter, sans-serif',
                            color: '#D1D5DB', 
                            formatter: function (w: any) {
                                return data.elemzettDarab + " db"
                            },
                        },
                        value: {
                            show: true,
                            fontFamily: 'Inter, sans-serif',
                            offsetY: -20,
                            color: '#FFFFFF', 
                            formatter: function (value: string) {
                                return value + " db"
                            },
                        },
                    },
                },
            },
        },
        labels: ['Pozitív', 'Negatív', 'Semleges'],
        dataLabels: {
            enabled: false,
        },
        // Az ApexCharts jelmagyarázatának szövegét a Flowbite stílusa elrejti, ezért saját készül a diagram alatt
        legend: { show: false },
        tooltip: { enabled: false },
        states: { hover: { filter: { type: 'none' } } }
    };

    // --- 2. GRAFIKON: HÍRÉRTÉK (OSZLOPDIAGRAM) ---
    $: barOptions = {
        series: [{
            name: 'Hírek száma',
            data: [data.hirertekMegoszlas.kiemelkedo, data.hirertekMegoszlas.normal, data.hirertekMegoszlas.alacsony]
        }],
        chart: {
            type: 'bar' as 'bar',
            height: 320,
            fontFamily: 'Inter, sans-serif',
            toolbar: { show: false },
            foreColor: '#9CA3AF'
        },
        plotOptions: {
            bar: {
                horizontal: false,
                columnWidth: '45%', 
                borderRadius: 4,
                distributed: true 
            },
        },
        tooltip: { enabled: false },
        states: {
            hover: { filter: { type: 'darken', value: 0.9 } }, // Finomabb hover effekt
        },
        stroke: { show: true, width: 0, colors: ['transparent'] },
        grid: {
            show: true,
            strokeDashArray: 4,
            padding: { left: 2, right: 2, top: -14 },
            borderColor: '#374151' 
        },
        dataLabels: { enabled: false },
        legend: { show: false },
        colors: ['#2563EB', '#93C5FD', '#9CA3AF'], // ugyanaz a logika, mint a Hírek oldalon: kék = kiemelt, szürke = alacsony
        xaxis: {
            categories: ['Kiemelt (71+)', 'Normál (31–70)', 'Alacsony (0–30)'],
            labels: {
                style: {
                    colors: ['#9CA3AF', '#9CA3AF', '#9CA3AF'], 
                    fontFamily: 'Inter, sans-serif',
                    fontSize: '12px',
                    fontWeight: 600,
                },
            },
            axisBorder: { show: false },
            axisTicks: { show: false },
        },
        yaxis: {
            labels: {
                style: { colors: '#9CA3AF', fontFamily: 'Inter, sans-serif' },
                formatter: function (value: number) { return Math.round(value) + " db" }
            }
        },
    };
</script>

<svelte:head>
    <title>Statisztika – News Trends</title>
</svelte:head>

<div class="container mx-auto p-4 mt-8 max-w-5xl">
    <div class="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 class="text-3xl font-extrabold text-gray-900 dark:text-white">
            Statisztika
        </h1>
        {#if data.csvExport && data.osszesElemzes > 0}
            <Button href="/api/export/elemzesek" color="alternative" class="shrink-0 font-semibold" data-sveltekit-reload>CSV letöltése</Button>
        {/if}
    </div>

    {#if data.forrasok.length === 0}
        
        <Card size="xl" class="text-center shadow-sm dark:bg-gray-800 w-full max-w-none py-12 mt-8 border border-gray-200 dark:border-gray-700">
            <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-2">Még nincs hírforrásod</h2>
            <p class="text-gray-500 dark:text-gray-400 mb-6 max-w-xl mx-auto">
                A statisztika a saját forrásaid híreiből készül. Vegyél fel legalább egy hírportált vagy YouTube-csatornát.
            </p>
            <div><Button href="/settings?tab=forrasok" color="blue" class="font-semibold">Forrás hozzáadása</Button></div>
        </Card>

    {:else if data.osszesElemzes === 0}
        
        <Card size="xl" class="text-center shadow-sm dark:bg-gray-800 w-full max-w-none py-12 mt-8 border border-gray-200 dark:border-gray-700">
            <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-2">Az első elemzésre várunk</h2>
            <p class="text-gray-500 dark:text-gray-400 max-w-xl mx-auto">
                {data.forrasok.length} hírforrást figyelünk. A rendszer óránként gyűjti és elemzi a híreket, ha meg van adva az AI-kulcsod.
            </p>
        </Card>

    {:else}
        
        <div>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <Card class="text-center shadow-sm dark:bg-gray-800">
                    <h5 class="text-lg font-bold text-gray-500 dark:text-gray-400 mb-2">Elemzett hírek</h5>
                    <span class="text-5xl font-extrabold text-gray-900 dark:text-white">{data.elemzettDarab}</span>
                    <p class="text-sm mt-2 text-gray-500 dark:text-gray-400">
                        {data.eloszurtDarab > 0 ? `További ${data.eloszurtDarab} cikket az előszűrő kiszűrt, ezek nem számítanak bele a statisztikába` : 'Az utolsó 7 nap megőrzött hírei'}
                    </p>
                </Card>

                <Card class="text-center shadow-sm dark:bg-gray-800">
                    <h5 class="text-lg font-bold text-gray-500 dark:text-gray-400 mb-2">Átlagos hírérték</h5>
                    <span class="text-5xl font-extrabold text-gray-900 dark:text-white">{data.atlagosHirertek} <span class="text-2xl">/100</span></span>
                    <p class="text-sm mt-2 text-gray-500 dark:text-gray-400">Az elemzett híreid számtani átlaga</p>
                </Card>

                <Card class="text-center shadow-sm dark:bg-gray-800">
                    <h5 class="text-lg font-bold text-gray-500 dark:text-gray-400 mb-2">Hírforrások</h5>
                    <span class="text-5xl font-extrabold text-gray-900 dark:text-white">{data.forrasok.length}</span>
                    <p class="text-sm mt-2 text-gray-500 dark:text-gray-400">RSS- és YouTube-források összesen</p>
                </Card>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                <Card class="shadow-sm dark:bg-gray-800 w-full max-w-none">
                    <div class="flex justify-between items-start mb-4">
                        <h5 class="text-xl font-bold leading-none text-gray-900 dark:text-white pb-2 border-b border-gray-200 dark:border-gray-700 w-full">Hangulat szerinti megoszlás</h5>
                    </div>
                    <Chart options={donutOptions} />
                    <ul class="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-gray-700 dark:text-gray-300">
                        {#each donutOptions.labels as nev, i}
                            <li class="flex items-center gap-2">
                                <span class="h-3 w-3 rounded-full" style="background-color: {donutOptions.colors[i]}"></span>
                                {nev}: {donutOptions.series[i]}
                            </li>
                        {/each}
                    </ul>
                </Card>

                <Card class="shadow-sm dark:bg-gray-800 w-full max-w-none">
                    <h5 class="text-xl font-bold leading-none text-gray-900 dark:text-white mb-4 pb-2 border-b border-gray-200 dark:border-gray-700 w-full flex items-center gap-2">
                        Hírérték szerinti megoszlás
                    </h5>
                    <Chart options={barOptions} />
                </Card>
            </div>

            <Card size="xl" class="shadow-sm dark:bg-gray-800 w-full max-w-none">
                <h5 class="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                    Begyűjtött hírek forrásonként
                </h5>
                
                <div class="flex flex-wrap gap-4">
                    {#each data.forrasok as forras}
                        <div class="flex-1 min-w-[280px] p-4 rounded-lg border {forras.hiba_szamlalo && forras.hiba_szamlalo > 0 ? 'border-yellow-400 dark:border-yellow-600 bg-yellow-50 dark:bg-yellow-900/20' : 'border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900'} flex justify-between items-center">
                            <div>
                                <div class="flex items-center gap-2">
                                    <p class="font-bold text-gray-900 dark:text-white">{forras.forras_nev || 'Ismeretlen forrás'}</p>
                                    {#if forras.hiba_szamlalo && forras.hiba_szamlalo > 0}
                                        <Badge color="yellow" class="flex items-center gap-1" title={forras.utolso_hiba || 'Hiba történt a letöltéskor'}>
                                            <ExclamationCircleSolid class="w-3 h-3" /> Hiba!
                                        </Badge>
                                    {/if}
                                </div>
                                <a href={biztonsagosHref(forras.forras_url)} target="_blank" rel="noopener noreferrer" class="text-xs text-blue-500 hover:underline break-all">{forras.forras_url}</a>
                            </div>
                            <span class="whitespace-nowrap bg-blue-100 text-blue-800 text-sm font-medium px-2.5 py-0.5 rounded dark:bg-blue-900 dark:text-blue-300 ml-3">
                                {forras._count.hirek} hír
                            </span>
                        </div>
                    {/each}
                </div>
            </Card>
        </div>
    {/if}
</div>
