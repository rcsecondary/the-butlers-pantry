import { useState } from "react";
import type { filters } from "../domain/discovery";
import {
	type Entry,
	enabledSlots,
	type Pantry,
	type Recipe,
} from "../domain/model";
import { suggestSides } from "../domain/pairings";
import { shift, today, week } from "../domain/week";

const dayLabel = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});

function show(dialog: HTMLDialogElement | null) {
	dialog?.showModal();
}

export function AddToPlan({
	data,
	recipe,
	recipes,
	f,
	initialServings,
	days,
	close,
	add,
}: {
	data: Pantry;
	recipe: Recipe;
	recipes: Recipe[];
	f: typeof filters;
	initialServings: number;
	days: string[];
	close: () => void;
	add: (entries: Entry[], start: string) => void;
}) {
	const slots = enabledSlots(data.slots);
	const first = week(today(), data.start)[0];
	const [start, setStart] = useState(days[6] < today() ? first : days[0]);
	const dates = week(start, data.start);
	const [day, setDay] = useState("");
	const [slot, setSlot] = useState<string>(
		slots.find((s) => s === f.meal) ??
			recipe.mealTypes?.find((s) => slots.some((option) => option === s)) ??
			slots.at(-1) ??
			"",
	);
	const [servings, setServings] = useState(String(initialServings));
	const suggestions = suggestSides(recipe, recipes, f);
	const planned = data.entries.filter((entry) => dates.includes(entry.date));
	function occupants(date: string, meal: string) {
		return planned.filter(
			(entry) =>
				(entry.weekOnly ? "" : entry.date) === date &&
				entry.slot.toLowerCase() === meal.toLowerCase(),
		);
	}
	const occupied = occupants(day, slot);
	return (
		<dialog
			ref={show}
			className="import-dialog library-plan"
			aria-labelledby="plan-title"
			onClose={close}
		>
			<h2 id="plan-title">Add to plan</h2>
			<p>{recipe.name}</p>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					if (
						!slots.some((s) => s === slot) ||
						start < week(today(), data.start)[0]
					)
						return;
					const ids = new FormData(event.currentTarget).getAll("side");
					const sides = suggestions
						.filter(({ side }) => ids.includes(side.id))
						.map(({ side }) => side);
					event.currentTarget.closest("dialog")?.close();
					add(
						[recipe, ...sides].map((dish) => ({
							id: crypto.randomUUID(),
							recipe: dish,
							servings: Number(servings),
							slot,
							date: day || dates[3],
							weekOnly: !day,
						})),
						start,
					);
				}}
			>
				{slots.length ? (
					<>
						<label>
							Week starting
							<input
								type="date"
								min={first}
								required
								value={start}
								onChange={(event) => {
									const date = event.target.value;
									if (!date || date < first) return;
									setStart(week(date, data.start)[0]);
									setDay("");
								}}
							/>
						</label>
						<div className="row">
							<button
								type="button"
								className="light"
								disabled={start <= first}
								onClick={() => {
									setStart(shift(start, -7));
									setDay("");
								}}
							>
								Previous week
							</button>
							<button
								type="button"
								className="light"
								onClick={() => {
									setStart(shift(start, 7));
									setDay("");
								}}
							>
								Next week
							</button>
						</div>
						<label>
							Day
							<select
								value={day}
								onChange={(event) => setDay(event.target.value)}
							>
								{["", ...dates].map((date) => {
									const count = occupants(date, slot).length;
									return (
										<option key={date} value={date}>
											{date ? dayLabel.format(new Date(date)) : "Any day"} ·{" "}
											{count ? `${count} planned` : "Open"}
										</option>
									);
								})}
							</select>
						</label>
						<div className="library-plan-fields">
							<label>
								Meal slot
								<select
									value={slot}
									onChange={(event) => setSlot(event.target.value)}
								>
									{slots.map((s) => (
										<option key={s} value={s}>
											{s} ({occupants(day, s).length})
										</option>
									))}
								</select>
							</label>
							<label>
								Servings
								<input
									type="number"
									required
									min={1}
									max={999}
									value={servings}
									onChange={(event) => setServings(event.target.value)}
								/>
							</label>
						</div>
						<small aria-live="polite">
							{occupied.length
								? `Adding alongside: ${occupied.map((entry) => entry.recipe.name).join(", ")}. Nothing will be replaced.`
								: `No ${slot.toLowerCase()} dishes here yet.`}
						</small>
						{suggestions.length > 0 && (
							<fieldset className="pairings">
								<legend>Suggested sides</legend>
								<small>Optional · Same servings, slot and shopping list.</small>
								{suggestions.map(({ side, reason, time }) => (
									<label key={side.id}>
										<input type="checkbox" name="side" value={side.id} />
										<span>
											{side.name}
											{time !== null ? ` · ${time} min` : ""}
											<small>{reason}</small>
										</span>
									</label>
								))}
							</fieldset>
						)}
					</>
				) : (
					<p>Enable a meal slot in Settings before adding meals.</p>
				)}
				<div className="row library-dialog-actions">
					<button
						type="button"
						className="light"
						onClick={(event) => event.currentTarget.closest("dialog")?.close()}
					>
						Cancel
					</button>
					{slot && (
						<button type="submit">{day ? "Add to day" : "Add to week"}</button>
					)}
				</div>
			</form>
		</dialog>
	);
}
