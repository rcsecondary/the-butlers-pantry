import { ArrowLeft, CookingPot } from "lucide-react";
import { useState } from "react";
import { shoppingList } from "../../domain/groceries";
import { enabledSlots, type Pantry, type Save } from "../../domain/model";
import { starters } from "../../domain/recipes";
import { shift, today, week } from "../../domain/week";
import { RecipePhoto } from "../RecipeSource";
import {
	available,
	entry,
	options,
	type PickMeal,
	type Place,
	prepTip,
	presets,
	priorities,
	replacements,
	type Style,
	shortcuts,
	styleSchema,
} from "./recommend";
import "./butler.css";

const key = "pantry:butler:style:v1";
const defaults: Style = { name: "Balanced cook", goals: [], tips: true };
function loadStyle() {
	try {
		const raw = localStorage.getItem(key);
		return {
			value: raw === null ? defaults : styleSchema.parse(JSON.parse(raw)),
			message: "",
		};
	} catch {
		return {
			value: defaults,
			message: "Could not read the saved cooking style. Showing Balanced cook.",
		};
	}
}

function toggle<T>(items: T[], item: T) {
	return items.includes(item)
		? items.filter((i) => i !== item)
		: [...items, item];
}

const personaNames = Object.keys(presets).sort((a, b) => a.localeCompare(b));

function Editor({
	style,
	change,
}: {
	style: Style;
	change: (style: Style) => void;
}) {
	return (
		<>
			<label>
				Cooking style
				<select
					value={style.name}
					onChange={(e) => {
						const name = e.target.value;
						change({ ...style, name, goals: presets[name] });
					}}
				>
					{personaNames.map((name) => (
						<option key={name}>{name}</option>
					))}
				</select>
			</label>
			<fieldset>
				<legend>What matters most?</legend>
				{priorities.options.map((goal) => (
					<label key={goal}>
						<input
							type="checkbox"
							checked={style.goals.includes(goal)}
							onChange={() =>
								change({ ...style, goals: toggle(style.goals, goal) })
							}
						/>
						{goal}
					</label>
				))}
			</fieldset>
			<label>
				<input
					type="checkbox"
					checked={style.tips}
					onChange={() => change({ ...style, tips: !style.tips })}
				/>{" "}
				Show ingredient shortcuts
			</label>
		</>
	);
}

/** Keep experimental preferences outside the portable pantry profile. */
export function ButlerSettings() {
	const [stored] = useState(loadStyle);
	const [style, set] = useState(stored.value);
	const [message, report] = useState(stored.message);
	function store(reset: boolean) {
		try {
			if (reset) {
				localStorage.removeItem(key);
				set(defaults);
			} else localStorage.setItem(key, JSON.stringify(style));
			report(reset ? "Cooking style cleared." : "Cooking style saved.");
		} catch {
			report("Unable to update this browser’s cooking style.");
		}
	}
	return (
		<details className="panel butler">
			<summary>
				Cooking style · The Butler <small>Beta</small>
			</summary>
			<p>
				Choose a starting point and mix priorities. Only The Butler uses this
				style. It stays in this browser, outside pantry backups.
			</p>
			<Editor
				style={style}
				change={(s) => {
					set(s);
					report("");
				}}
			/>
			<div className="butler-toolbar">
				<button type="button" onClick={() => store(false)}>
					Save cooking style
				</button>
				<button className="light" type="button" onClick={() => store(true)}>
					Reset style
				</button>
			</div>
			<p aria-live="polite">{message}</p>
		</details>
	);
}

const dateLabel = (day: string) =>
	new Date(day).toLocaleDateString(undefined, {
		weekday: "short",
		month: "short",
		day: "numeric",
		timeZone: "UTC",
	});
const same = (a: Place, b: Place) => a.date === b.date && a.slot === b.slot;

