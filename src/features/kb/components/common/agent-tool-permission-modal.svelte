<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import type { DocContentEditArrowFlow } from "../../services/doc-content-edit/doc-content-edit-types";

  export let open = false;
  export let toolName = "";
  export let title = "";
  export let risk: "low" | "medium" | "high" = "medium";
  export let summary = "";
  export let operationLabel = "";
  export let targetSummary = "";
  export let impactSummary = "";
  export let riskReason = "";
  export let warnings: string[] = [];
  export let missingPreviewReason = "";
  export let argsPreview: Record<string, unknown> = {};
  /** Structured sections for detailed preview (e.g. URL, Headers, Body). */
  export let sections: Array<{ label: string; value: string }> = [];
  export let arrowFlow: DocContentEditArrowFlow | undefined = undefined;

  import { createEventDispatcher } from "svelte";
  const dispatch = createEventDispatcher();

  function handleConfirm() {
    dispatch("confirmed");
  }

  function handleCancel() {
    dispatch("cancel");
  }

  function handleBackdropClick(e: MouseEvent) {
    if ((e.target as HTMLElement).classList.contains("modal-backdrop")) {
      handleCancel();
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") handleCancel();
    if (e.key === "Enter" && (e.target as HTMLElement).dataset.confirmButton === "true") handleConfirm();
  }

  $: riskLabel = { low: translate("ai.permission.lowRisk"), medium: translate("ai.permission.mediumRisk"), high: translate("workspaces.diary.highRisk") }[risk] ?? translate("widget.media.unknown");
  $: riskClass = { low: "risk-low", medium: "risk-medium", high: "risk-high" }[risk] ?? "risk-medium";
  $: argsStr = JSON.stringify(argsPreview, null, 2);
  $: actionName = String(argsPreview.action ?? argsPreview.innerAction ?? argsPreview.operation ?? "").toLowerCase();
  $: deleteOperation = /(^|_)(delete|remove|uninstall)(_|$)/.test(`${toolName}_${actionName}`);
  $: createOperation = /(^|_)(create|add|insert|append|prepend|put)(_|$)/.test(`${toolName}_${actionName}`);
  $: firstSummaryLine = summary.split("\n").map((line) => line.trim()).find(Boolean) ?? "";
  $: displayOperation = humanOperation(operationLabel || firstSummaryLine || actionName);
  $: shouldShowArgs = Object.keys(argsPreview).length > 0 && sections.length === 0;
  $: confirmLabel = deleteOperation ? translate("mobile.confirmDeletion") : createOperation ? translate("ai.permission.confirmAddition") : risk === "high" ? translate("ai.permission.approveHighRiskAction") : translate("ai.permission.confirm");

  function humanOperation(value: string): string {
    const labels: Record<string, string> = {
      delete: translate("common.delete"),
      remove: translate("common.delete"),
      delete_doc: translate("ai.permission.deleteDocument"),
      delete_blocks: translate("ai.permission.deleteBlocks"),
      remove_file: translate("ai.permission.deleteFile"),
      remove_cards: translate("ai.permission.removeFlashcards"),
      remove_attribute_view_key: translate("ai.permission.deleteDatabaseField"),
      remove_attribute_view_rows: translate("ai.permission.deleteDatabaseRows"),
      create: translate("ai.permission.create"),
      create_doc: translate("ai.permission.createDocument"),
      add: translate("widget.tasks.add"),
      insert: translate("ai.permission.insert"),
      update: translate("workspaces.money.update"),
      rename: translate("widget.media.rename"),
      move: translate("ai.permission.move"),
    };
    return labels[value.trim().toLowerCase()] ?? value;
  }
</script>

{#if open}
  <!-- svelte-ignore a11y-click-events-have-key-events -->
  <!-- svelte-ignore a11y-no-static-element-interactions -->
  <div class="modal-backdrop" on:click={handleBackdropClick} on:keydown={handleKeydown}>
    <div class="modal-content" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h3>{deleteOperation ? translate("mobile.confirmDeletion") : createOperation ? translate("ai.permission.confirmAddition") : translate("ai.permission.confirmAction")}</h3>
        <span class="risk-badge {riskClass}">{riskLabel}</span>
      </div>

      <div class="modal-body">
        <div class="info-row" class:delete-emphasis={deleteOperation}>
          <span class="label">{translate("ai.permission.tool")}</span>
          <span class="value">{title || toolName}</span>
        </div>
        {#if displayOperation}
          <div class="info-row">
            <span class="label">{translate("ai.permission.action")}</span>
            <span class="value">{displayOperation}</span>
          </div>
        {/if}
        {#if targetSummary}
          <div class="info-row">
            <span class="label">{translate("ai.permission.target")}</span>
            <span class="value">{targetSummary}</span>
          </div>
        {/if}
        {#if impactSummary}
          <div class="info-row">
            <span class="label">{translate("ai.permission.impact")}</span>
            <span class="value">{impactSummary}</span>
          </div>
        {/if}
        {#if riskReason}
          <div class="info-row risk-reason-row">
            <span class="label">{translate("workspaces.diary.risk2")}</span>
            <span class="value">{riskReason}</span>
          </div>
        {/if}
        {#if risk === "high"}
          <div class="risk-callout">{translate("ai.permission.checkTheToolResultAndYourSiyuanContentAfterwardsThis")}</div>
        {/if}
        {#if deleteOperation}
          <div class="delete-target-card">
            <span class="delete-target-label">{translate("ai.permission.pendingDeletion")}</span>
            <strong>{targetSummary || title || translate("ai.permission.verifiedTarget")}</strong>
            {#if impactSummary}<p>{impactSummary}</p>{/if}
          </div>
        {:else if arrowFlow}
          <div class="arrow-flow" aria-label={translate("ai.permission.changeDirection")}>
            <div class="arrow-node">
              <div class="arrow-node-label">{arrowFlow.fromLabel}</div>
              {#if arrowFlow.fromDescription}
                <div class="arrow-node-desc">{arrowFlow.fromDescription}</div>
              {/if}
            </div>
            <div class="arrow-icon" aria-hidden="true">→</div>
            <div class="arrow-node">
              <div class="arrow-node-label">{arrowFlow.toLabel}</div>
              {#if arrowFlow.toDescription}
                <div class="arrow-node-desc">{arrowFlow.toDescription}</div>
              {/if}
            </div>
          </div>
        {/if}
        {#if warnings.length > 0}
          <div class="warning-block">
            {#each warnings as warning}
              <div class="warning-item">{warning}</div>
            {/each}
          </div>
        {/if}
        {#if missingPreviewReason}
          <div class="missing-preview">{missingPreviewReason}</div>
        {/if}
        {#if sections.length > 0}
          <div class="sections-block">
            {#each sections as section}
              <div class="section-row">
                <span class="label">{section.label}：</span>
                <pre class="section-value">{section.value}</pre>
              </div>
            {/each}
          </div>
        {/if}
        {#if shouldShowArgs}
          <div class="args-section">
            <span class="label">{translate("ai.permission.parameterSummary")}</span>
            <pre class="args-preview">{argsStr}</pre>
          </div>
        {/if}
      </div>

      <div class="modal-footer">
        <button class="btn btn-cancel" on:click={handleCancel}>{translate("common.cancel")}</button>
        <button class="btn btn-confirm" class:btn-danger={deleteOperation} data-confirm-button="true" on:click={handleConfirm}>{confirmLabel}</button>
      </div>
    </div>
  </div>
{/if}

<style lang="scss">
  @use '../panels/_kb-tokens' as *;

  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--b3-mask-background);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-content {
    background: var(--b3-theme-background);
    border-radius: $kb-radius-lg;
    width: 90%;
    max-width: 560px;
    max-height: min(86vh, 720px);
    box-shadow: $kb-shadow-modal;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: $kb-space-lg $kb-space-xl;
    border-bottom: 1px solid var(--b3-border-color);
  }

  .modal-header h3 {
    margin: 0;
    font-size: $kb-fs-xxl;
    font-weight: 600;
  }

  .risk-badge {
    font-size: $kb-fs-sm;
    padding: 2px $kb-space-sm;
    border-radius: $kb-radius-md;
    font-weight: 500;
  }

  .risk-low { background: color-mix(in srgb, var(--b3-theme-success) 15%, transparent); color: var(--b3-theme-success, #2e7d32); }
  .risk-medium { background: color-mix(in srgb, var(--b3-card-warning-color, #e6a817) 15%, transparent); color: var(--b3-card-warning-color, #e65100); }
  .risk-high { background: color-mix(in srgb, var(--b3-theme-error) 15%, transparent); color: var(--b3-theme-error, #c62828); }

  .modal-body {
    padding: $kb-space-lg $kb-space-xl;
    overflow: auto;
  }

  .info-row {
    display: flex;
    gap: $kb-space-sm;
    margin-bottom: $kb-space-sm;
    font-size: $kb-fs-lg;
    line-height: 1.5;
  }

  .label {
    color: var(--b3-theme-on-surface-light);
    flex-shrink: 0;
  }

  .value {
    color: var(--b3-theme-on-surface);
    word-break: break-all;
    white-space: pre-wrap;
  }

  .risk-reason-row .value {
    color: var(--b3-theme-error, #c62828);
  }

  .delete-emphasis .value {
    color: var(--b3-theme-error);
    font-weight: 600;
  }

  .delete-target-card {
    margin: $kb-space-md 0;
    padding: $kb-space-md;
    border: 1px solid color-mix(in srgb, var(--b3-theme-error) 38%, var(--b3-border-color));
    border-left: 3px solid var(--b3-theme-error);
    border-radius: $kb-radius-md;
    background: color-mix(in srgb, var(--b3-theme-error) 7%, var(--b3-theme-surface));
  }

  .delete-target-label {
    display: block;
    margin-bottom: 4px;
    color: var(--b3-theme-error);
    font-size: $kb-fs-sm;
  }

  .delete-target-card strong {
    display: block;
    color: var(--b3-theme-on-surface);
    white-space: pre-wrap;
    word-break: break-word;
  }

  .delete-target-card p {
    margin: 4px 0 0;
    color: var(--b3-theme-on-surface-light);
    font-size: $kb-fs-md;
  }

  .risk-callout,
  .missing-preview,
  .warning-block {
    margin: $kb-space-sm 0;
    padding: $kb-space-sm $kb-space-md;
    border-radius: $kb-radius-md;
    line-height: 1.45;
    font-size: $kb-fs-md;
  }

  .risk-callout {
    border: 1px solid color-mix(in srgb, var(--b3-theme-error, #c62828) 45%, var(--b3-border-color));
    background: color-mix(in srgb, var(--b3-theme-error, #c62828) 10%, transparent);
    color: var(--b3-theme-error, #c62828);
  }

  .missing-preview {
    border: 1px solid color-mix(in srgb, var(--b3-card-warning-color, #e6a817) 45%, var(--b3-border-color));
    background: color-mix(in srgb, var(--b3-card-warning-color, #e6a817) 12%, transparent);
    color: var(--b3-theme-on-surface);
  }

  .warning-block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border: 1px solid color-mix(in srgb, var(--b3-card-warning-color, #e6a817) 45%, var(--b3-border-color));
    background: color-mix(in srgb, var(--b3-card-warning-color, #e6a817) 8%, transparent);
  }

  .warning-item {
    color: var(--b3-theme-on-surface);
    word-break: break-word;
  }

  .arrow-flow {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: stretch;
    gap: $kb-space-sm;
    margin: $kb-space-md 0;
  }

  .arrow-node {
    min-width: 0;
    padding: $kb-space-sm $kb-space-md;
    border: 1px solid var(--b3-border-color);
    border-radius: $kb-radius-md;
    background: var(--b3-theme-surface);
  }

  .arrow-node-label {
    font-weight: 600;
    color: var(--b3-theme-on-surface);
    word-break: break-word;
    white-space: pre-wrap;
  }

  .arrow-node-desc {
    margin-top: 4px;
    font-size: $kb-fs-sm;
    color: var(--b3-theme-on-surface-light);
    word-break: break-word;
    white-space: pre-wrap;
  }

  .arrow-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 28px;
    color: var(--b3-theme-primary);
    font-size: 22px;
    font-weight: 600;
  }

  .args-section {
    margin-top: $kb-space-sm;
  }

  .sections-block {
    margin-top: $kb-space-sm;
    display: flex;
    flex-direction: column;
    gap: $kb-space-xs;
  }

  .section-row {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: $kb-fs-md;
  }

  .section-value {
    margin: 0;
    padding: $kb-space-xs $kb-space-sm;
    background: var(--b3-theme-surface);
    border-radius: $kb-radius-md;
    font-size: $kb-fs-sm;
    max-height: 160px;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-all;
    line-height: 1.4;
    border: 1px solid var(--b3-border-color);
  }

  .args-preview {
    margin: $kb-space-xs 0 0 0;
    padding: $kb-space-sm $kb-space-md;
    background: var(--b3-theme-surface);
    border-radius: $kb-radius-md;
    font-size: $kb-fs-sm;
    max-height: 200px;
    overflow: auto;
    white-space: pre-wrap;
    word-break: break-all;
    border: 1px solid var(--b3-border-color);
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: $kb-space-sm;
    padding: $kb-space-md $kb-space-xl;
    border-top: 1px solid var(--b3-border-color);
  }

  .btn {
    padding: 6px $kb-space-lg;
    border-radius: $kb-radius-md;
    font-size: $kb-fs-lg;
    cursor: pointer;
    border: 1px solid var(--b3-border-color);
    background: var(--b3-theme-background);
    color: var(--b3-theme-on-surface);
    transition:
      background $kb-dur-fast $kb-ease-out,
      box-shadow $kb-dur-fast $kb-ease-out,
      transform $kb-dur-fast $kb-ease-out;
    box-shadow: $kb-shadow-none;

    &:hover {
      background: var(--b3-theme-surface);
      box-shadow: $kb-shadow-card;
    }

    &:active {
      transform: scale(0.97);
    }
  }

  .btn-confirm {
    background: var(--b3-theme-primary);
    color: #fff;
    border-color: var(--b3-theme-primary);

    &:hover {
      opacity: 0.9;
      box-shadow: $kb-shadow-raised;
    }
  }

  .btn-danger {
    background: var(--b3-theme-error);
    border-color: var(--b3-theme-error);
    color: var(--b3-theme-on-error, #fff);
  }

  @media (max-width: 520px) {
    .modal-content {
      width: calc(100% - 24px);
      max-height: 90vh;
    }

    .modal-header,
    .modal-body,
    .modal-footer {
      padding-left: $kb-space-md;
      padding-right: $kb-space-md;
    }

    .info-row {
      flex-direction: column;
      gap: 2px;
    }

    .arrow-flow {
      grid-template-columns: 1fr;
    }

    .arrow-icon {
      transform: rotate(90deg);
      min-height: 24px;
    }
  }
</style>
