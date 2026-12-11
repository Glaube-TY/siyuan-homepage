<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import ArrowUpRight from "@lucide/svelte/icons/arrow-up-right";
    import BookOpen from "@lucide/svelte/icons/book-open";
    import Globe from "@lucide/svelte/icons/globe";
    import Heart from "@lucide/svelte/icons/heart";
    import House from "@lucide/svelte/icons/house";
    import MessageCircle from "@lucide/svelte/icons/message-circle";
    import QrCode from "@lucide/svelte/icons/qr-code";
    import UserRound from "@lucide/svelte/icons/user-round";

    const { t } = useI18n();

    const COMMUNITY_GROUP_URL = "https://qm.qq.com/q/uVcJ5zLyGQ";
    const COMMUNITY_GROUP_QR_URL = "https://glaube-ty.oss-cn-chengdu.aliyuncs.com/img/QQGroup.jpg";
    const COMMUNITY_GROUP_NUMBER = "1080145391";
</script>

<div class="about-section">
    <header class="about-hero" aria-labelledby="about-title">
        <span class="about-hero-mark" aria-hidden="true"><House size={26} /></span>
        <div class="about-header-copy">
            <h3 id="about-title">{t("settings.siyuanHomepage")}</h3>
            <p class="motto">{t("settings.customizeYourHomepageWithWidgetsAndLayouts")}</p>
        </div>
        <div class="about-hero-note" aria-label={t("settings.author")}>
            <span>ABOUT</span>
            <strong>Glaube-TY</strong>
        </div>
    </header>

    <main class="about-main">
        <section class="about-resources" aria-labelledby="resources-title">
            <div class="section-heading">
                <div>
                    <h4 id="resources-title">{t("settings.resources")}</h4>
                    <p>{t("settings.browseGuidesAndProjectUpdates")}</p>
                </div>
                <span class="section-heading-mark" aria-hidden="true">↗</span>
            </div>

            <div class="resource-list">
                <article class="resource-row">
                    <span class="resource-icon" aria-hidden="true"><Globe size={19} /></span>
                    <div class="resource-copy">
                        <h5>{t("settings.pluginWebsite")}</h5>
                        <p>{t("settings.theOfficialSiteAndProjectLinks")}</p>
                    </div>
                    <div class="resource-actions">
                        <a href="https://glaube-ty.top/sites/siyuan-homepage/index.html" class="resource-link">
                            {t("settings.visitWebsite")} <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                        <a href="https://github.com/Glaube-TY/siyuan-homepage" class="resource-link">
                            {t("settings.githubRepository")} <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                    </div>
                </article>

                <article class="resource-row">
                    <span class="resource-icon" aria-hidden="true"><BookOpen size={19} /></span>
                    <div class="resource-copy">
                        <h5>{t("settings.pluginGuide")}</h5>
                        <p>{t("settings.fromSetupToAdvancedFeatures")}</p>
                    </div>
                    <div class="resource-actions">
                        <a href="https://glaube-ty.top/tutorials/siyuan-homepage/" class="resource-link">
                            {t("settings.readGuide")} <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                    </div>
                </article>

                <article class="resource-row">
                    <span class="resource-icon" aria-hidden="true"><UserRound size={19} /></span>
                    <div class="resource-copy">
                        <h5>{t("settings.developer")}</h5>
                        <p>{t("settings.followProjectUpdatesFromGlaubeTy")}</p>
                    </div>
                    <div class="resource-actions">
                        <a href="https://github.com/Glaube-TY" class="resource-link">
                            {t("settings.githubProfile")} <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                        <a href="https://ld246.com/member/GlaubeTY" class="resource-link">
                            {t("settings.ldiProfile")} <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                    </div>
                </article>

                <article class="resource-row">
                    <span class="resource-icon" aria-hidden="true"><MessageCircle size={19} /></span>
                    <div class="resource-copy">
                        <h5>{t("settings.feedback")}</h5>
                        <p>{t("settings.reportIssuesOrShareHowYouUse")}</p>
                    </div>
                    <div class="resource-actions">
                        <a href="https://github.com/Glaube-TY/siyuan-homepage/issues" class="resource-link">
                            Github Issues <ArrowUpRight size={15} aria-hidden="true" />
                        </a>
                    </div>
                </article>
            </div>
        </section>

        <aside class="community-panel" aria-labelledby="community-title">
            <div class="community-copy">
                <h4 id="community-title">{t("settings.joinTheQqGroup")}</h4>
                <p>{t("settings.reportIssuesShareLayoutsAndTalkWith")}</p>
                <div class="community-number">
                    <span>{t("settings.groupNumber")}</span>
                    <strong>{COMMUNITY_GROUP_NUMBER}</strong>
                    <a href={COMMUNITY_GROUP_URL} class="community-link" target="_blank" rel="noopener noreferrer">
                        {t("settings.joinGroupChat")} <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                </div>
            </div>
            <div class="community-visual">
                <div class="community-qr-frame">
                    <img
                        class="community-qr"
                        src={COMMUNITY_GROUP_QR_URL}
                        alt={t("settings.qrCodeForTheSiyuanPluginQq")}
                        loading="lazy"
                    />
                </div>
                <span class="community-qr-caption">
                    <QrCode size={14} aria-hidden="true" /> {t("settings.scanToJoin")}
                </span>
            </div>
        </aside>
    </main>

    <section class="about-support" aria-labelledby="support-title">
        <span class="support-icon" aria-hidden="true"><Heart size={22} /></span>
        <div class="support-copy">
            <h4 id="support-title">{t("settings.supportDevelopment")}</h4>
            <p>{t("settings.supportOngoingMaintenanceOfThePlugin")}</p>
        </div>
        <a href="https://glaube-ty.top/da-shang/" class="support-link">
            {t("settings.sponsorDevelopment")} <ArrowUpRight size={15} aria-hidden="true" />
        </a>
    </section>

    <footer class="about-footer">
        <span class="footer-rule" aria-hidden="true"></span>
        <p>{t("settings.thankYouForUsingSiyuanHomepage")}</p>
        <span class="footer-rule" aria-hidden="true"></span>
    </footer>
</div>
