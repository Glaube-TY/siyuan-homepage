<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { mdToHtml } from "@/components/tools/mdToHtml";
    import type { HomepageFooterPresentationState } from "../api/types";

    interface Props {
        model: HomepageFooterPresentationState;
    }

    let { model }: Props = $props();
    const { t } = useI18n();
</script>

{#if model.visible}
    <footer class="hp-core-footer" data-hp-context-region="footer" data-hp-footer-mode={model.mode}>
        <div class="hp-core-footer__content">
            {#if model.mode === "custom" && model.html}
                {@html mdToHtml(model.html)}
            {:else}
                <div class="hp-core-footer__name">{t("shell.footer.name")}</div>
                <div class="hp-core-footer__author">{t("shell.footer.author", { author: "Glaube-TY" })}</div>
                <div class="hp-core-footer__support">
                    <a href="https://glaube-ty.top/da-shang/" class="hp-core-footer__link">{t("shell.footer.support")}</a>
                </div>
            {/if}
        </div>
    </footer>
{/if}
