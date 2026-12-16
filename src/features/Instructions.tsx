import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { z } from "zod";
import { cookingMeasure } from "../domain/groceries";
import type { Recipe } from "../domain/model";
import { portions, publication } from "../domain/recipes";
import { KeepAwake } from "./KeepAwake";
import { useDishAlarm } from "./TimerAudio";
import "./instructions.css";

const checks = z.array(z.number().int().nonnegative());
const progressSchema = z.object({
	snapshot: z.string(),
	done: checks,
	ready: checks,
	large: z.boolean(),
	timer: z
		.object({
			end: z.number().int().positive(),
			step: z.number().int().positive(),
		})
		.nullable(),
});
type Progress = z.infer<typeof progressSchema>;

function restore(key: string, snapshot: string): Progress {
	try {
		const raw = localStorage.getItem(key);
		if (raw) {
			const saved = progressSchema.parse(JSON.parse(raw));
			if (saved.snapshot === snapshot) return saved;
		}
	} catch {
		// A blocked store or unreadable record must not block the instructions.
	}
	return { snapshot, done: [], ready: [], timer: null, large: false };
}

function toggle(items: number[], index: number) {
	return items.includes(index)
		? items.filter((i) => i !== index)
		: [...items, index];
}

// For ranges, offer the earliest check time. Never infer a timer from a bare number.
function suggestions(text: string) {
	const times = new Map<number, string>();
	for (const match of text.matchAll(
		/(?<![\d./])\b(\d+(?:\.\d+)?)(?:\s*(?:[-–—]|to)\s*\d+(?:\.\d+)?)?\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/gi,
	)) {
		const unit = match[2].toLowerCase();
		const multiplier = unit.startsWith("h")
			? 3600
			: unit.startsWith("m")
				? 60
				: 1;
		const seconds = Math.round(Number(match[1]) * multiplier);
		if (seconds > 0 && Number.isSafeInteger(seconds * 1000 + Date.now()))
			times.set(seconds, `${match[1]} ${unit}`);
	}
	return [...times];
}

function Countdown({
	timer,
	stop,
}: {
	timer: NonNullable<Progress["timer"]>;
	stop: () => void;
}) {
	const [now, setNow] = useState(Date.now);
	const left = Math.ceil((timer.end - now) / 1000);
	const running = left > 0;
	useEffect(() => {
		if (!running) return;
		const tick = () => setNow(Date.now());
		const interval = window.setInterval(tick, 1000);
		document.addEventListener("visibilitychange", tick);
		return () => {
			window.clearInterval(interval);
			document.removeEventListener("visibilitychange", tick);
		};
	}, [running]);
	return (
		<div className="row dish-timer">
			{running ? (
				<strong role="timer">
					Step {timer.step} · {Math.floor(left / 60)}:
					{String(left % 60).padStart(2, "0")}
				</strong>
			) : (
				<strong role="alert">Time’s up · Step {timer.step}</strong>
			)}
			<button type="button" className="light" onClick={stop}>
				{running ? "Cancel timer" : "Dismiss timer"}
			</button>
		</div>
	);
}

export function Instructions({
	r,
	n,
	entryId,
}: {
	r: Recipe;
	n: number;
	entryId?: string;
}) {
	const key = `pantry:cook:${entryId === undefined ? `recipe:${r.id}` : `entry:${entryId}`}`;
	const snapshot = JSON.stringify([r.id, r.ingredients, r.steps]);
	return (
		<Guide
			standalone={entryId === undefined}
			key={JSON.stringify([key, snapshot])}
			storageKey={key}
			snapshot={snapshot}
			r={r}
			n={n}
		/>
	);
}

