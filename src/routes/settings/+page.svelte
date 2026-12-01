<script lang="ts">
    import { enhance } from '$app/forms'; 
    import { page } from '$app/stores'; 
    import { Card, Input, Label, Button, Alert, Select, Toggle, Badge, Modal, Tabs, TabItem, Table, TableBody, TableBodyCell, TableBodyRow, TableHead, TableHeadCell, Checkbox, Textarea } from 'flowbite-svelte';
    import { InfoCircleSolid, LockSolid, BellSolid, GlobeSolid, EditOutline, TrashBinOutline, UserCircleSolid, AdjustmentsVerticalSolid, CreditCardSolid, CheckCircleSolid, CloseCircleSolid, ExclamationCircleOutline } from 'flowbite-svelte-icons';
    import { formatDate } from '$lib/utils/format-date';
    import { ALAPERTELMEZETT_MODELLEK } from '$lib/aiModellek';
    import { hatralevoNapok } from '$lib/csomagok';
    import { biztonsagosHref } from '$lib/biztonsagosUrl';
    import { ALAP_SZEMPONTOK, MAX_SZEMPONT_HOSSZ, SZEMPONT_SABLONOK } from '$lib/hirertekSzempontok';

    export let data;
    export let form;

    // A gap analízis (konkurenciafigyelés) magyarázata a "Saját forrás" kapcsolókhoz
    const GAP_MAGYARAZAT = 'Ha megjelölöd a saját médiumodat, értesítünk, ha a konkurencia olyan hírt hoz le, amit ti még nem (Gap analízis), a Hírek oldalon pedig „Hiányzó hír” jelzést kapnak ezek a cikkek. Saját forrás nélkül ez a funkció ki van kapcsolva.';

    // A rendszer Telegram botjának felhasználóneve (a TELEGRAM_BOT_TOKEN ehhez a bothoz tartozik)
    const TELEGRAM_BOT = 'hirgyfigyelo_ai_bot';

    // --- URL PARAMÉTER FIGYELŐ ---
    $: isElofizetesTab = $page.url.searchParams.get('tab') === 'elofizetes';
    $: isForrasokTab = $page.url.searchParams.get('tab') === 'forrasok';

    let aiProviders = [
        { value: 'GROQ', name: 'Groq' },
        { value: 'OPENAI', name: 'OpenAI (ChatGPT)' },
        { value: 'GOOGLE', name: 'Google (Gemini)' },
        { value: 'ANTHROPIC', name: 'Anthropic (Claude)' }
    ];

    // Hol kérhető API kulcs az egyes szolgáltatóknál
    const kulcsIgenylesLinkek: Record<string, string> = {
        GROQ: 'https://console.groq.com/keys',
        OPENAI: 'https://platform.openai.com/api-keys',
        GOOGLE: 'https://aistudio.google.com/apikey',
        ANTHROPIC: 'https://console.anthropic.com/settings/keys'
    };

    let notificationChannels = [
        { value: 'EMAIL', name: 'E-mail üzenet' },
        { value: 'DISCORD', name: 'Discord Webhook' },
        { value: 'TELEGRAM', name: 'Telegram Bot' }
    ];

    // Riasztási Kategóriák
    const elerhetoKategoriak = [
        { id: 'politika', nev: '🏛️ Politika & Belföld' },
        { id: 'gazdasag', nev: '💼 Gazdaság' },
        { id: 'kulfold', nev: '🌍 Külföld' },
        { id: 'tech', nev: '💻 Tech & Tudomány' },
        { id: 'sport', nev: '⚽ Sport' }
    ];

    let sourceTypes = [
        { value: 'RSS', name: 'Hagyományos Weboldal (RSS)' },
        { value: 'YOUTUBE', name: 'YouTube Csatorna' }
    ];

    let selectedProvider = data.felhasznalo?.ai_provider || 'GROQ';
    let selectedChannel = data.felhasznalo?.preferalt_csatorna || 'EMAIL';
    
    let selectedKategoriak: string[] = data.felhasznalo?.feliratkozott_kategoriak || [];
    
    let selectedSourceType = 'RSS'; 
    let isOwnSourceChecked = false;

    let torlesModalNyitva = false;

    // --- HÍRÉRTÉK-SZEMPONTOK (a prompt szerkeszthető része) ---
    const egysegesit = (s: string) => s.replace(/\r\n/g, '\n').trim();
    let mentettSzempontok: string = data.felhasznalo?.hirertek_szempontok || ALAP_SZEMPONTOK;
    let szempontok = mentettSzempontok;
    let szempontMentes = false;
    $: egyediSzempontok = egysegesit(mentettSzempontok) !== egysegesit(ALAP_SZEMPONTOK);
    $: szempontValtozott = egysegesit(szempontok) !== egysegesit(mentettSzempontok);
    $: szempontTulHosszu = egysegesit(szempontok).length > MAX_SZEMPONT_HOSSZ;
    $: vanJevKulcs = !!data.felhasznalo?.jev_api_key;

    let editModalOpen = false;
    let editingSource: any = null;
    let editFormData = {
        id: 0,
        forras_nev: '',
        forras_url: '',
        rss_url: '',
        szuro_kifejezesek: '',
        is_own_source: false
    };

    function openEditModal(forras: any) {
        editingSource = forras;
        editFormData = {
            id: forras.id,
            forras_nev: forras.forras_nev,
            forras_url: forras.forras_url,
            rss_url: forras.rss_url || '',
            szuro_kifejezesek: forras.szuro_kifejezesek || '',
            is_own_source: forras.is_own_source || false
        };
        editModalOpen = true;
    }

    function removeEditModal() {
        editModalOpen = false;
        editingSource = null;
    }
</script>

<svelte:head>
    <title>Beállítások – News Trends</title>
</svelte:head>

