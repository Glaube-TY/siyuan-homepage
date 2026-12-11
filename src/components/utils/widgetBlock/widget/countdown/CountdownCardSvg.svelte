<script lang="ts">
  import { useI18n } from "@/i18n/svelteI18n";
  import {
    formatCountdownOccurrenceDate,
    formatCountdownOriginalDate,
  } from "./countdownDateEngine";
  import {
    type CountdownDisplayPreferences,
    type CountdownEventViewModel,
  } from "./countdownTypes";
  import {
    truncateCountdownSvgText,
    wrapCountdownSvgText,
  } from "./countdownCardSvgText";

  const i18n = useI18n();
  const { t: workspaceMessage } = i18n;

  type CountdownCardVariant = "image" | "classic" | "center";

  interface Props {
    model: CountdownEventViewModel;
    preferences: CountdownDisplayPreferences;
    variant?: CountdownCardVariant;
  }

  let { model, preferences, variant = "center" }: Props = $props();

  const countdownText = $derived(
    model.occurrence.daysDelta === 0
      ? workspaceMessage("workspaces.calendar.today")
      : String(Math.abs(model.occurrence.daysDelta)),
  );
  const relativeSuffix = $derived(
    model.occurrence.daysDelta === 0
      ? ""
      : model.occurrence.daysDelta > 0
        ? workspaceMessage("workspaces.countdown.daysAfterShort")
        : workspaceMessage("workspaces.countdown.daysBeforeShort"),
  );
  const countdownFontSize = $derived.by(() => {
    const length = Array.from(countdownText).length;
    if (length > 4) return variant === "image" ? 20 : 18;
    const sizes =
      variant === "image"
        ? [40, 40, 32, 28]
        : variant === "classic"
          ? [35, 35, 29, 26]
          : [37, 37, 31, 27];
    return sizes[Math.max(0, length - 1)] ?? 20;
  });
  const textWidth = $derived(
    variant === "center" ? 12 : variant === "image" ? 9 : 11,
  );
  const titleLines = $derived(
    wrapCountdownSvgText(model.displayName, textWidth, 2),
  );
  const originalDate = $derived(
    preferences.showOriginalDate
      ? formatCountdownOriginalDate(model.event, preferences, i18n)
      : "",
  );
  const occurrenceDate = $derived(
    preferences.showOccurrenceDate
      ? formatCountdownOccurrenceDate(model.occurrence, preferences, i18n)
      : "",
  );
  const primaryDate = $derived(
    occurrenceDate || originalDate,
  );
  const originalDiffersFromOccurrence = $derived(
    model.event.calendar !== "solar" ||
      model.event.date !== model.occurrence.localDate,
  );
  const detailText = $derived.by(() => {
    const details: string[] = [];
    if (
      originalDate &&
      occurrenceDate &&
      originalDiffersFromOccurrence
    )
      details.push(`${originalDate}`);
    if (preferences.showCountLabel && model.countLabel)
      details.push(model.countLabel);
    if (preferences.showCategory && model.categoryLabel)
      details.push(model.categoryLabel);
    if (preferences.showLunarDate && model.occurrence.lunarDateLabel)
      details.push(model.occurrence.lunarDateLabel);
    if (preferences.showTags && model.event.tags.length)
      details.push(model.event.tags.map((tag) => `#${tag}`).join(" "));
    return details.join(" · ");
  });
  const metadataLines = $derived.by(() => {
    const limit = variant === "center" ? 3 : 2;
    const lines = primaryDate
      ? [truncateCountdownSvgText(primaryDate, textWidth)]
      : [];
    return [
      ...lines,
      ...wrapCountdownSvgText(
        detailText,
        textWidth,
        Math.max(0, limit - lines.length),
      ),
    ].slice(0, limit);
  });

  // --- image 变体专用：日期与元数据 ---
  const imagePrimaryDate = $derived.by(() => {
    if (variant !== "image") return "";
    const isYearly = model.event.recurrence === "yearly";
    if (isYearly) {
      return preferences.showOriginalDate
        ? formatCountdownOriginalDate(model.event, preferences, i18n)
        : "";
    }
    return (
      (preferences.showOccurrenceDate
        ? formatCountdownOccurrenceDate(model.occurrence, preferences, i18n)
        : "") ||
      (preferences.showOriginalDate
        ? formatCountdownOriginalDate(model.event, preferences, i18n)
        : "")
    );
  });

  const imageDetailText = $derived.by(() => {
    if (variant !== "image") return "";
    const details: string[] = [];
    if (preferences.showCountLabel && model.countLabel)
      details.push(model.countLabel);
    if (preferences.showCategory && model.categoryLabel)
      details.push(model.categoryLabel);
    return details.join(" · ");
  });

  const imageMetadataLines = $derived.by(() => {
    if (variant !== "image") return [];
    const limit = 1;
    const lines: string[] = [];
    if (imagePrimaryDate) {
      lines.push(truncateCountdownSvgText(imagePrimaryDate, textWidth));
    }
    const extraLines = wrapCountdownSvgText(
      imageDetailText,
      textWidth,
      Math.max(0, limit - lines.length),
    );
    return [...lines, ...extraLines].slice(0, 2);
  });

  const imageTitleBaseY = $derived.by(() => {
    if (variant !== "image") return 0;
    const titleHeight = titleLines.length * 8;
    const topBoundary = 50;
    const bottomBoundary = 85;
    const availableSpace = bottomBoundary - topBoundary;
    return Math.round(topBoundary + (availableSpace - titleHeight) / 2);
  });

  const imageDateBaseY = $derived.by(() => {
    if (variant !== "image") return 0;
    return 78;
  });
