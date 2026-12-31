<script lang="ts">
import { AUTO_MODE, DARK_MODE, LIGHT_MODE } from "@constants/constants.ts";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "@iconify/svelte/dist/OfflineIcon.svelte";
import icons from "../../nav-icons.json";
import { setPanelOpen } from "@utils/nav-panels";
import { setTheme, watchTheme } from "@utils/setting-utils";
import { onMount } from "svelte";
import type { LIGHT_DARK_MODE } from "@/types/config.ts";

const { label = "Light/Dark Mode" }: { label?: string } = $props();
const seq: LIGHT_DARK_MODE[] = [LIGHT_MODE, DARK_MODE, AUTO_MODE];
let mode: LIGHT_DARK_MODE = $state(AUTO_MODE);

onMount(() => watchTheme(theme => { mode = theme; }));

function toggleScheme() {
    const current = seq.indexOf(mode);
    setTheme(seq[((current < 0 ? seq.length : current) + 1) % seq.length]);
}

function showPanel() {
    setPanelOpen("light-dark-panel", true);
}

function hidePanel() {
    setPanelOpen("light-dark-panel", false);
}
</script>

<!-- z-50 make the panel higher than other float panels -->
<div class="relative z-50" role="menu" tabindex="-1" onmouseleave={hidePanel}>
    <button aria-label={label} role="menuitem" class="relative btn-plain scale-animation rounded-lg h-11 w-11 active:scale-90" id="scheme-switch" aria-controls="light-dark-panel" aria-expanded="false" onclick={toggleScheme} onmouseenter={showPanel}>
        <div class="absolute" class:opacity-0={mode !== LIGHT_MODE}>
            <Icon icon={icons["wb-sunny-outline-rounded"]} class="iconify iconify--material-symbols text-[1.25rem]"></Icon>
        </div>
        <div class="absolute" class:opacity-0={mode !== DARK_MODE}>
            <Icon icon={icons["dark-mode-outline-rounded"]} class="iconify iconify--material-symbols text-[1.25rem]"></Icon>
        </div>
        <div class="absolute" class:opacity-0={mode !== AUTO_MODE}>
            <Icon icon={icons["radio-button-partial-outline"]} class="iconify iconify--material-symbols text-[1.25rem]"></Icon>
        </div>
    </button>

    <div inert id="light-dark-panel" class="hidden lg:block absolute transition float-panel-closed top-11 -right-2 pt-5" >
        <div class="card-base float-panel p-2">
            <button class="flex transition whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium active:scale-95 mb-0.5"
                    class:current-theme-btn={mode === LIGHT_MODE}
                    onclick={() => setTheme(LIGHT_MODE)}
            >
                <Icon icon={icons["wb-sunny-outline-rounded"]} class="iconify iconify--material-symbols text-[1.25rem] mr-3"></Icon>
                {i18n(I18nKey.lightMode)}
            </button>
            <button class="flex transition whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium active:scale-95 mb-0.5"
                    class:current-theme-btn={mode === DARK_MODE}
                    onclick={() => setTheme(DARK_MODE)}
            >
                <Icon icon={icons["dark-mode-outline-rounded"]} class="iconify iconify--material-symbols text-[1.25rem] mr-3"></Icon>
                {i18n(I18nKey.darkMode)}
            </button>
            <button class="flex transition whitespace-nowrap items-center !justify-start w-full btn-plain scale-animation rounded-lg h-9 px-3 font-medium active:scale-95"
                    class:current-theme-btn={mode === AUTO_MODE}
                    onclick={() => setTheme(AUTO_MODE)}
            >
                <Icon icon={icons["radio-button-partial-outline"]} class="iconify iconify--material-symbols text-[1.25rem] mr-3"></Icon>
                {i18n(I18nKey.systemMode)}
            </button>
        </div>
    </div>
</div>
