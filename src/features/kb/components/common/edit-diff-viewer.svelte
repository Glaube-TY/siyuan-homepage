<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  const translate = useI18n().t;
  import { escapeHtml } from "@/components/tools/mdToHtml";
  import type { EditDiffPreview, EditBlockDiffEntry, InlineDiffPart } from "../../services/doc-content-edit/doc-content-edit-types";

  export let editDiffPreview: EditDiffPreview | null = null;

  function isCollapsedPlaceholder(entry: EditBlockDiffEntry): boolean {
    return entry.status === "unchanged" && entry.oldBlock?.id === "__collapsed__";
  }

  function hasChanges(): boolean {
    if (!editDiffPreview) return false;
    if (editDiffPreview.noChanges) return false;
    const s = editDiffPreview.stats;
    return s.modifiedBlocks > 0 || s.addedBlocks > 0 || s.removedBlocks > 0;
  }

  function buildStatsText(): string {
    if (!editDiffPreview) return "";
    const s = editDiffPreview.stats;
    const parts: string[] = [];
    if (s.modifiedBlocks > 0) parts.push(translate("ai.permission.modified", { value: String(s.modifiedBlocks) }));
    if (s.addedBlocks > 0) parts.push(translate("ai.permission.added", { value: String(s.addedBlocks) }));
    if (s.removedBlocks > 0) parts.push(translate("ai.permission.deleted", { value: String(s.removedBlocks) }));
    if (s.addedLines > 0 || s.removedLines > 0) {
      parts.push(translate("ai.permission.lines", { value: String(s.addedLines), detail: String(s.removedLines) }));
    }
    return parts.join("，");
  }

  function splitLines(text: string): string[] {
    return text.split("\n");
  }

  function lineNumber(startLine: number | undefined, index: number): number {
    return (startLine ?? 1) + index;
  }

  function hunkLabel(entry: EditBlockDiffEntry, action: "修改" | "新增" | "删除"): string {
    const line = entry.oldBlock?.startLine ?? entry.newBlock?.startLine ?? 1;
    return translate("ai.permission.nearLine", { value: String(line), detail: String(action) });
  }

  function renderInlineParts(
    parts: InlineDiffPart[] | undefined,
    lineText: string,
    lineIndex: number,
  ): string {
    if (!parts || parts.length === 0) return escapeHtml(lineText);
    let currentLine = 0;
    let result = "";
    for (const p of parts) {
      const subLines = p.text.split("\n");
      for (let li = 0; li < subLines.length; li++) {
        if (currentLine === lineIndex) {
          if (p.kind === "same") {
            result += escapeHtml(subLines[li]);
          } else {
            result += `<span class="inline-diff-${p.kind}">${escapeHtml(subLines[li])}</span>`;
          }
        }
        if (li < subLines.length - 1) currentLine++;
      }
    }
    return result || escapeHtml(lineText);
  }

</script>

