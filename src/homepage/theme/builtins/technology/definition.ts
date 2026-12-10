import { HOMEPAGE_THEME_API_VERSION } from "../../api/themeApiVersion";
import type { HomepageThemeDefinition } from "../../api/types";
import TechnologyTheme from "./TechnologyTheme.svelte";
import { technologyWidgetPresentation } from "./widgets/manifest";

export const definition: HomepageThemeDefinition = {
    apiVersion: HOMEPAGE_THEME_API_VERSION,
    id: "builtin.technology",
    name: "科技",
    description: "用浅灰蓝与深石板色呈现精密面板、青蓝标记和等宽数字。",
    version: "1.0.0",
    author: "Glaube-TY",
    access: "vip",
    surfaces: ["desktop-homepage"],
    renderer: TechnologyTheme,
    widgetPresentation: technologyWidgetPresentation,
    preview: { tags: ["科技", "仪表", "双模式"] },
    features: { banner: true, widgetAppearance: "theme-controlled" },
};

export default definition;
