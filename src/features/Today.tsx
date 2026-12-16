import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";
import { shoppingList } from "../domain/groceries";
import { mealSlots, type Pantry, type Save, timerTone } from "../domain/model";
import { shift, today, week } from "../domain/week";
import { RecipePhoto } from "./RecipeSource";
import { TimerPreferences } from "./TimerAudio";

/** Always show the local calendar day, independent of the week being browsed. */
export function Today({
	data,
	pick,
}: {
	data: Pantry;
	pick: (date: string) => void;
}) {
	const [date, setDate] = useState(today);
	useEffect(() => {
		const refresh = () => setDate(today());
		const tick = setInterval(refresh, 30000);
		document.addEventListener("visibilitychange", refresh);
		return () => {
			clearInterval(tick);
			document.removeEventListener("visibilitychange", refresh);
		};
	}, []);
	const days = week(date, data.start);
	const planned = data.entries.filter((e) => days.includes(e.date));
	const scheduled = planned.filter((e) => !e.weekOnly && e.date === date);
	const slots = new Set([...mealSlots, ...scheduled.map((e) => e.slot)]);
	const upcoming = Array.from({ length: 6 }, (_, i) => {
		const day = shift(date, i + 1);
		const dishes = data.entries.filter((e) => !e.weekOnly && e.date === day);
		return { day, dishes };
	});
	const flexible = planned.filter((e) => e.weekOnly);
	const groceries = shoppingList(data, days);
	const extras = data.extras.filter((item) => days.includes(item.date));
	const total = groceries.length + extras.length;
	const remaining =
		groceries.filter(
			(row) =>
				!row.parts.every((part) => data.checks[part.check] >= part.total),
		).length + extras.filter((item) => !item.done).length;
	return (
		<div className="today-view">
			<div className="today-heading">
				<div>
					<p className="today-date">
						{new Date(date).toLocaleDateString(undefined, {
							weekday: "long",
							month: "long",
							day: "numeric",
							timeZone: "UTC",
						})}
					</p>
					<h1>Today's menu</h1>
				</div>
				<section
					className="today-shopping"
					aria-labelledby="today-shopping-title"
					data-complete={total > 0 && remaining === 0}
				>
					<div>
						<h2 id="today-shopping-title">This week's shopping</h2>
						<p
							className="today-shopping-status"
							aria-live="polite"
							aria-atomic="true"
						>
							{!total
								? "Your list is empty"
								: remaining
									? `${remaining} ${remaining === 1 ? "item" : "items"} left`
									: "All done!"}
						</p>
					</div>
					<button
						type="button"
						className="light"
						onClick={() => {
							pick(date);
							location.hash = "shop";
						}}
					>
						<span>Open shopping list</span>
						<ArrowUpRight aria-hidden="true" />
					</button>
				</section>
			</div>
			<div className="today-layout">
				<section className="today-meals" aria-label="Today's meals">
					{!scheduled.length && (
						<article className="today-empty">
							<h2>Nothing scheduled today</h2>
							<p>
								{flexible.length
									? "Choose a dish from this week's Any day list or add a new recipe."
									: "Choose a recipe for today and its ingredients will appear on your shopping list."}
							</p>
							<a className="slot-cook" href={`#week/${date}/day`}>
								Plan a meal
							</a>
						</article>
					)}
					{Array.from(slots, (slot) => {
						const dishes = scheduled.filter((e) => e.slot === slot);
						if (!dishes.length) return null;
						return (
							<article key={slot}>
								<h2>{slot}</h2>
								{dishes.map(({ id, recipe: r, servings }) => (
									<div className="today-dish" key={id}>
										<RecipePhoto recipe={r} />
										<div>
											<strong>{r.name}</strong>
											<small>
												{servings} {servings === 1 ? "serving" : "servings"}
												{r.prep !== null && r.cook !== null
													? ` · ${r.prep + r.cook} min`
													: ""}
											</small>
										</div>
									</div>
								))}
								<a
									className="slot-cook"
									href={`#cook/${encodeURIComponent(dishes[0].id)}`}
								>
									Start cooking
								</a>
							</article>
						);
					})}
				</section>
				<aside className="today-ahead" aria-label="Coming up">
					<h2>Coming up</h2>
					<div className="today-upcoming-grid">
						{upcoming.map(({ day, dishes }, i) => {
							if (i && !dishes.length) return null;
							return (
								<section key={day}>
									<h3>
										<a href={`#week/${day}/day`}>
											{i === 0
												? "Tomorrow"
												: new Date(day).toLocaleDateString(undefined, {
														weekday: "long",
														month: "short",
														day: "numeric",
														timeZone: "UTC",
													})}
										</a>
									</h3>
									{!dishes.length && (
										<p>
											No meals scheduled.{" "}
											<a href={`#week/${day}/day`}>Plan tomorrow</a>
										</p>
									)}
									{Array.from(
										new Set([...mealSlots, ...dishes.map((e) => e.slot)]),
										(slot) => {
											const group = dishes.filter((e) => e.slot === slot);
											return (
												group.length > 0 && (
													<div className="upcoming-slot" key={slot}>
														<span className="tag" data-slot={slot}>
															{slot}
														</span>
														<span>
															{group.map((e) => e.recipe.name).join(" · ")}
														</span>
													</div>
												)
											);
										},
									)}
								</section>
							);
						})}
						{flexible.length > 0 && (
							<section>
								<h3>
									<a href={`#week/${date}`}>Any day this week</a>
								</h3>
								{flexible.map((e) => (
									<div key={e.id} className="upcoming-slot">
										<span className="tag" data-slot={e.slot}>
											{e.slot}
										</span>
										<span>{e.recipe.name}</span>
									</div>
								))}
							</section>
						)}
					</div>
				</aside>
			</div>
		</div>
	);
}

/** Save recipe defaults without changing existing planned meals. */
export function Preferences({ data, save }: { data: Pantry; save: Save }) {
	return (
		<form
			className="panel"
			onSubmit={(event) => {
				event.preventDefault();
				const form = new FormData(event.currentTarget);
				save({
					household: Number(form.get("household")) || undefined,
					noPork: form.has("noPork"),
					exclusions: String(form.get("exclude")).trim(),
					startToday: form.get("landing") === "today",
					timerSound: timerTone.parse(form.get("timerSound")),
					timerMuted: form.has("timerMuted"),
					timerVolume: Number(form.get("timerVolume")),
				});
			}}
		>
			<h2>Everyday preferences</h2>
			<label>
				Household size
				<input
					type="number"
					name="household"
					min={1}
					max={999}
					defaultValue={data.household}
					placeholder="No preference"
				/>
			</label>
			<small>
				Recommended recipes prioritize similar serving sizes. Portions change
				only when you adjust them.
			</small>
			<label>
				<input type="checkbox" name="noPork" defaultChecked={data.noPork} /> No
				pork by default
			</label>
			<label>
				Ingredients to exclude by default
				<input
					name="exclude"
					placeholder="e.g. mushrooms, olives"
					defaultValue={data.exclusions}
				/>
			</label>
			<small>
				Separate ingredients with commas. Filters check listed ingredients, not
				allergens. Existing plans won't change.
			</small>
			<label>
				Start page
				<select
					name="landing"
					defaultValue={data.startToday === false ? "recipes" : "today"}
				>
					<option value="today">Today</option>
					<option value="recipes">Recipes</option>
				</select>
			</label>
			<TimerPreferences data={data} />
			<button type="submit">Save preferences</button>
		</form>
	);
}
