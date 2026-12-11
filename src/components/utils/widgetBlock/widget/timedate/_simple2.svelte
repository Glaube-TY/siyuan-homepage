<script lang="ts">
	import { useI18n } from "@/i18n/svelteI18n";
	import { onMount } from "svelte";
	import { getImage } from "@/components/tools/getImage";
	import { subscribeSharedSecondClock } from "./sharedSecondClock";
	const { date: localizedDate } = useI18n();

	interface Props {
		contentTypeJson?: string;
	}

	let { contentTypeJson = "{}" }: Props = $props();
	const parsed = $derived(JSON.parse(contentTypeJson));

	let simple2RemoteBg =
		$state("https://haowallpaper.com/link/common/file/previewFileImg/17882739641666944");
	const simple2LocalBg = $derived(parsed.data?.simple2LocalBg || "");
	const simple2BgSelect = $derived(parsed.data?.simple2BgSelect || "remote");
	const clockBackdrop = $derived(simple2BgSelect === "remote" ? simple2RemoteBg : simple2LocalBg);

	let date = new Date();
	let month = $state(date.getMonth() + 1);
	let week = $state(date.getDay());
	let day = $state(date.getDate());
	let hour = $state(date.getHours());
	let minute = $state(date.getMinutes());

	const weekdayNames = Array.from({ length: 7 }, (_, day) => localizedDate(new Date(2023, 0, day + 1), { weekday: "short" }));

	onMount(() => {
		simple2RemoteBg = parsed.data?.simple2RemoteBg || simple2RemoteBg;
		if (simple2BgSelect === "remote" && simple2RemoteBg) {
			getImage(simple2RemoteBg).then((url) => {
				simple2RemoteBg = url;
			});
		}

		return subscribeSharedSecondClock((now) => {
			date = now;
			month = date.getMonth() + 1;
			week = date.getDay();
			day = date.getDate();
			hour = date.getHours();
			minute = date.getMinutes();
		});
	});
</script>

<div
	class="content-display-simple2"
	data-clock-backdrop={clockBackdrop ? "true" : undefined}
	style="
        background-image: url({clockBackdrop});
        background-size: cover;
        background-position: center;
        background-repeat: no-repeat;
    "
>
	<svg viewBox="0 0 100 100">
		<rect class="clock-face" x="10" y="10" width="80" height="80" rx="5" />

		<line
			x1="30"
			y1="50"
			x2="70"
			y2="50"
			stroke="rgba(255, 255, 255, 0.8)"
			stroke-width="1"
		/>

		<text
			x="20"
			y="40"
			font-size="30"
			font-weight="bold"
			fill="rgba(255, 255, 255, 0.8)"
		>
			{hour.toString().padStart(2, "0")}
		</text>

		<text
			x="50"
			y="80"
			font-size="30"
			font-weight="bold"
			fill="rgba(255, 255, 255, 0.8)"
		>
			{minute.toString().padStart(2, "0")}
		</text>

		<text
			x="55"
			y="40"
			font-size="8"
			font-weight="semibold"
			fill="rgba(255, 255, 255, 0.8)"
		>
			{month}/{day}
		</text>

		<text
			x="20"
			y="65"
			font-size="8"
			font-weight="semibold"
			fill="rgba(255, 255, 255, 0.8)"
		>
			{weekdayNames[week]}
		</text>
	</svg>
</div>

<style lang="scss">
	.content-display-simple2 {
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;

		.clock-face {
			fill: rgba(0, 0, 0, 0.5);
		}
	}
</style>
