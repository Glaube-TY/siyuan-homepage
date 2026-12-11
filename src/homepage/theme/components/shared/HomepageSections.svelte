<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { homepageNavigationIndex, homepageTabIndex } from "./homepageKeyboard";
    import type { HomepageSectionsModel } from "../../api/types";

    const { t } = useI18n();
    interface Props { sections: HomepageSectionsModel; vertical?: boolean; }
    let { sections, vertical = false }: Props = $props();
    let navigationElement = $state<HTMLDivElement | undefined>(undefined);
    const sectionButtons = new Map<string, HTMLButtonElement>();

    function registerSectionButton(node: HTMLButtonElement, sectionId: string) {
        sectionButtons.set(sectionId, node);
        return {
            destroy() {
                if (sectionButtons.get(sectionId) === node) sectionButtons.delete(sectionId);
            },
        };
    }

    const activeId = $derived(sections.items.find((section) => section.active)?.id);

    function navigateSection(event: KeyboardEvent, index: number): void {
        const nextIndex = homepageNavigationIndex(event.key, index, sections.items.length, vertical);
        if (nextIndex === undefined) return;
        event.preventDefault();
        const next = sections.items[nextIndex];
        sectionButtons.get(next.id)?.focus({ preventScroll: true });
        if (next.id !== activeId) void sections.select(next.id);
    }

    $effect(() => {
        const activeSectionId = activeId;
        if (!activeSectionId || !navigationElement) return;
        const frameId = requestAnimationFrame(() => {
            const button = sectionButtons.get(activeSectionId);
            if (!button || !navigationElement) return;
            const navigationRect = navigationElement.getBoundingClientRect();
            const buttonRect = button.getBoundingClientRect();
            let nextScrollLeft = navigationElement.scrollLeft;
            if (buttonRect.left < navigationRect.left) {
                nextScrollLeft -= navigationRect.left - buttonRect.left;
            } else if (buttonRect.right > navigationRect.right) {
                nextScrollLeft += buttonRect.right - navigationRect.right;
            } else {
                return;
            }
            navigationElement.scrollTo({ left: Math.max(0, nextScrollLeft), behavior: "auto" });
        });
        return () => cancelAnimationFrame(frameId);
    });
</script>

{#if sections.enabled && sections.items.length > 0}
    <div bind:this={navigationElement} class="hp-sections" class:hp-sections--vertical={vertical} class:hp-sections--align-center={!vertical && sections.navAlign === "center"} class:hp-sections--align-right={!vertical && sections.navAlign === "right"} role="tablist" aria-label={t("shell.widgetSections")} aria-orientation={vertical ? "vertical" : "horizontal"}>
        {#each sections.items as section, index (section.id)}
            <button use:registerSectionButton={section.id} type="button" class="hp-section" class:hp-section--active={section.active} role="tab" aria-selected={section.active} tabindex={homepageTabIndex(section.id, activeId, sections.items[0]?.id)} onkeydown={(event) => navigateSection(event, index)} onclick={() => void sections.select(section.id)}>{section.name}</button>
        {/each}
    </div>
{/if}