</script>

<svg
  class="shp-countdown-card-svg"
  class:shp-countdown-card-svg-image={variant === "image"}
  class:shp-countdown-card-svg-classic={variant === "classic"}
  class:shp-countdown-card-svg-center={variant === "center"}
  width="100%"
  height="100%"
  viewBox="0 0 100 100"
  preserveAspectRatio="xMidYMid meet"
  role="img"
  aria-label={`${model.displayName}，${model.relativeLabel}`}
>
  <title>{model.displayName}，{model.relativeLabel}</title>
  {#if variant === "image"}
    <rect
      class="shp-countdown-card-svg-overlay"
      x="5"
      y="5"
      width="90"
      height="90"
      rx="5"
      ry="5"
    />
    <line
      class="shp-countdown-card-svg-divider"
      x1="15"
      y1="52"
      x2="85"
      y2="52"
    />
    <!-- 1. 大数字 -->
    <text
      class="shp-countdown-card-svg-relative"
      x="50"
      y="28"
      style={`font-size:${countdownFontSize}px`}>{countdownText}</text
    >
    <!-- 2. 单位 -->
    {#if relativeSuffix}<text
        class="shp-countdown-card-svg-relative-suffix"
        x="50"
        y="45">{relativeSuffix}</text
      >{/if}
    <!-- 3. 分隔线（上移并缩窄） -->
    <!-- 4. 标题（动态居中） -->
    {#each titleLines as titleLine, index}<text
        class="shp-countdown-card-svg-title"
        x="50"
        y={imageTitleBaseY + index * 8}>{titleLine}</text
      >{/each}
    <!-- 5. 日期（底部简洁信息） -->
    {#each imageMetadataLines as metadataLine, index}<text
        class="shp-countdown-card-svg-date"
        x="50"
        y={imageDateBaseY + index * 9}>{metadataLine}</text
      >{/each}
  {:else if variant === "classic"}
    <rect
      class="shp-countdown-card-svg-classic-header"
      x="0"
      y="0"
      width="100"
      height="30"
    />
    {#each titleLines as titleLine, index}<text
        class="shp-countdown-card-svg-classic-title"
        x="50"
        y={15 + index * 11}>{titleLine}</text
      >{/each}
    <text
      class="shp-countdown-card-svg-classic-relative"
      x="50"
      y="53"
      style={`font-size:${countdownFontSize}px`}>{countdownText}</text
    >
    {#if relativeSuffix}<text
        class="shp-countdown-card-svg-classic-suffix"
        x="50"
        y="70">{relativeSuffix}</text
      >{/if}
    {#each metadataLines as metadataLine, index}<text
        class="shp-countdown-card-svg-classic-date"
        x="50"
        y={84 + index * 10}>{metadataLine}</text
      >{/each}
  {:else}
    <!-- 1. 右上角圆形装饰 -->
    <circle
      class="shp-countdown-card-svg-center-decoration"
      cx="88"
      cy="14"
      r="19"
    />
    <!-- 2. 标题左侧强调色条 -->
    <rect
      class="shp-countdown-card-svg-center-accent"
      x="10"
      y="8"
      width="3"
      height={titleLines.length > 1 ? 20 : 13}
      rx="1.5"
    />
    <!-- 3. 标题文字（多行） -->
    {#each titleLines as titleLine, index}<text
        class="shp-countdown-card-svg-center-title"
        x="17"
        y={14 + index * 9}>{titleLine}</text
      >{/each}
    <!-- 5. 核心倒计时数字（动态字号） -->
    <text
      class="shp-countdown-card-svg-center-relative"
      x="50"
      y="50"
      style={`font-size:${countdownFontSize}px`}>{countdownText}</text
    >
    <!-- 6. 单位后缀（如"天"） -->
    {#if relativeSuffix}<text
        class="shp-countdown-card-svg-center-unit"
        x="50"
        y="68">{relativeSuffix}</text
      >{/if}
    <!-- 7. 分割线 -->
    <line
      class="shp-countdown-card-svg-center-divider"
      x1="13"
      y1="75"
      x2="87"
      y2="75"
    />
    <!-- 8. 底部日期/元数据信息 -->
    {#each metadataLines as metadataLine, index}<text
        class="shp-countdown-card-svg-center-date"
        x="50"
        y={83 + index * 8}>{metadataLine}</text
      >{/each}
  {/if}
</svg>

<style>
  .shp-countdown-card-svg {
    display: block;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: visible;
    color: currentColor;
    font-family: inherit;
    pointer-events: none;
  }
  .shp-countdown-card-svg text {
    font-family: inherit;
    text-anchor: middle;
    dominant-baseline: middle;
  }
  .shp-countdown-card-svg-overlay {
    fill: rgba(0, 0, 0, 0.5);
  }
  .shp-countdown-card-svg-divider {
    stroke: currentColor;
    stroke-width: 1;
    stroke-linecap: round;
    stroke-dasharray: 10 6;
    opacity: 0.8;
  }
  .shp-countdown-card-svg-image text {
    fill: currentColor;
  }
  .shp-countdown-card-svg-title {
    font-size: 9px;
    font-weight: 600;
  }
  .shp-countdown-card-svg-relative {
    font-weight: 600;
  }
  .shp-countdown-card-svg-relative-suffix {
    font-size: 7px;
    opacity: 0.88;
  }
  .shp-countdown-card-svg-date {
    font-size: 6.5px;
    opacity: 0.82;
  }
  .shp-countdown-card-svg-classic-header {
    fill: var(--shp-card2-accent, #000);
  }
  .shp-countdown-card-svg-classic-title {
    fill: #fff;
    font-size: 9px;
    font-weight: 600;
  }
  .shp-countdown-card-svg-classic-relative {
    fill: var(--b3-theme-on-background, #1f2328);
    font-weight: 600;
  }
  .shp-countdown-card-svg-classic-suffix,
  .shp-countdown-card-svg-classic-date {
    fill: var(--b3-theme-on-surface, rgba(0, 0, 0, 0.62));
  }
  .shp-countdown-card-svg-classic-suffix {
    font-size: 7px;
  }
  .shp-countdown-card-svg-classic-date {
    font-size: 6.5px;
  }
  .shp-countdown-card-svg-center-decoration {
    fill: color-mix(
      in srgb,
      var(--b3-theme-primary, #4285f4) 9%,
      transparent
    );
  }
  .shp-countdown-card-svg-center-accent {
    fill: var(--b3-theme-primary, #4285f4);
  }
  .shp-countdown-card-svg-center-title {
    fill: var(--b3-theme-on-background, #1f2328);
    font-size: 8px;
    font-weight: 650;
    text-anchor: start !important;
  }
  .shp-countdown-card-svg-center-relative {
    fill: var(--b3-theme-primary, #4285f4);
    font-weight: 700;
    letter-spacing: -0.5px;
  }
  .shp-countdown-card-svg-center-unit {
    fill: var(--b3-theme-on-surface, #69707a);
    font-size: 7px;
    font-weight: 500;
  }
  .shp-countdown-card-svg-center-divider {
    stroke: var(--b3-border-color, #d9d9d9);
    stroke-width: 0.65;
  }
  .shp-countdown-card-svg-center-date {
    fill: var(--b3-theme-on-surface, #69707a);
    font-size: 6.5px;
  }
</style>