<div class="container mx-auto p-4 mt-8 max-w-4xl">
    <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
        <h1 class="text-3xl font-extrabold text-gray-900 dark:text-white flex items-center gap-3">
            Vezérlőpult & Beállítások
        </h1>
        <Badge color={data.felhasznalo?.subscription_tier === 'pro' ? 'purple' : data.felhasznalo?.subscription_tier === 'enterprise' ? 'indigo' : 'dark'} large class="px-4 py-2 text-sm font-bold uppercase tracking-wide">
            Csomag: {data.felhasznalo?.subscription_tier || 'starter'}
        </Badge>
    </div>


    {#if form?.message && !form?.torlesKerve}
        <Alert color={form.success ? 'green' : 'red'} class="mb-6 animate-fade-in">
            <InfoCircleSolid slot="icon" class="w-4 h-4" />
            <span class="font-medium">{form.message}</span>
        </Alert>
    {/if}

    <Tabs style="underline" class="mb-6">
        
        <TabItem open={!isElofizetesTab && !isForrasokTab}>
            <div slot="title" class="flex items-center gap-2"><UserCircleSolid size="sm"/> AI & Riasztások</div>
            <Card size="xl" class="shadow-lg dark:bg-gray-800 w-full max-w-none mt-4">
                
                <form method="POST" action="?/saveSettings" use:enhance class="space-y-8">
                    <div>
                        <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-2">Mesterséges Intelligencia és API Kulcsok</h3>
                        <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                            Válaszd ki a preferált AI modellt és add meg a saját kulcsodat a rendszerhez (BYOK). Saját AI API kulcs nélkül a rendszer nem végez hírelemzést.
                        </p>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                            <div>
                                <Label for="ai_provider" class="mb-2">AI Szolgáltató</Label>
                                <Select id="ai_provider" name="ai_provider" items={aiProviders} bind:value={selectedProvider} />
                            </div>
                            <div>
                                <Label for="api_key" class="mb-2 flex items-center gap-2">
                                    <LockSolid class="w-4 h-4 text-gray-500" /> AI API Kulcs <span class="text-red-500 text-xs font-semibold">(kötelező az elemzéshez)</span>
                                </Label>
                                <Input
                                    type="text"
                                    id="api_key"
                                    name="api_key"
                                    placeholder="Illeszd be a választott AI szolgáltató API kulcsát"
                                    value={data.felhasznalo?.api_key ?? ''}
                                />
                                <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                                    Kulcsot itt kérhetsz:
                                    <a href={kulcsIgenylesLinkek[selectedProvider]} target="_blank" rel="noopener noreferrer" class="font-medium text-blue-600 hover:underline dark:text-blue-400">{kulcsIgenylesLinkek[selectedProvider]?.replace('https://', '')}</a>
                                </p>
                            </div>

                            <div class="md:col-span-2">
                                <Label for="ai_modell" class="mb-2">AI Modell <span class="text-xs font-normal text-gray-500">(opcionális)</span></Label>
                                <Input
                                    type="text"
                                    id="ai_modell"
                                    name="ai_modell"
                                    placeholder={`Alapértelmezett: ${ALAPERTELMEZETT_MODELLEK[selectedProvider as keyof typeof ALAPERTELMEZETT_MODELLEK] ?? ''}`}
                                    value={data.felhasznalo?.ai_modell ?? ''}
                                />
                                <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                                    Hagyd üresen az ajánlott modellhez. Akkor írj be egyedi modellnevet, ha a szolgáltató kivezette az alapértelmezettet, vagy másikat szeretnél használni.
                                </p>
                            </div>

                            <div class="md:col-span-2">
                                <Label for="jev_api_key" class="mb-2 flex items-center gap-2">
                                    <LockSolid class="w-4 h-4 text-gray-500" /> Jev API Kulcs – előszűrés <span class="text-xs font-normal text-gray-500">(opcionális)</span>
                                </Label>
                                <Input
                                    type="text"
                                    id="jev_api_key"
                                    name="jev_api_key"
                                    placeholder="Hagyd üresen, ha nem szeretnél előszűrést"
                                    value={data.felhasznalo?.jev_api_key ?? ''}
                                />
                                <p class="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                                    A TypeSafe Jev modellje előre kiszűri a nagyon alacsony hírértékű cikkeket (pl. bulvár, recept, programajánló), így ezekre nem fogy az AI szolgáltatód kerete. A figyelt kulcsszavakat tartalmazó cikkeket sosem szűri ki.
                                    Kulcsot itt kérhetsz: <a href="https://console.typesafe.ai/" target="_blank" rel="noopener noreferrer" class="font-medium text-blue-600 hover:underline dark:text-blue-400">console.typesafe.ai</a>
                                </p>
                            </div>

                            <div class="md:col-span-2 mt-2">
                                <Label for="youtube_api_key" class="mb-2 flex items-center gap-2">
                                    <LockSolid class="w-4 h-4 text-gray-500" /> YouTube API Kulcs
                                </Label>
                                <Input 
                                    type="text" 
                                    id="youtube_api_key" 
                                    name="youtube_api_key" 
                                    placeholder="Enyém használata... Írd felül újak mentéséhez" 
                                    value={data.felhasznalo?.youtube_api_key ?? ''} 
                                />
                            </div>
                        </div>
                    </div>

                    <div class="border-t border-gray-200 dark:border-gray-700 pt-6">
                        <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                            <BellSolid class="w-5 h-5 text-indigo-500" /> Riasztási Beállítások
                        </h3>
                        <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                            Hogyan szóljon a rendszer, ha fontos hírt talál a konkurenciánál?
                        </p>

                        <div class="mb-4">
                            <Label for="preferalt_csatorna" class="mb-2">Elsődleges Értesítési Csatorna</Label>
                            <Select id="preferalt_csatorna" name="preferalt_csatorna" items={notificationChannels} bind:value={selectedChannel} />
                        </div>

                        <div class="animate-fade-in {selectedChannel !== 'DISCORD' ? 'hidden' : ''}">
                            <Label for="discord_webhook" class="mb-2 flex items-center gap-2">
                                <LockSolid class="w-4 h-4 text-gray-500" /> Discord Webhook URL
                            </Label>
                            <Input type="text" id="discord_webhook" name="discord_webhook" placeholder="https://discord.com/api/webhooks/..." value={data.felhasznalo?.discord_webhook ?? ''} />
                            <ol class="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-500 dark:text-gray-400">
                                <li>A Discord szervereden nyisd meg a kívánt csatorna beállításait (fogaskerék ikon).</li>
                                <li><b>Integrációk → Webhookok → Új webhook</b>.</li>
                                <li>Kattints a <b>Webhook URL másolása</b> gombra, és illeszd be ide.</li>
                            </ol>
                        </div>

                        <div class="animate-fade-in {selectedChannel !== 'TELEGRAM' ? 'hidden' : ''}">
                            <Label for="telegram_chat_id" class="mb-2 flex items-center gap-2">
                                <LockSolid class="w-4 h-4 text-gray-500" /> Telegram Chat ID
                            </Label>
                            <Input type="text" id="telegram_chat_id" name="telegram_chat_id" placeholder="pl. 123456789" value={data.felhasznalo?.telegram_chat_id ?? ''} />
                            <ol class="mt-3 list-decimal space-y-1 pl-5 text-sm text-gray-500 dark:text-gray-400">
                                <li>
                                    Nyisd meg a botunkat: <a href="https://t.me/{TELEGRAM_BOT}" target="_blank" rel="noopener noreferrer" class="font-medium text-blue-600 hover:underline dark:text-blue-400">@{TELEGRAM_BOT}</a>,
                                    és nyomj a <b>Start</b> gombra. <span class="text-amber-600 dark:text-amber-400">Enélkül a bot nem tud üzenetet küldeni neked!</span>
                                </li>
                                <li>
                                    A saját Chat ID-dat a <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer" class="font-medium text-blue-600 hover:underline dark:text-blue-400">@userinfobot</a>
                                    adja meg: írj neki bármit, és válaszul elküldi az <b>Id</b> számot.
                                </li>
                                <li>Másold be ide a számot, mentsd el a beállításokat, majd próbáld ki a <b>Riasztás Tesztelése</b> gombbal.</li>
                            </ol>
                        </div>

                        <div class="animate-fade-in {selectedChannel !== 'EMAIL' ? 'hidden' : ''}">
                            <p class="text-sm text-green-600 dark:text-green-400 font-medium bg-green-50 dark:bg-green-950/30 p-3 rounded-lg">
                                Az értesítéseket a fiókodhoz tartozó regisztrált e-mail címre küldjük automatikusan.
                            </p>
                        </div>
                        
                        <div class="mt-8 bg-gray-50 dark:bg-gray-900/50 p-5 rounded-xl border border-gray-200 dark:border-gray-700">
                            <Label class="mb-3 font-bold text-gray-900 dark:text-white text-base">Értesítési Témakörök (Miről kérsz riasztást?)</Label>
                            <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">Válaszd ki azokat a témákat, amikről értesítést szeretnél kapni. Témakör alapján csak a kiemelt hírértékű (71+ pontos), kritikus hírekről küldünk riasztást.</p>
                            
                            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                {#each elerhetoKategoriak as kat}
                                    <Checkbox name="feliratkozott_kategoriak" value={kat.id} bind:group={selectedKategoriak} class="p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-sm hover:bg-blue-50 dark:hover:bg-gray-700 cursor-pointer transition-colors">
                                        <span class="font-medium text-gray-900 dark:text-white ml-2">{kat.nev}</span>
                                    </Checkbox>
                                {/each}
                            </div>
                            {#if selectedKategoriak.length === 0}
                                <p class="text-xs text-amber-600 dark:text-amber-400 mt-3 font-medium flex items-center gap-1">
                                    <ExclamationCircleOutline class="w-4 h-4"/> Nincs kiválasztott témakör. Riasztást csak az egyedi kulcsszavaid, a bombahírek és a gap analízis alapján kapsz.
                                </p>
                            {/if}
                        </div>
                    </div>

                    <div class="pt-4">
                        <Button type="submit" color="blue" class="px-8 font-bold">
                            Beállítások Mentése
                        </Button>
                    </div>
                </form>

                <hr class="my-8 border-gray-200 dark:border-gray-700" />

                <div class="p-5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
                    <div class="flex flex-wrap items-center gap-2 mb-2">
                        <Label for="hirertek_szempontok" class="font-bold text-gray-900 dark:text-white text-base">Hírérték-szempontok (AI prompt)</Label>
                        {#if egyediSzempontok}<Badge color="purple">Egyedi</Badge>{:else}<Badge color="dark">Alapértelmezett</Badge>{/if}
                    </div>
                    <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                        Ez dönti el, kinek a szemszögéből pontozza az AI a hírek fontosságát (0–100). Alapból egy cégvezető vagy elemző szemével pontoz, ezért például a játékipari hírek alacsony pontot kapnak. Válassz egy sablont, vagy írd át, egészítsd ki a szöveget a saját érdeklődésed szerint.
                        A válasz formátuma, az összefoglaló és a clickbait-pontozás szabályai rögzítettek, azokat ez nem módosítja.
                    </p>

                    <div class="flex flex-wrap gap-2 mb-3">
                        {#each SZEMPONT_SABLONOK as sablon}
                            <Button type="button" size="xs" color={egysegesit(szempontok) === egysegesit(sablon.szoveg) ? 'blue' : 'alternative'} on:click={() => (szempontok = sablon.szoveg)}>
                                {sablon.nev}
                            </Button>
                        {/each}
                    </div>

                    <form method="POST" action="?/saveHirertekSzempontok" use:enhance={({ formData }) => {
                        szempontMentes = true;
                        const visszaallitas = formData.get('visszaallitas') === 'true';
                        return async ({ result, update }) => {
                            await update({ reset: false });
                            szempontMentes = false;
                            if (result.type === 'success') {
                                if (visszaallitas) szempontok = ALAP_SZEMPONTOK;
                                mentettSzempontok = szempontok;
                            }
                        };
                    }}>
                        <Textarea id="hirertek_szempontok" name="hirertek_szempontok" rows={10} bind:value={szempontok} class="font-mono text-xs leading-5" />
                        <div class="mt-1.5 flex flex-wrap justify-between gap-2 text-xs">
                            <span class={szempontTulHosszu ? 'text-red-600 dark:text-red-400 font-medium' : 'text-gray-500 dark:text-gray-400'}>
                                {egysegesit(szempontok).length} / {MAX_SZEMPONT_HOSSZ} karakter
                            </span>
                            {#if szempontValtozott}<span class="text-amber-600 dark:text-amber-400 font-medium">Nem mentett módosítás</span>{/if}
                        </div>

                        {#if vanJevKulcs && (egyediSzempontok || egysegesit(szempontok) !== egysegesit(ALAP_SZEMPONTOK))}
                            <p class="mt-3 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-3 rounded-lg">
                                Be van kapcsolva a Jev előszűrés. Az előszűrő nem látja ezeket a szempontokat, és üzleti nézőpontból szűr, így például a játékipari hírek egy része az AI-elemzés előtt kieshet. Egyedi nézőpontnál érdemes kikapcsolni (töröld a Jev kulcsot).
                            </p>
                        {/if}

                        <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
                            A módosítás a következő elemzésektől érvényes, a már kielemzett hírek pontszáma nem változik. A pontszám a riasztásokat is befolyásolja (témakör-riasztás 71 pont felett, bombahír).
                        </p>

                        <div class="mt-4 flex flex-wrap gap-2">
                            <Button type="submit" color="blue" size="sm" disabled={szempontMentes || szempontTulHosszu || !szempontValtozott}>
                                {szempontMentes ? 'Mentés...' : 'Szempontok mentése'}
                            </Button>
                            {#if egyediSzempontok}
                                <Button type="submit" name="visszaallitas" value="true" color="alternative" size="sm" disabled={szempontMentes}>
                                    Visszaállítás alapértelmezettre
                                </Button>
                            {/if}
                        </div>
                    </form>
                </div>

                <hr class="my-8 border-gray-200 dark:border-gray-700" />

                <div class="bg-indigo-50 dark:bg-indigo-900/20 p-5 rounded-xl border border-indigo-100 dark:border-indigo-800">
                    <Label class="mb-2 font-bold text-gray-900 dark:text-white text-base">Egyedi Riasztási Kulcsszavak</Label>
                    <p class="text-sm text-gray-500 dark:text-gray-400 mb-4">
                        Adj meg specifikus szavakat (pl. cégnevek, személyek). A robot azonnal értesít, ha ezek felbukkannak a médiában!
                    </p>
                    
                    <form method="POST" action="?/addKeyword" use:enhance class="flex gap-2 mb-4 max-w-lg">
                        <Input name="kulcsszo" placeholder="Pl. OTP, választás, adó..." required />
                        <Button type="submit" color="blue">Hozzáadás</Button>
                    </form>

                    <div class="flex flex-wrap gap-2">
                        {#each data.kulcsszavak as k}
                            <form method="POST" action="?/deleteKeyword" use:enhance class="inline-block">
                                <input type="hidden" name="id" value={k.id} />
                                <button type="submit" class="border-none bg-transparent p-0 m-0 outline-none">
                                    <Badge color="blue" class="cursor-pointer hover:bg-blue-200 dark:hover:bg-blue-900 transition-colors px-3 py-1.5 text-sm font-medium">
                                        {k.kulcsszo} <span class="ml-2 font-bold text-red-500 hover:text-red-700">✕</span>
                                    </Badge>
                                </button>
                            </form>
                        {:else}
                            <span class="text-sm text-gray-500 dark:text-gray-400 italic">Még nincsenek egyedi riasztási szavaid.</span>
                        {/each}
                    </div>
                </div>
                
                <div class="mt-6 pt-6 border-t border-gray-100 dark:border-gray-700/50 flex flex-wrap gap-4">
                    <form method="POST" action="?/testNotification" use:enhance class="inline">
                        <Button type="submit" color="alternative" class="flex items-center justify-center gap-2 font-semibold">
                            <BellSolid class="w-4 h-4 text-green-500" />
                            {#if selectedChannel === 'DISCORD'}
                                Teszt Discordra
                            {:else}
                                Riasztás Tesztelése
                            {/if}
                        </Button>
                    </form>
                </div>
            </Card>
        </TabItem>

        <TabItem open={isForrasokTab}>
            <div slot="title" class="flex items-center gap-2"><AdjustmentsVerticalSolid size="sm"/> Hírforrások ({data.forrasok?.length || 0})</div>
            <div class="mt-4 space-y-6">
                <h3 class="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                    <GlobeSolid class="w-5 h-5 text-green-500" /> Figyelt Hírforrások listája
                </h3>
                
                {#if data.forrasok && data.forrasok.length > 0}
                    <div class="grid grid-cols-1 gap-4">
                        {#each [...data.forrasok].sort((a, b) => (b.is_own_source ? 1 : 0) - (a.is_own_source ? 1 : 0)) as forras}
                            <div class="flex flex-col p-4 bg-white dark:bg-gray-800 rounded-xl border {forras.is_own_source ? 'border-green-500 ring-1 ring-green-500/50' : 'border-gray-200 dark:border-gray-700'} shadow-sm hover:shadow-md transition-all {!forras.aktiv ? 'opacity-50 grayscale-[30%]' : ''}">
                                <!-- Telefonon egymás alá kerül a leírás és a kezelőgombok, így a név és a hibaüzenet kifér -->
                                <div class="flex flex-col gap-3 w-full sm:flex-row sm:items-center sm:justify-between">
                                    <div class="min-w-0 flex-1">
                                        <div class="flex flex-wrap items-center gap-2 mb-1.5">
                                            <p class="font-bold text-gray-900 dark:text-white text-lg break-words min-w-0">{forras.forras_nev}</p>
                                            {#if forras.tipus === 'YOUTUBE'}<Badge color="red">YouTube</Badge>
                                            {:else}<Badge color="dark">RSS</Badge>{/if}
                                            {#if forras.is_own_source}<Badge color="green">Saját</Badge>{/if}
                                            <!-- FORRÁS ÁLLAPOTA -->
                                            {#if forras.kikapcsolas_oka === 'ADMIN'}
                                                <Badge color="red">Adminisztrátor kikapcsolta</Badge>
                                            {:else if forras.kikapcsolas_oka === 'AUTO'}
                                                <Badge color="yellow">Tartós hiba miatt kikapcsolva</Badge>
                                            {:else if !forras.aktiv}
                                                <Badge color="purple">Inaktív</Badge>
                                            {:else if forras.hiba_szamlalo > 0}
                                                <Badge color="red">Hiba ({forras.hiba_szamlalo}×)</Badge>
                                            {:else if forras.utolso_frissites}
                                                <Badge color="green">Működik</Badge>
                                            {:else}
                                                <Badge color="dark">Első frissítésre vár</Badge>
                                            {/if}
                                        </div>
                                        <a href={biztonsagosHref(forras.forras_url)} target="_blank" rel="noopener noreferrer" class="text-sm text-blue-600 dark:text-blue-400 hover:underline truncate block max-w-full">
                                            {forras.forras_url}
                                        </a>
                                        {#if forras.utolso_frissites}
                                            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">Utolsó sikeres frissítés: {formatDate('%Y. $m. %d. %H:%I', forras.utolso_frissites)}</p>
                                        {/if}
                                        {#if forras.utolso_hiba && (forras.hiba_szamlalo > 0 || forras.kikapcsolas_oka)}
                                            <p class="mt-1 text-xs text-red-600 dark:text-red-400 break-words">Hiba: {forras.utolso_hiba}</p>
                                        {/if}
                                        {#if forras.kikapcsolas_oka === 'AUTO'}
                                            <p class="mt-1 text-xs text-amber-600 dark:text-amber-400">Javítsd ki a forrás címét a ceruza ikonnal, majd kapcsold vissza.</p>
                                        {:else if forras.kikapcsolas_oka === 'ADMIN'}
                                            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">A visszakapcsoláshoz vedd fel velünk a kapcsolatot.</p>
                                        {/if}
                                    </div>
                                    <div class="flex items-center gap-3 border-t border-gray-200 pt-3 dark:border-gray-700 sm:ml-4 sm:border-l sm:border-t-0 sm:py-1 sm:pl-4 sm:pt-1">
                                        <form method="POST" action="?/toggleSource" use:enhance class="flex items-center" title={forras.kikapcsolas_oka === 'ADMIN' ? 'Adminisztrátor kapcsolta ki' : 'Ki/Be kapcsolás'}>
                                            <input type="hidden" name="id" value={forras.id} />
                                            <Toggle color="green" size="small" checked={forras.aktiv} disabled={forras.kikapcsolas_oka === 'ADMIN'} on:change={(e) => (e.target as HTMLElement)?.closest('form')?.requestSubmit()} class="cursor-pointer" />
                                        </form>
                                        <Button type="button" size="xs" color="light" class="p-2 border-gray-300 dark:border-gray-600 hover:text-blue-600" aria-label="Forrás szerkesztése" title="Szerkesztés" on:click={() => openEditModal(forras)}>
                                            <EditOutline class="w-4 h-4" />
                                        </Button>
                                        <form method="POST" action="?/deleteSource" use:enhance class="inline">
                                            <input type="hidden" name="id" value={forras.id} />
                                            <Button type="submit" color="light" size="xs" class="p-2 border-gray-300 dark:border-gray-600 text-red-600 hover:bg-red-50" aria-label="Forrás törlése" title="Törlés">
                                                <TrashBinOutline class="w-4 h-4" />
                                            </Button>
                                        </form>
                                    </div>
                                </div>
                                {#if forras.szuro_kifejezesek}
                                    <div class="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700/50">
                                        <div class="flex flex-wrap gap-1.5">
                                            {#each forras.szuro_kifejezesek.split(',') as filter}
                                                <Badge color="indigo">{filter.trim()}</Badge>
                                            {/each}
                                        </div>
                                    </div>
                                {/if}
                            </div>
                        {/each}
                    </div>
                {:else}
                    <p class="text-sm text-gray-500 dark:text-gray-400 italic mb-8 bg-gray-50 dark:bg-gray-800 p-4 rounded-xl text-center border border-dashed border-gray-300">Még nem adtál hozzá hírforrást.</p>
                {/if}

                <form method="POST" action="?/addSource" use:enhance class="bg-gray-50 dark:bg-gray-900 p-6 rounded-xl border border-gray-200 dark:border-gray-700 shadow-inner">
                    <h4 class="font-semibold text-lg text-gray-900 dark:text-white mb-5">Új forrás hozzáadása</h4>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-5 mb-5">
                        <div class="md:col-span-2">
                            <Label for="tipus" class="mb-2 font-medium">Forrás Típusa</Label>
                            <Select id="tipus" name="tipus" items={sourceTypes} bind:value={selectedSourceType} />
                        </div>
                        <div>
                            <Label for="forras_nev" class="mb-2 font-medium">Forrás Neve</Label>
                            <Input type="text" id="forras_nev" name="forras_nev" required placeholder="Pl. Telex" />
                        </div>
                        <div>
                            <Label for="forras_url" class="mb-2 font-medium">URL</Label>
                            <Input type="text" id="forras_url" name="forras_url" required placeholder="https://... vagy @csatorna" />
                        </div>
                        {#if selectedSourceType === 'RSS'}
                            <div class="md:col-span-2 animate-fade-in">
                                <Label for="rss_url" class="mb-2 font-medium">RSS link (ha üres, automatikusan keressük)</Label>
                                <Input type="url" id="rss_url" name="rss_url" placeholder="https://telex.hu/rss" />
                                <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">Ha üresen hagyod, a weboldal címéből automatikusan megkeressük. Mentéskor ellenőrizzük, hogy olvasható-e.</p>
                            </div>
                        {/if}
                        <div class="md:col-span-2 animate-fade-in">
                            <Label for="szuro_kifejezesek" class="mb-2 font-medium">Szűrendő szlogenek (Opcionális, vesszővel elválasztva)</Label>
                            <Input id="szuro_kifejezesek" name="szuro_kifejezesek" placeholder="pl.: Iratkozz fel, Támogasd te is" />
                        </div>
                        <div class="md:col-span-2 mt-2 bg-white dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
                            <Toggle bind:checked={isOwnSourceChecked} color="green" class="font-medium text-gray-900 dark:text-gray-300">
                                Ez az én SAJÁT forrásom (Ezzel akarom összehasonlítani a konkurenciát)
                            </Toggle>
                            <input type="hidden" name="is_own_source" value={isOwnSourceChecked} />
                            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">{GAP_MAGYARAZAT}</p>
                        </div>
                    </div>
                    <Button type="submit" color="green" class="w-full sm:w-auto px-6 font-bold">+ Hozzáadás a listához</Button>
                </form>
            </div>
        </TabItem>

        <TabItem>
            <div slot="title" class="flex items-center gap-2"><BellSolid size="sm"/> Értesítési Napló</div>
            <div class="mt-4 bg-white dark:bg-gray-800 rounded-xl shadow border border-gray-100 dark:border-gray-700 overflow-hidden">
                <Table hoverable>
                    <TableHead class="bg-gray-50 dark:bg-gray-700">
                        <TableHeadCell>Időpont</TableHeadCell>
                        <TableHeadCell>Hír Címe</TableHeadCell>
                        <TableHeadCell>Csatorna</TableHeadCell>
                        <TableHeadCell>Kézbesítés</TableHeadCell>
                    </TableHead>
                    <TableBody>
                        {#each data.ertesitesek as log}
                            <TableBodyRow>
                                <TableBodyCell class="text-xs text-gray-500">
                                    {log.elkuldve_ekkor ? formatDate('%Y. $m %d. %H:%I:%S', log.elkuldve_ekkor) : 'Most'}
                                </TableBodyCell>
                                <TableBodyCell class="font-medium max-w-xs truncate" title={log.hir?.cim}>
                                    {log.hir?.cim || 'Rendszer Teszt Üzenet'}
                                </TableBodyCell>
                                <TableBodyCell><Badge color="dark">{log.csatorna}</Badge></TableBodyCell>
                                <TableBodyCell>
                                    {#if log.sikeres}
                                        <Badge color="green" class="flex items-center gap-1 w-fit"><CheckCircleSolid class="w-3 h-3"/> Sikeres</Badge>
                                    {:else}
                                        <Badge color="red" class="flex items-center gap-1 w-fit"><CloseCircleSolid class="w-3 h-3"/> Hiba</Badge>
                                    {/if}
                                </TableBodyCell>
                            </TableBodyRow>
                        {:else}
                            <TableBodyRow>
                                <TableBodyCell colspan={4} class="text-center py-8 text-gray-400 italic">Nincsenek még kiküldött értesítések.</TableBodyCell>
                            </TableBodyRow>
                        {/each}
                    </TableBody>
                </Table>
            </div>
        </TabItem>

        <TabItem open={isElofizetesTab}>
            <div slot="title" class="flex items-center gap-2"><CreditCardSolid size="sm"/> Előfizetés (Csomagok)</div>
            
            <div class="mt-6 text-center max-w-xl mx-auto mb-10">
                <h2 class="text-2xl font-bold text-gray-900 dark:text-white">Emeld Új Szintre a Hírelemzést!</h2>
                <p class="text-sm text-gray-500 mt-2">Itt választhatsz a különböző kvóták és prémium mesterséges intelligencia modellek között.</p>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
                <Card class="flex flex-col justify-between shadow border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 {data.felhasznalo?.subscription_tier === 'starter' || !data.felhasznalo?.subscription_tier ? 'ring-2 ring-blue-500' : ''}">
                    <div>
                        <h3 class="text-xl font-bold mb-2 text-gray-900 dark:text-white">Starter</h3>
                        <div class="flex items-baseline text-gray-900 dark:text-white mb-6">
                            <span class="text-3xl font-extrabold">0 Ft</span>
                            <span class="text-sm text-gray-500 ml-1">/30 nap</span>
                        </div>
                        <ul class="space-y-3 text-sm text-gray-600 dark:text-gray-300 mb-6">
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-blue-500"/> Max 3 aktív hírforrás</li>
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-blue-500"/> Csak RSS alapú feldolgozás</li>
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-blue-500"/> Azonnali e-mail riasztások</li>
                        </ul>
                    </div>
                    <Button color="alternative" class="w-full font-medium" disabled={data.felhasznalo?.subscription_tier === 'starter' || !data.felhasznalo?.subscription_tier}>
                        {data.felhasznalo?.subscription_tier === 'starter' || !data.felhasznalo?.subscription_tier ? 'Aktív Csomag' : 'Kiválasztás'}
                    </Button>
                </Card>

                <Card class="flex flex-col justify-between shadow-xl border border-purple-200 dark:border-purple-900 relative bg-gradient-to-b from-purple-50/50 to-white dark:from-gray-800 dark:to-gray-800 ring-2 ring-purple-600">
                    <Badge color="purple" class="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 font-bold text-xs uppercase tracking-wider shadow">Legnépszerűbb</Badge>
                    <div>
                        <h3 class="text-xl font-bold mb-2 text-purple-700 dark:text-purple-400">Pro Analyst</h3>
                        <div class="flex items-baseline text-gray-900 dark:text-white mb-6">
                            <span class="text-3xl font-extrabold">2.990 Ft</span>
                            <span class="text-sm text-gray-500 ml-1">/30 nap</span>
                        </div>
                        <ul class="space-y-3 text-sm text-gray-700 dark:text-gray-200 mb-6 font-medium">
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-purple-600"/> Végtelen hírforrás (RSS + YT)</li>
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-purple-600"/> Azonnali Discord & Telegram botok</li>
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-purple-600"/> Hírérték pontozás és Clickbait Radar</li>
                        </ul>
                    </div>
                    <Button href="/checkout?tier=pro" color="purple" class="w-full text-base font-bold shadow-md">
                        {data.felhasznalo?.subscription_tier === 'pro' ? 'Hosszabbítás +30 nap' : data.felhasznalo?.subscription_tier === 'enterprise' ? 'Váltás Pro csomagra' : 'Előfizetés indítása'}
                    </Button>
                </Card>

                <Card class="flex flex-col justify-between shadow border border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800 {data.felhasznalo?.subscription_tier === 'enterprise' ? 'ring-2 ring-blue-500' : ''}">
                    <div>
                        <h3 class="text-xl font-bold mb-2 text-gray-900 dark:text-white">Enterprise</h3>
                        <div class="flex items-baseline text-gray-900 dark:text-white mb-6">
                            <span class="text-3xl font-extrabold">9.990 Ft</span>
                            <span class="text-sm text-gray-500 ml-1">/30 nap</span>
                        </div>
                        <ul class="space-y-3 text-sm text-gray-600 dark:text-gray-300 mb-6">
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-gray-400"/> Minden Pro Analyst funkció</li>
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-gray-400"/> CSV adatexport a hírekről és elemzésekről</li>
                            <li class="flex items-center gap-2"><CheckCircleSolid class="w-4 h-4 text-gray-400"/> API hozzáférés és PDF export (tervezett)</li>
                        </ul>
                    </div>
                    <Button href="/checkout?tier=enterprise" color="dark" class="w-full">
                        {data.felhasznalo?.subscription_tier === 'enterprise' ? 'Hosszabbítás +30 nap' : data.felhasznalo?.subscription_tier === 'pro' ? 'Váltás Enterprise csomagra' : 'Céges csatlakozás'}
                    </Button>
                </Card>
            </div>

            <!-- ELŐFIZETÉS ÁLLAPOTA (előre fizetett, automatikus megújítás nélkül) -->
            <div class="mt-10 p-6 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl max-w-3xl mx-auto shadow-sm">
                {#if data.felhasznalo?.subscription_tier === 'pro' || data.felhasznalo?.subscription_tier === 'enterprise'}
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h3 class="text-lg font-bold text-gray-900 dark:text-white">
                                Aktív csomag: {data.felhasznalo.subscription_tier === 'pro' ? 'Pro Analyst' : 'Enterprise'}
                            </h3>
                            {#if data.felhasznalo.elofizetes_lejarat}
                                <p class="text-sm text-gray-600 dark:text-gray-300 mt-1">
                                    Érvényes: <b>{formatDate('%Y. $M %d', data.felhasznalo.elofizetes_lejarat)}</b>-ig
                                    ({hatralevoNapok(data.felhasznalo.elofizetes_lejarat)} nap van hátra)
                                </p>
                            {:else}
                                <p class="text-sm text-gray-600 dark:text-gray-300 mt-1">Határozatlan ideig érvényes.</p>
                            {/if}
                        </div>
                        <Button href="/checkout?tier={data.felhasznalo.subscription_tier}" color="purple" class="shrink-0 font-semibold">
                            Hosszabbítás +30 nap
                        </Button>
                    </div>
                    <p class="mt-4 text-xs text-gray-500 dark:text-gray-400">
                        Az előfizetés előre fizetett, <b>nincs automatikus megújítás és nincs rejtett terhelés</b> – lemondani sem kell. A lejárat előtt 3 nappal e-mailben emlékeztetünk;
                        ha nem hosszabbítasz, a lejáratkor a fiókod az ingyenes Starter csomagra vált, az adataid megmaradnak.
                        Hosszabbításkor a hátralévő napjaid nem vesznek el, csomagváltáskor pedig értékarányosan jóváírjuk őket.
                    </p>
                {:else}
                    <h3 class="text-lg font-bold text-gray-900 dark:text-white">Jelenlegi csomag: Starter (ingyenes)</h3>
                    <p class="mt-1 text-sm text-gray-600 dark:text-gray-300">
                        A fizetős csomagok 30 napra szólnak, előre fizetve – nincs automatikus megújítás, így lemondani sem kell.
                    </p>
                {/if}
            </div>

            <!-- BEJELENTKEZÉSI MÓDOK -->
            <div class="mt-12 border-t border-gray-200 dark:border-gray-700 pt-8">
                <h3 class="text-xl font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                    <LockSolid class="w-5 h-5 text-gray-500" /> Bejelentkezési módok
                </h3>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 flex items-center justify-between gap-4 shadow-sm">
                        <div>
                            <h4 class="font-bold text-gray-900 dark:text-white">Google-fiók</h4>
                            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                {data.bejelentkezes.vanGoogle
                                    ? 'Összekapcsolva – beléphetsz a „Folytatás Google-fiókkal” gombbal.'
                                    : 'Nincs összekapcsolva. A belépési oldalon a Google-gombbal (ugyanezzel az e-mail címmel) összekapcsolhatod.'}
                            </p>
                        </div>
                        {#if data.bejelentkezes.vanGoogle}
                            <Badge color="green" class="shrink-0">Összekapcsolva</Badge>
                        {:else}
                            <Badge color="dark" class="shrink-0">Nincs</Badge>
                        {/if}
                    </div>

                    <div class="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                        <div>
                            <h4 class="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                                Jelszó
                                {#if data.bejelentkezes.vanJelszo}<Badge color="green">Beállítva</Badge>{:else}<Badge color="dark">Nincs</Badge>{/if}
                            </h4>
                            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
                                {data.bejelentkezes.vanJelszo
                                    ? 'E-mail címmel és jelszóval is beléphetsz.'
                                    : 'Google-lel regisztráltál, ezért még nincs jelszavad. Ha e-mail címmel is be szeretnél lépni, állíts be egyet.'}
                            </p>
                        </div>
                        <form method="POST" action="?/jelszoLinkKerese" use:enhance class="shrink-0">
                            <Button type="submit" size="sm" color={data.bejelentkezes.vanJelszo ? 'alternative' : 'blue'} class="font-semibold whitespace-nowrap">
                                {data.bejelentkezes.vanJelszo ? 'Jelszó módosítása' : 'Jelszó beállítása'}
                            </Button>
                        </form>
                    </div>
                </div>
                <p class="mt-3 text-xs text-gray-500 dark:text-gray-400">
                    Biztonsági okból a jelszót e-mailben küldött, 60 percig érvényes linken keresztül állíthatod be. Jelszóváltás után minden eszközön kijelentkeztetünk.
                </p>
            </div>

            <div class="mt-12 border-t border-red-900/30 pt-8 mb-8">
                <h3 class="text-xl font-bold text-red-500 mb-4">Fiók Kezelése (Veszélyes Zóna)</h3>
                <div class="mb-4 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-6 flex flex-col md:flex-row justify-between items-center gap-4 shadow-sm">
                    <div>
                        <h4 class="text-lg font-bold text-gray-900 dark:text-white">Kijelentkezés minden eszközről</h4>
                        <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Az összes aktív munkamenet azonnal megszűnik (ezen az eszközön is). Hasznos, ha elhagytál egy eszközt, vagy gyanús tevékenységet észlelsz.
                        </p>
                    </div>
                    <form method="POST" action="?/kijelentkezesMindenhol">
                        <Button type="submit" color="alternative" class="whitespace-nowrap font-bold">
                            Kijelentkezés mindenhonnan
                        </Button>
                    </form>
                </div>
                <div class="bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-xl p-6 flex flex-col md:flex-row justify-between items-center gap-4 shadow-sm">
                    <div>
                        <h4 class="text-lg font-bold text-gray-900 dark:text-white">Fiók végleges törlése</h4>
                        <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
                            Ha törlöd a fiókodat, az összes adatod, hírforrásod, AI elemzésed és előfizetésed <b>visszavonhatatlanul</b> törlődik a szervereinkről. Biztonsági okból a törlést az e-mail címedre küldött linkkel kell megerősítened.
                        </p>
                    </div>
                    <Button color="red" class="whitespace-nowrap font-bold" on:click={() => torlesModalNyitva = true}>
                        Fiók Törlése
                    </Button>
                </div>
            </div>
        </TabItem>
    </Tabs>
</div>

<Modal bind:open={torlesModalNyitva} size="xs" autoclose={false}>
    <div class="text-center">
        <ExclamationCircleOutline class="mx-auto mb-4 text-red-500 w-12 h-12" />
        {#if form?.torlesKerve}
            <h3 class="mb-5 text-base font-normal text-gray-600 dark:text-gray-300">{form.message}</h3>
            <Button color="alternative" class="w-full" on:click={() => torlesModalNyitva = false}>Bezárás</Button>
        {:else}
            <h3 class="mb-2 text-lg font-normal text-gray-500 dark:text-gray-400">
                Biztosan törölni szeretnéd a fiókodat? Ezt a műveletet <b>nem lehet</b> visszavonni!
            </h3>
            <p class="mb-5 text-sm text-gray-500 dark:text-gray-400">
                Biztonsági okból egy megerősítő linket küldünk az e-mail címedre. A fiók csak a linkkel megerősítve törlődik.
            </p>

            <form method="POST" action="?/fiokTorlese" use:enhance={() => async ({ update }) => { await update({ reset: false }); }} class="flex flex-col gap-3">
                <Button color="red" type="submit" class="w-full font-bold">Megerősítő levél küldése</Button>
                <Button color="alternative" class="w-full" on:click={() => torlesModalNyitva = false}>Mégse</Button>
            </form>
        {/if}
    </div>
</Modal>

<Modal title="Hírforrás szerkesztése" bind:open={editModalOpen} autoclose={false} size="sm">
    <form method="POST" action="?/updateSource" use:enhance={() => {
        return async ({ update }) => {
            await update(); 
            removeEditModal(); 
        };
    }} class="space-y-4">
        
        <input type="hidden" name="id" value={editFormData.id} />
        <div>
            <Label for="edit_forras_nev" class="mb-2">Forrás Neve</Label>
            <Input id="edit_forras_nev" name="forras_nev" bind:value={editFormData.forras_nev} required />
        </div>
        <div>
            <Label for="edit_forras_url" class="mb-2">URL / Elérhetőség</Label>
            <Input id="edit_forras_url" name="forras_url" bind:value={editFormData.forras_url} required />
        </div>
        <div>
            <Label for="edit_rss_url" class="mb-2">RSS Link (ha van)</Label>
            <Input id="edit_rss_url" name="rss_url" bind:value={editFormData.rss_url} placeholder="https://..." />
        </div>
        <div>
            <Label for="edit_szuro_kifejezesek" class="mb-2">Szűrőszavak (vesszővel elválasztva)</Label>
            <Input id="edit_szuro_kifejezesek" name="szuro_kifejezesek" bind:value={editFormData.szuro_kifejezesek} />
        </div>
        <div class="mt-4 bg-gray-50 dark:bg-gray-800 p-4 rounded-lg border border-gray-200 dark:border-gray-700">
            <Toggle bind:checked={editFormData.is_own_source} color="green" class="font-medium">
                Saját forrás? (Konkurencia figyeléséhez)
            </Toggle>
            <input type="hidden" name="is_own_source" value={editFormData.is_own_source} />
            <p class="mt-2 text-xs text-gray-500 dark:text-gray-400">{GAP_MAGYARAZAT}</p>
        </div>
        <div class="flex justify-end gap-3 mt-6">
            <Button type="button" color="alternative" on:click={removeEditModal}>Mégse</Button>
            <Button type="submit" color="blue">Változtatások Mentése</Button>
        </div>
    </form>
</Modal>

<style>
    .animate-fade-in { animation: fadeIn 0.25s ease-in-out; }
    .hidden { display: none !important; }
    @keyframes fadeIn {
        from { opacity: 0; transform: translateY(-4px); }
        to { opacity: 1; transform: translateY(0); }
    }
</style>