function Guide({
	standalone,
	r,
	n,
	storageKey,
	snapshot,
}: {
	r: Recipe;
	n: number;
	storageKey: string;
	standalone: boolean;
	snapshot: string;
}) {
	const [progress, setProgress] = useState(() => restore(storageKey, snapshot));
	const [unsaved, setUnsaved] = useState(false);
	const { done, ready, large, timer } = progress;
	const [ingredientsOpen] = useState(
		() => !matchMedia("(max-width: 760px)").matches,
	);
	const alarm = useDishAlarm(storageKey, timer?.end);
	const steps = r.steps.split("\n").filter((s) => s.trim());
	const current = steps.findIndex((_, i) => !done.includes(i));
	function update(change: Partial<Progress>) {
		if (change.timer !== undefined) alarm(change.timer?.end ?? null);
		const next = { ...progress, ...change };
		setProgress(next);
		try {
			if (!next.done.length && !next.ready.length && !next.timer && !next.large)
				localStorage.removeItem(storageKey);
			else localStorage.setItem(storageKey, JSON.stringify(next));
			setUnsaved(false);
		} catch {
			setUnsaved(true);
		}
	}
	return (
		<div className="cook-guide" data-large={large}>
			<div className="cook-toolbar">
				<div className="cook-times">
					<span>
						<Clock aria-hidden="true" /> {r.prep ?? "?"} min prep
					</span>
					<span>{r.cook ?? "?"} min cook</span>
					{r.method && (
						<span className="tag" data-method={r.method}>
							{r.method}
						</span>
					)}
				</div>
				<div className="cook-tools">
					{standalone && <KeepAwake />}
					<button
						type="button"
						className="light"
						aria-pressed={large}
						onClick={() => update({ large: !large })}
					>
						Larger text
					</button>
				</div>
			</div>
			<p className={r.special ? "recipe-warning" : undefined}>
				{r.special ? "Specialty equipment" : "Equipment"}:{" "}
				{r.tools || "Unknown"}
			</p>
			<div className="cook-workspace">
				<details open={ingredientsOpen} className="cook-ingredients">
					<summary>Ingredients</summary>
					{n !== r.servings && (
						<p>
							Only recognized quantities scale. Check unmeasured items and
							amounts in the steps.
						</p>
					)}
					<ul>
						{portions(r, n).map((i, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: Snapshot order is fixed and identical lines can repeat.
							<li key={`${index}:${i.raw}`}>
								<label>
									<input
										type="checkbox"
										checked={ready.includes(index)}
										onChange={() => update({ ready: toggle(ready, index) })}
									/>
									<span>
										{i.amount
											? `${cookingMeasure(i.amount, i.unit)} ${i.name}`
											: i.raw}
									</span>
								</label>
							</li>
						))}
					</ul>
				</details>
				<div className="cook-directions">
					<div className="cook-progress">
						<div className="row">
							<h3>Directions</h3>
							<small aria-live="polite">
								{done.length} of {steps.length} done
							</small>
						</div>
						{timer && (
							<Countdown timer={timer} stop={() => update({ timer: null })} />
						)}
						{unsaved && (
							<small role="alert">
								Progress could not be saved on this device.
							</small>
						)}
					</div>
					<ol>
						{steps.map((s, i) => (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: Step numbers identify repeated instructions in a fixed snapshot.
								key={`${i}:${s}`}
								aria-current={current === i ? "step" : undefined}
							>
								<label>
									<input
										type="checkbox"
										checked={done.includes(i)}
										onChange={() => update({ done: toggle(done, i) })}
									/>
									<span>{s}</span>
								</label>
								{suggestions(s).map(([seconds, label]) => (
									<button
										key={seconds}
										type="button"
										className="light"
										disabled={!!timer}
										onClick={() =>
											update({
												timer: {
													end: Date.now() + seconds * 1000,
													step: i + 1,
												},
											})
										}
									>
										Start timer · {label}
									</button>
								))}
							</li>
						))}
					</ol>
					<div className="cook-finish">
						<button
							type="button"
							onClick={() => {
								if (
									confirm(
										`Finish cooking ${r.name}?\n\nThis clears the ingredient and step checks and stops the timer for this dish only.`,
									)
								) {
									update({ ready: [], done: [], timer: null });
								}
							}}
						>
							Finish cooking
						</button>
					</div>
				</div>
			</div>
			<p className="cook-note">
				Nutrition per serving: {r.nutrition || "Not available"}
			</p>
			{r.source && (
				<p>
					{publication(r)
						? `Adapted from ${publication(r)?.publisher}.`
						: `Source: ${r.source}`}
				</p>
			)}
		</div>
	);
}
