<!-- src/routes/checkout/+page.svelte -->
<script lang="ts">
    import { Button, Card } from 'flowbite-svelte';
    import { ShieldCheckSolid, ArrowLeftOutline, CreditCardSolid, CheckCircleSolid } from 'flowbite-svelte-icons';
    import { page } from '$app/stores';
    import { formatDate } from '$lib/utils/format-date';
    import { megjelenitettCsomag } from '$lib/csomagok';

    // "2026. november 23" – a "-ig" toldalékkal: "2026. november 23-ig"
    const datum = (d: Date | string) => formatDate('%Y. $M %d', d);

    export let data;
</script>

<svelte:head>
    <title>Előfizetés – News Trends</title>
</svelte:head>

<div class="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4">
    <Card size="md" class="shadow-xl border border-gray-200 dark:border-gray-700 p-6 md:p-8">
        
        <!-- Vissza gomb -->
        <a href="/settings?tab=elofizetes" class="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 dark:hover:text-white transition-colors mb-6">
            <ArrowLeftOutline class="w-4 h-4" /> Vissza a csomagokhoz
        </a>

        <!-- Csomag részletei -->
        <div class="text-center border-b border-gray-100 dark:border-gray-700 pb-6 mb-6">
            <h1 class="text-2xl font-extrabold text-gray-900 dark:text-white mt-3">
                {data.packageDetails.name}
            </h1>
            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Fiók: <span class="font-medium text-gray-700 dark:text-gray-300">{data.packageDetails.email}</span>
            </p>
            <div class="mt-4 flex items-baseline justify-center gap-1">
                <span class="text-4xl font-black text-gray-950 dark:text-white">
                    {data.packageDetails.price.toLocaleString('hu-HU')} Ft
                </span>
                <span class="text-gray-500 text-sm">/ {data.packageDetails.idoszakNap} nap</span>
            </div>
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">Egyszeri, előre fizetett díj – nincs automatikus megújítás és rejtett terhelés.</p>
        </div>

        <!-- ÉRVÉNYESSÉG ELŐNÉZET -->
        <div class="mb-6 p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-sm text-blue-900 dark:text-blue-200">
            <p>A fizetés után a csomag <b>{datum(data.packageDetails.ujLejarat)}</b>-ig lesz érvényes.</p>
            {#if data.packageDetails.jovairtNap > 0}
                <p class="mt-1 text-xs">
                    A jelenlegi csomagod hátralévő ideje ({data.packageDetails.jelenlegiLejarat ? datum(data.packageDetails.jelenlegiLejarat) : ''}-ig) értékarányosan jóváírásra kerül: +{data.packageDetails.jovairtNap} nap.
                </p>
            {/if}
        </div>

        {#if $page.url.searchParams.get('canceled')}
            <div class="p-4 mb-6 text-sm text-amber-800 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
                <b>A fizetés megszakadt, nem történt levonás.</b> Alább újra elindíthatod.
            </div>
        {/if}

        <!-- Előnyök emlékeztető -->
        <div class="space-y-3 text-sm text-gray-600 dark:text-gray-300 mb-8 bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl">
            <p class="font-semibold text-gray-900 dark:text-white mb-2">A csomag tartalma:</p>
            {#each megjelenitettCsomag(data.packageDetails.tier).funkciok as funkcio}
                <div class="flex items-center gap-2"><CheckCircleSolid class="h-4 w-4 shrink-0 text-blue-600" /> {funkcio}</div>
            {/each}
        </div>

        <!-- STRIPE ÁTIRÁNYÍTÓ GOMB -->
        <!-- Nincs use:enhance, így a böngésző natívan el tud navigálni a külső Stripe oldalra -->
        <form method="POST" action="?/processPayment">
            <input type="hidden" name="tier" value={data.packageDetails.tier} />
            <Button type="submit" color="blue" size="xl" class="w-full text-base font-bold flex items-center justify-center gap-2">
                <CreditCardSolid class="w-5 h-5" />
                Tovább a biztonságos fizetésre
            </Button>
        </form>

        <div class="mt-6 text-center text-xs text-gray-400 space-y-1">
            <p class="flex items-center justify-center gap-1">
                <ShieldCheckSolid class="w-4 h-4 text-green-500" /> 
                A fizetést a 256 bites titkosítású <b>Stripe</b> kezeli.
            </p>
            <p>A kártyaadatok soha nem érintik a mi szerverünket.</p>
        </div>

    </Card>
</div>
