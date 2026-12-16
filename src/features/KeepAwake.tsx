import { useEffect, useEffectEvent, useState } from "react";
import { useFeedback } from "./Notifications";

/** Hold a screen lock only while this view is visible and the user opts in. */
export function KeepAwake() {
	const [on, toggle] = useState(false);
	const report = useEffectEvent(useFeedback());
	useEffect(() => {
		if (!on) return;
		let disposed = false;
		let lock: WakeLockSentinel | undefined;
		async function acquire() {
			if (document.hidden || (lock && !lock.released)) return;
			try {
				const next = await navigator.wakeLock.request("screen");
				if (disposed) await next.release();
				else {
					lock = next;
					next.addEventListener("release", () => {
						if (!disposed && !document.hidden && lock === next) {
							toggle(false);
							report("Screen lock released by device.");
						}
					});
				}
			} catch {
				if (disposed) return;
				report("Your device could not keep the screen awake.");
				toggle(false);
			}
		}
		void acquire();
		document.addEventListener("visibilitychange", acquire);
		return () => {
			disposed = true;
			document.removeEventListener("visibilitychange", acquire);
			void lock
				?.release()
				.catch((e) => console.warn("Unable to release screen lock", e));
		};
	}, [on]);
	if (!navigator.wakeLock) return null;
	return (
		<div>
			<button
				type="button"
				aria-pressed={on}
				className={`wake-toggle ${on ? "" : "light"}`}
				onClick={() => {
					toggle(!on);
				}}
			>
				Keep screen awake
			</button>
		</div>
	);
}
