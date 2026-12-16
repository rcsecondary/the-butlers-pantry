import { createContext, useContext, useEffect, useState } from "react";

/** Short-lived feedback is independent of the last reversible save. */
export const Feedback = createContext<((text: string) => void) | null>(null);

/** Publish feedback without inserting content into the triggering control. */
export function useFeedback() {
	const show = useContext(Feedback);
	if (!show) throw new Error("Missing feedback provider");
	return show;
}

/** Each new message starts its own dismissal clock. */
export function Toast({
	text,
	undo,
	dismiss,
}: {
	text: string;
	undo?: () => void;
	dismiss: () => void;
}) {
	const duration = undo ? 10000 : 3200;
	const [expired, setExpired] = useState(false);
	const [focused, setFocused] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setExpired(true), duration);
		return () => clearTimeout(timer);
	}, [duration]);
	useEffect(() => {
		if (expired && !focused) dismiss();
	}, [expired, focused, dismiss]);
	return (
		<fieldset
			aria-label="Notification"
			className="save-toast"
			onFocus={() => setFocused(true)}
			onBlur={(e) => {
				if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
			}}
		>
			<span aria-live="polite">{text}</span>
			{undo && (
				<button type="button" onClick={undo}>
					Undo
				</button>
			)}
			<button type="button" aria-label="Dismiss notification" onClick={dismiss}>
				×
			</button>
			<div
				aria-hidden="true"
				className="toast-clock"
				style={{ animationDuration: `${duration}ms` }}
			/>
		</fieldset>
	);
}