/** Draft locally. Only an explicit acceptance sends standard entries to the planner. */
export function Butler({ data, save }: { data: Pantry; save: Save }) {
	const [stored] = useState(loadStyle);
	const [style, setStyle] = useState(stored.value);
	const [next, setNext] = useState(false);
	const [anchor] = useState(today);
	const days = week(shift(anchor, next ? 7 : 0), data.start);
	const slots = enabledSlots(data.slots);
	const [selected, select] = useState(slots.slice(-1));
	const [away, skip] = useState<string[]>([]);
	const [limit, setLimit] = useState(0);
	const [draft, setDraft] = useState<PickMeal[]>();
	const [message, report] = useState("");
	const existing = data.entries.filter((e) => days.includes(e.date));
	const places = days
		.filter((d) => !away.includes(d))
		.flatMap((date) =>
			slots.filter((s) => selected.includes(s)).map((slot) => ({ date, slot })),
		)
		.filter((p) => available(data, p));
	const recipes = [...starters, ...data.recipes];
	const targets = draft ?? places;
	const replaced = replacements(existing, targets);
	const conflicts = targets.filter((p) => replaced.some((e) => same(e, p)));
	const dishes = (p: Place) =>
		replaced
			.filter((e) => same(e, p))
			.map((e) => e.recipe.name)
			.join(", ");
	const affected = conflicts.map(
		(p) => `${dateLabel(p.date)} · ${p.slot}: ${dishes(p)}`,
	);
	function candidates(place: Place, others: PickMeal[]) {
		return options(
			data,
			recipes,
			style,
			place,
			[...existing, ...others.map((m, i) => entry(m, String(i)))],
			limit,
		);
	}
	function generate() {
		const result: PickMeal[] = draft?.filter((m) => m.locked) ?? [];
		for (const target of targets) {
			if (result.some((m) => same(m, target))) continue;
			const choices = candidates(
				{ date: target.date, slot: target.slot },
				result,
			);
			const old = draft?.find((m) => same(m, target));
			const chosen =
				choices.find((m) => m.recipe.id !== old?.recipe.id) ?? choices[0];
			if (chosen) result.push(chosen);
		}
		const ordered = targets.flatMap((p) => result.filter((m) => same(m, p)));
		setDraft(ordered);
		report(
			ordered.length < targets.length
				? "Some slots had no matching recipe. Try a longer time limit or fewer meals."
				: "",
		);
	}
	function edit(meal: PickMeal, replacement?: PickMeal) {
		setDraft(
			draft?.flatMap((m) =>
				m !== meal ? [m] : replacement ? [replacement] : [],
			),
		);
		report("");
	}
	function accept() {
		if (!draft?.length) return;
		if (
			draft.some((m) => !available(data, m)) ||
			week(today(), data.start)[0] !== week(anchor, data.start)[0]
		) {
			report(
				"Dates or slots changed. Reopen The Butler to start a fresh draft.",
			);
			return;
		}
		if (
			affected.length &&
			!window.confirm(
				`Replace these meals, including sides?\n\n${affected.join("\n")}\n\nOther meals will stay unchanged.`,
			)
		)
			return;
		save({
			entries: [
				...data.entries.filter((e) => !replaced.includes(e)),
				...draft.map((m) => entry(m, crypto.randomUUID())),
			],
		});
		location.hash = `week/${days[0]}`;
	}
	return (
		<div className="panel butler">
			<a className="butler-back" href="#week">
				<ArrowLeft size={18} aria-hidden="true" />
				<span>Back to planner</span>
			</a>
			<h1>
				The Butler <small>Beta</small>
			</h1>
			<p>
				{dateLabel(days[0])} – {dateLabel(days[6])} · {style.name}
			</p>
			{stored.message && <p role="alert">{stored.message}</p>}
			{!draft ? (
				<form
					onSubmit={(e) => {
						e.preventDefault();
						generate();
					}}
				>
					<p>
						Choose meals to plan or replace. Nothing changes until you accept
						the draft.
					</p>
					<label>
						Plan for
						<select
							value={next ? "next" : "current"}
							onChange={(e) => {
								setNext(e.target.value === "next");
								skip([]);
							}}
						>
							<option value="current">This week</option>
							<option value="next">Next week</option>
						</select>
					</label>
					<fieldset>
						<legend>Days at home</legend>
						{days
							.filter((d) => d >= anchor)
							.map((day) => (
								<label key={day}>
									<input
										type="checkbox"
										checked={!away.includes(day)}
										onChange={() => skip(toggle(away, day))}
									/>
									{dateLabel(day)}
								</label>
							))}
					</fieldset>
					<fieldset>
						<legend>Meals</legend>
						{slots.map((slot) => (
							<label key={slot}>
								<input
									type="checkbox"
									checked={selected.includes(slot)}
									onChange={() => select(toggle(selected, slot))}
								/>
								{slot}
							</label>
						))}
					</fieldset>
					{affected.length > 0 && (
						<div className="butler-warning">
							<strong>Meals at risk of replacement</strong>
							{affected.map((line) => (
								<div key={line}>{line}</div>
							))}
							Uncheck a day or meal to keep it. Only accepted slots replace
							existing dishes and sides.
						</div>
					)}
					<label>
						Prep + cook time per meal
						<select
							value={limit}
							onChange={(e) => setLimit(Number(e.target.value))}
						>
							{[0, 15, 30, 45, 60, 90].map((n) => (
								<option key={n} value={n}>
									{n ? `Up to ${n} minutes` : "Any duration"}
								</option>
							))}
						</select>
					</label>
					<div className="butler-style">
						<strong>Style for this draft</strong>
						<Editor style={style} change={setStyle} />
					</div>
					{places.length === 0 && <p>Select at least one day and meal.</p>}
					<button type="submit" disabled={!places.length}>
						Suggest my week
					</button>
				</form>
			) : (
				<>
					<div className="row">
						<button
							type="button"
							className="light"
							onClick={() => {
								setDraft(undefined);
								report("");
							}}
						>
							Change choices
						</button>
						<button
							type="button"
							className="light"
							disabled={!draft.some((m) => !m.locked)}
							onClick={generate}
						>
							Regenerate unlocked
						</button>
					</div>
					<p>
						Remove a suggestion to keep the original meal. Leaving this page
						discards the draft.
					</p>
					{style.tips && (
						<small>
							Checked shortcuts update groceries and cooking steps for this plan
							only. Times are for the original recipe.
						</small>
					)}
					<form
						onSubmit={(e) => {
							e.preventDefault();
							accept();
						}}
					>
						{draft.map((m) => {
							const ideas = style.tips
								? shortcuts(
										data,
										m.recipe,
										m.servings > 0 && m.servings <= 999
											? m.servings
											: m.recipe.servings,
									)
								: [];
							const tip =
								style.tips && !ideas.length && prepTip(data, m.recipe);
							return (
								<section
									key={`${m.date}:${m.slot}`}
									aria-label={`${dateLabel(m.date)} ${m.slot}`}
								>
									<div>
										<div className="butler-heading">
											<div className="butler-photo">
												<RecipePhoto key={m.recipe.id} recipe={m.recipe} />
												<CookingPot size={22} aria-hidden="true" />
											</div>
											<div>
												<strong>
													{dateLabel(m.date)} · {m.slot}
												</strong>
												<h2>{m.recipe.name}</h2>
											</div>
										</div>
										{dishes(m) && (
											<p className="butler-warning">
												<strong>Replaces:</strong> {dishes(m)}
											</p>
										)}
										<p className="butler-reasons">{m.reasons.join(" · ")}</p>
									</div>
									<div className="butler-actions">
										<label>
											Servings
											<input
												type="number"
												required
												min={1}
												max={999}
												value={m.servings || ""}
												onChange={(e) =>
													edit(m, { ...m, servings: Number(e.target.value) })
												}
											/>
										</label>
										<button
											type="button"
											className="light"
											aria-pressed={m.locked}
											onClick={() => edit(m, { ...m, locked: !m.locked })}
										>
											{m.locked ? "Unlock" : "Lock"}
										</button>
										<button
											type="button"
											className="light"
											disabled={m.locked}
											onClick={() => {
												const swap = candidates(
													{ date: m.date, slot: m.slot },
													draft,
												).at(0);
												if (swap) edit(m, swap);
												else report("No other matching recipe for this meal.");
											}}
										>
											Swap
										</button>
										<button
											type="button"
											className="light"
											disabled={m.locked}
											onClick={() => edit(m)}
										>
											Remove
										</button>
									</div>
									{ideas.length > 0 && (
										<div className="butler-options" key={m.recipe.id}>
											{ideas.map(({ product, tip, change }) => (
												<div className="butler-tip" key={product}>
													{change ? (
														<label>
															<input
																type="checkbox"
																checked={
																	m.changes?.some(
																		(c) => c.product === product,
																	) ?? false
																}
																onChange={(e) => {
																	const changes = (m.changes ?? []).filter(
																		(c) => c.raw !== change.raw,
																	);
																	if (e.target.checked) changes.push(change);
																	edit(m, { ...m, changes });
																}}
															/>
															<strong>{product}</strong>
														</label>
													) : (
														<strong>Tip: {product}</strong>
													)}
													<details>
														<summary aria-label={`Details for ${product}`}>
															Details
														</summary>
														<p>{tip}</p>
													</details>
												</div>
											))}
										</div>
									)}
									{tip && (
										<details className="butler-prep">
											<summary>Prep tip</summary>
											<p>{tip}</p>
										</details>
									)}
								</section>
							);
						})}
						{draft.length > 0 ? (
							<>
								<details className="butler-groceries">
									<summary>Groceries for these suggestions</summary>
									<ul>
										{shoppingList(
											{
												...data,
												entries: draft.map((m, i) =>
													entry(
														{ ...m, servings: m.servings || m.recipe.servings },
														String(i),
													),
												),
											},
											days,
										).map((row) => (
											<li key={row.name}>
												<span>{row.name}</span>
												<strong>{row.required}</strong>
											</li>
										))}
									</ul>
								</details>
								{affected.length ? (
									<>
										<p className="butler-warning">
											<strong>
												Replaces {affected.length}{" "}
												{affected.length === 1 ? "meal" : "meals"}, including
												sides.
											</strong>{" "}
											Other meals stay unchanged.
										</p>
										<button type="submit">Review replacements</button>
									</>
								) : (
									<button type="submit">
										Add {draft.length} {draft.length === 1 ? "meal" : "meals"}{" "}
										to {next ? "next" : "this"} week
									</button>
								)}
							</>
						) : (
							<p>No meals in this draft. Change choices to start again.</p>
						)}
					</form>
				</>
			)}
			<p aria-live="polite">{message}</p>
		</div>
	);
}
