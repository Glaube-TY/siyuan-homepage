import { LEGACY_WIDGET_ICON_FALLBACKS } from "../../../widgetPresentation/iconResolver";
import { WIDGET_PRESENTATION_CONTRACT_VERSION, type WidgetPresentationManifest } from "../../../widgetPresentation/types";

export const classicWidgetPresentation: WidgetPresentationManifest = Object.freeze({
    contractVersion: WIDGET_PRESENTATION_CONTRACT_VERSION,
    generic: Object.freeze({ id: "classic.legacy" }),
    icons: LEGACY_WIDGET_ICON_FALLBACKS,
});
