<script lang="ts">
    // Titkos érték (API kulcs, webhook, azonosító) megadása.
    // A mentett érték SOHA nem jut el a böngészőbe, csak az, hogy van-e beállítva. A mező ezért mindig üresen indul:
    // üresen hagyva a mentett érték marad, kitöltve lecserélődik, törölni külön gombbal lehet.
    import { Label, Input, Badge, Button } from 'flowbite-svelte';

    export let nev: string;
    export let cimke: string;
    export let beallitva = false;
    export let placeholder = '';
    export let megjegyzes = '';
    // Sikeres mentés után a szülő megnöveli, ettől a mező kiürül
    export let mentesek = 0;

    let ertek = '';
    let torles = false;

    function alaphelyzet(_mentesek: number) {
        ertek = '';
        torles = false;
    }
    $: alaphelyzet(mentesek);
</script>

<div>
    <div class="mb-2 flex flex-wrap items-center gap-2">
        <Label for={nev}>{cimke}</Label>
        {#if megjegyzes}<span class="text-xs text-gray-500 dark:text-gray-400">({megjegyzes})</span>{/if}
        {#if torles}
            <Badge color="red">Mentéskor törlődik</Badge>
        {:else if beallitva}
            <Badge color="green">Beállítva</Badge>
        {:else}
            <Badge color="dark">Nincs megadva</Badge>
        {/if}
    </div>
    <div class="flex gap-2">
        <!-- A new-password megakadályozza, hogy a böngésző a mentett belépési jelszót írja be ide -->
        <Input
            type="password"
            id={nev}
            name={nev}
            autocomplete="new-password"
            spellcheck="false"
            disabled={torles}
            placeholder={beallitva ? 'Új érték megadása a cseréhez' : placeholder}
            bind:value={ertek}
        />
        {#if beallitva}
            <Button type="button" color="alternative" size="sm" class="shrink-0" aria-label={torles ? `${cimke}: törlés visszavonása` : `${cimke} törlése`} on:click={() => { torles = !torles; ertek = ''; }}>
                {torles ? 'Mégse' : 'Törlés'}
            </Button>
        {/if}
    </div>
    {#if torles}<input type="hidden" name="torles_{nev}" value="true" />{/if}
    <slot />
</div>
