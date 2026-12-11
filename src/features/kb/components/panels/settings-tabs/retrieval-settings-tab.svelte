<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import Form from "@/libs/components/Form";
  import type { KbSettings } from "../../../types/settings";

  export let settings: KbSettings;
</script>

<div class="retrieval-settings-tab">
  <!-- 检索召回参数分组 -->
  <div class="settings-group">
    <h3 class="group-title">{translate("ai.settings.retrievalSettings")}</h3>

    <Form.Wrap
      title={translate("ai.settings.maxResults")}
      description={translate("ai.settings.maximumKeywordSearchCandidates1100Default50")}
      direction="column"
    >
      <Form.Input
        type="number"
        key="firstPassMaxHits"
        bind:value={settings.firstPassMaxHits}
        fnSize={false}
      />
    </Form.Wrap>

    <Form.Wrap
      title={translate("ai.settings.documentTitleWeight")}
      description={translate("ai.settings.boostForMatchesInDocumentNames050Default20")}
      direction="column"
    >
      <Form.Input
        type="number"
        key="docTitleMatchWeight"
        bind:value={settings.docTitleMatchWeight}
        fnSize={false}
      />
    </Form.Wrap>

    <Form.Wrap
      title={translate("ai.settings.headingWeight")}
      description={translate("ai.settings.boostForMatchesInHeadings050Default10Use")}
      direction="column"
    >
      <Form.Input
        type="number"
        key="headingMatchWeight"
        bind:value={settings.headingMatchWeight}
        fnSize={false}
      />
    </Form.Wrap>

    <Form.Wrap
      title={translate("ai.settings.bodyTextWeight")}
      description={translate("ai.settings.boostForMatchesInParagraphsListsTablesAndCode0")}
      direction="column"
    >
      <Form.Input
        type="number"
        key="textMatchWeight"
        bind:value={settings.textMatchWeight}
        fnSize={false}
      />
    </Form.Wrap>


  </div>

  <!-- 文档读取参数分组 -->
  <div class="settings-group">
    <h3 class="group-title">{translate("ai.settings.documentReadingLimits")}</h3>

    <Form.Wrap
      title={translate("ai.settings.maxCharactersPerDocument")}
      description={translate("ai.settings.aHigherLimitReadsMoreOfEachDocumentAndUses")}
      direction="column"
    >
      <Form.Input
        type="number"
        key="agentReadMaxCharsPerDoc"
        bind:value={settings.agentReadMaxCharsPerDoc}
        fnSize={false}
      />
    </Form.Wrap>
  </div>
</div>

<style lang="scss">
  @use '../_kb-tokens' as *;

  .retrieval-settings-tab {
    width: 100%;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: $kb-space-3xl;
  }

  .settings-group {
    display: flex;
    flex-direction: column;
    gap: $kb-space-sm;
  }

  .group-title {
    margin: 0 0 $kb-space-sm 0;
    font-size: $kb-fs-lg;
    font-weight: 600;
    color: var(--b3-theme-on-surface);
    padding-bottom: $kb-space-sm;
    border-bottom: 1px solid var(--b3-border-color);
  }
</style>
