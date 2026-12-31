import type Swup from "@swup/astro/client/Swup";

declare global {
	interface Window {
		swup: Swup;
	}
}
