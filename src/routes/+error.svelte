<script lang="ts">
    import { page } from '$app/stores';
    import { Card, Button } from 'flowbite-svelte';
    import { ArrowLeftOutline } from 'flowbite-svelte-icons';
</script>

<div class="min-h-screen flex flex-col items-center justify-center p-4 bg-gray-50 dark:bg-gray-900">
    <Card size="lg" class="text-center shadow-sm border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-800">
        
        <h1 class="text-6xl font-extrabold text-gray-900 dark:text-white mb-4">
            {$page.status}
        </h1>
        
        <h2 class="text-2xl font-bold text-gray-800 dark:text-gray-200 mb-4">
            {#if $page.status === 404}
                Ez az oldal nem található
            {:else if $page.status === 403}
                Ehhez az oldalhoz nincs jogosultságod
            {:else if $page.status === 500}
                Szerverhiba történt
            {:else}
                Hiba történt
            {/if}
        </h2>
        
        <p class="text-gray-500 dark:text-gray-400 mb-8 max-w-md mx-auto">
            {#if $page.status === 404}
                Ellenőrizd a címet, vagy indulj el a kezdőlapról.
            {:else}
                {$page.error?.message || 'Próbáld újra néhány perc múlva.'}
            {/if}
        </p>
        
        <div class="flex justify-center">
            <Button href="/" color="blue" size="lg" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 font-semibold">
                <ArrowLeftOutline class="w-5 h-5" />
                Vissza a kezdőlapra
            </Button>
        </div>
        
    </Card>
</div>