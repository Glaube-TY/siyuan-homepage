<script lang="ts">
    import { useI18n } from "@/i18n/svelteI18n";
    import { showMessage } from "siyuan";
    import SettingSection from "@/libs/components/SettingSection.svelte";
    import SettingRow from "@/libs/components/SettingRow.svelte";
    import { canUseElectronLocalFileSystem } from "@/components/tools/runtimeEnv";
    import SiyuanIcon from "@/components/utils/shared/SiyuanIcon.svelte";
    const { t: widgetMessage } = useI18n();

    interface Props {
        sectionTitle?: string;
        rowTitle?: string;
        path?: string;
        placeholder?: string;
        buttonTitle?: string;
        desktopOnlyMessage?: string;
    }

    let {
        sectionTitle = widgetMessage("widget.common.folderSettings"),
        rowTitle = widgetMessage("widget.common.folderPath"),
        path = $bindable(""),
        placeholder = widgetMessage("widget.common.selectFolder"),
        buttonTitle = widgetMessage("widget.common.chooseFolder"),
        desktopOnlyMessage = widgetMessage("widget.media.availableOnDesktopOnly")
    }: Props = $props();

    async function selectDirectory() {
        try {
            if (!canUseElectronLocalFileSystem()) {
                return showMessage(desktopOnlyMessage);
            }
            const { filePaths } = await window
                .require("@electron/remote")
                .dialog.showOpenDialog({
                    properties: ["openDirectory", "createDirectory"]
                });

            if (filePaths && filePaths.length > 0) {
                path = filePaths[0];
            }
        } catch (error) {
            console.error("打开文件夹选择失败", error);
        }
    }
</script>

<SettingSection title={sectionTitle}>
    <SettingRow title={rowTitle}>
        <div class="file-path-group">
            <input
                type="text"
                bind:value={path}
                placeholder={placeholder}
                class="control-full"
                readonly
            />
            <button title={buttonTitle} onclick={selectDirectory} class="file-action-btn">
                <SiyuanIcon name="folder" size={14} />
            </button>
        </div>
    </SettingRow>
</SettingSection>