{#if editDiffPreview}
  <div class="diff-viewer">
    <!-- Fixed header: summary + stats only -->
    <div class="diff-header">
      <div class="diff-header-summary">{editDiffPreview.summary}</div>
      <div class="diff-header-meta">
        {#if hasChanges()}
          <span class="stat stat-changes">{buildStatsText()}</span>
        {:else}
          <span class="stat stat-unchanged">{translate("ai.permission.noChangesDetected")}</span>
        {/if}
        {#if editDiffPreview.truncated}
          <span class="stat stat-truncated">{translate("ai.permission.contentTruncated")}</span>
        {/if}
      </div>
    </div>

    <!-- Scrollable body -->
    <div class="diff-body">
      {#if !hasChanges()}
        <div class="no-changes-hint">
          {translate("ai.permission.theProposedContentMatchesTheCurrentContent")}
        </div>
      {:else}
        <div class="unified-diff">
          {#each editDiffPreview.entries as entry}
            {#if isCollapsedPlaceholder(entry)}
              <div class="diff-collapsed">
                <span>{entry.oldBlock?.text ?? ""}</span>
              </div>
            {:else if entry.status === "modified"}
              <div class="diff-hunk">{hunkLabel(entry, translate("ai.permission.modified2"))}</div>
              {#each splitLines(entry.oldBlock?.text ?? "") as line, i}
                <div class="diff-line line-removed">
                  <span class="line-number">{lineNumber(entry.oldBlock?.startLine, i)}</span>
                  <span class="line-number"></span>
                  <span class="line-prefix">−</span>
                  <span class="line-content">{@html renderInlineParts(entry.oldParts, line, i)}</span>
                </div>
              {/each}
              {#each splitLines(entry.newBlock?.text ?? "") as line, i}
                <div class="diff-line line-added">
                  <span class="line-number"></span>
                  <span class="line-number">{lineNumber(entry.newBlock?.startLine, i)}</span>
                  <span class="line-prefix">+</span>
                  <span class="line-content">{@html renderInlineParts(entry.newParts, line, i)}</span>
                </div>
              {/each}
            {:else if entry.status === "added"}
              <div class="diff-hunk">{hunkLabel(entry, translate("ai.permission.added2"))}</div>
              {#each splitLines(entry.newBlock?.text ?? "") as line, i}
                <div class="diff-line line-added">
                  <span class="line-number"></span>
                  <span class="line-number">{lineNumber(entry.newBlock?.startLine, i)}</span>
                  <span class="line-prefix">+</span>
                  <span class="line-content">{@html renderInlineParts(entry.newParts, line, i)}</span>
                </div>
              {/each}
            {:else if entry.status === "removed"}
              <div class="diff-hunk">{hunkLabel(entry, translate("ai.permission.deleted2"))}</div>
              {#each splitLines(entry.oldBlock?.text ?? "") as line, i}
                <div class="diff-line line-removed">
                  <span class="line-number">{lineNumber(entry.oldBlock?.startLine, i)}</span>
                  <span class="line-number"></span>
                  <span class="line-prefix">−</span>
                  <span class="line-content">{@html renderInlineParts(entry.oldParts, line, i)}</span>
                </div>
              {/each}
            {:else}
              {#each splitLines(entry.oldBlock?.text ?? entry.newBlock?.text ?? "") as line, i}
                <div class="diff-line line-unchanged">
                  <span class="line-number">{lineNumber(entry.oldBlock?.startLine, i)}</span>
                  <span class="line-number">{lineNumber(entry.newBlock?.startLine, i)}</span>
                  <span class="line-prefix">&nbsp;</span>
                  <span class="line-content">{line}</span>
                </div>
              {/each}
            {/if}
          {/each}
          {#if editDiffPreview.truncated}
            <div class="truncated-hint">{translate("ai.permission.contentTruncated")}</div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style lang="scss">
  .diff-viewer {
    display: flex;
    flex-direction: column;
    max-height: 62vh;
    overflow: hidden;
  }

  .diff-header {
    padding: 8px 12px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--b3-border-color);
    background: var(--b3-theme-background);
  }

  .diff-header-summary {
    font-size: 12px;
    color: var(--b3-theme-on-surface-light);
    margin-bottom: 4px;
  }

  .diff-header-meta {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  .stat {
    font-size: 11px;
    padding: 2px 8px;
    border-radius: 4px;
  }

  .stat-changes {
    color: var(--b3-theme-on-surface);
    font-weight: 600;
  }

  .stat-unchanged {
    color: var(--b3-theme-on-surface-light);
  }

  .stat-truncated {
    background: rgba(248, 81, 73, 0.10);
    color: #c62828;
    font-weight: 600;
  }

  .diff-body {
    max-height: 52vh;
    overflow: auto;
  }

  .no-changes-hint {
    text-align: center;
    padding: 40px 16px;
    color: var(--b3-theme-on-surface-light);
    font-size: 13px;
  }

  .unified-diff {
    font-family: var(--b3-font-family-code), monospace;
    font-size: 12px;
    line-height: 1.6;
  }

  .diff-hunk {
    position: sticky;
    left: 0;
    padding: 3px 10px;
    border-top: 1px solid var(--b3-border-color);
    border-bottom: 1px solid var(--b3-border-color);
    color: var(--b3-theme-primary);
    background: var(--b3-theme-surface);
    font-family: var(--b3-font-family);
    font-size: 11px;
  }

  .diff-collapsed {
    text-align: center;
    padding: 5px 12px;
    color: var(--b3-theme-on-surface-light);
    font-size: 11px;
    font-style: italic;
    background: var(--b3-theme-surface);
    border-top: 1px dashed var(--b3-border-color);
    border-bottom: 1px dashed var(--b3-border-color);
  }

  .diff-line {
    display: flex;
    min-height: 21px;
  }

  .line-number {
    flex: 0 0 40px;
    padding: 1px 7px 1px 2px;
    border-right: 1px solid color-mix(in srgb, var(--b3-border-color) 70%, transparent);
    color: var(--b3-theme-on-surface-light);
    text-align: right;
    user-select: none;
    opacity: 0.65;
  }

  .line-prefix {
    flex-shrink: 0;
    width: 20px;
    padding-top: 1px;
    text-align: center;
    font-weight: 700;
    user-select: none;
    color: var(--b3-theme-on-surface-light);
    opacity: 0.45;
  }

  .line-content {
    flex: 1;
    padding: 1px 10px 1px 2px;
    white-space: pre-wrap;
    word-break: break-word;
  }

  .line-removed {
    background: rgba(248, 81, 73, 0.06);
  }

  .line-added {
    background: rgba(46, 160, 67, 0.06);
  }

  .line-unchanged {
    background: transparent;
  }

  :global(.inline-diff-removed) {
    background: rgba(248, 81, 73, 0.25);
    border-radius: 3px;
    padding: 0 2px;
  }

  :global(.inline-diff-added) {
    background: rgba(46, 160, 67, 0.25);
    border-radius: 3px;
    padding: 0 2px;
  }

  .truncated-hint {
    padding: 6px 8px;
    font-size: 11px;
    color: #c62828;
    text-align: center;
    border-top: 1px dashed var(--b3-border-color);
  }
</style>
