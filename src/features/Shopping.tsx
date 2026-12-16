import { useState } from "react";
import { shoppingList } from "../domain/groceries";
import { type Pantry, type Save, schema } from "../domain/model";
import { today, week } from "../domain/week";
import { KeepAwake } from "./KeepAwake";
import "./shopping.css";

function MealNames({ meals }: { meals: string[] }) {
	const names = [...new Set(meals)];
	const [all, show] = useState(false);
	return (
		<small className="meal-names">
			{(all ? names : names.slice(0, 2)).join(" · ")}
			{names.length > 2 && (
				<button
					type="button"
					className="link"
					aria-expanded={all}
					onClick={() => show(!all)}
				>
					{all ? "Show less" : `+${names.length - 2} more`}
				</button>
			)}
		</small>
	);
}

/** Download a local snapshot without uploading profile data. */
export function download(name: string, type: string, content: string) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([content], { type }));
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
/** Validate the entire backup before offering replacement. */
export function Backup({ data, save }: { data: Pantry; save: Save }) {
	return (
		<section className="panel">
			<h2>Local backup</h2>
			<p>
				Only this browser stores your pantry. Export before changing devices or
				clearing site data.
			</p>
			<button
				type="button"
				onClick={() =>
					download("pantry.json", "application/json", JSON.stringify(data))
				}
			>
				Export backup
			</button>
			<label>
				Restore backup
				<input
					type="file"
					accept=".json"
					onChange={async (e) => {
						const file = e.target.files?.[0];
						e.target.value = "";
						if (!file) return;
						try {
							const profile = schema.parse(JSON.parse(await file.text()));
							if (
								confirm(
									`Replace this pantry with ${profile.recipes.length} personal recipes and ${profile.entries.length} planned meals?`,
								)
							)
								save(profile);
						} catch {
							alert(
								"Invalid or unreadable backup. Your pantry has not changed.",
							);
						}
					}}
				/>
			</label>
		</section>
	);
}
/** Derive groceries but persist manual purchases separately. */
type ShoppingProps = {
	data: Pantry;
	save: Save;
	days: string[];
};

export function Shopping(props: ShoppingProps) {
	return <WeeklyList key={props.days[0]} {...props} />;
}

function WeeklyList({ data, save, days }: ShoppingProps) {
	const [shopping, setShopping] = useState(false);
	const past = days[0] < week(today(), data.start)[0];
	const active = shopping && !past;
	const extras = data.extras.filter((x) => days.includes(x.date));
	const rows = shoppingList(data, days).map((x) => ({
		...x,
		done: x.parts.every((p) => data.checks[p.check] >= p.total),
	}));
	const items = [...extras, ...rows];
	const completed = items.filter((x) => x.done);
	const remaining = items.length - completed.length;
	const aisles = [...new Set(rows.map((x) => x.aisle))];

	function renderItem(x: (typeof items)[number]) {
		const extra = "id" in x;
		const increased =
			!extra &&
			!x.done &&
			x.parts.some((p) => Object.hasOwn(data.checks, p.check));
		return (
			<div
				className={extra ? "row shopping-extra" : "grocery"}
				key={extra ? `extra:${x.id}` : `ingredient:${x.name}`}
			>
				<label>
					<input
						type="checkbox"
						disabled={past}
						checked={x.done}
						onChange={(e) => {
							const done = e.currentTarget.checked;
							if (active && e.currentTarget.matches(":focus-visible")) {
								// Move keyboard focus before this row changes groups.
								const group = e.currentTarget.closest("details");
								const inputs = Array.from(
									group?.querySelectorAll<HTMLInputElement>("input") ?? [],
								);
								const i = inputs.indexOf(e.currentTarget);
								const next =
									group?.nextElementSibling?.querySelector<HTMLElement>(
										"summary",
									);
								(
									inputs[i + 1] ??
									inputs[i - 1] ??
									next ??
									group
										?.closest(".shopping-trip")
										?.querySelector<HTMLButtonElement>(
											".shopping-toolbar button",
										)
								)?.focus();
							}
							if (extra) {
								save({
									extras: data.extras.map((y) =>
										x === y ? { ...x, done } : y,
									),
								});
							} else {
								const checks = { ...data.checks };
								for (const part of x.parts) {
									if (done) checks[part.check] = part.total;
									else delete checks[part.check];
								}
								save({ checks });
							}
						}}
					/>{" "}
					<span>{x.name}</span>{" "}
					{!extra &&
						(x.buy ? <strong>{x.buy}</strong> : <small>{x.hint}</small>)}
				</label>
				{extra ? (
					!past && (
						<button
							type="button"
							className="link"
							onClick={() =>
								save({ extras: data.extras.filter((y) => x !== y) })
							}
						>
							Remove
						</button>
					)
				) : (
					<>
						{!active && (
							<small className="grocery-required">Needed: {x.required}</small>
						)}
						{increased && <strong>Quantity increased. Check again.</strong>}
						{!active && <MealNames meals={x.meals} />}
					</>
				)}
			</div>
		);
	}

	function category(name: string, group: typeof items) {
		const pending = group.filter((x) => !x.done);
		return pending.length ? (
			<details key={name} open className="shopping-group">
				<summary>
					{name} · {pending.length} remaining
				</summary>
				{pending.map(renderItem)}
			</details>
		) : null;
	}
	return (
		<div className={active ? "shopping-trip" : "shopping-list"}>
			<h1>Shopping list</h1>
			{past ? (
				<p>Past weeks are read-only.</p>
			) : (
				<div className="row shopping-toolbar">
					{active && (
						<div className="shopping-progress">
							<strong aria-live="polite">
								{completed.length} of {items.length} checked · {remaining}{" "}
								remaining
							</strong>
							{items.length > 0 && (
								<progress
									aria-label="Shopping progress"
									max={items.length}
									value={completed.length}
								/>
							)}
						</div>
					)}
					<button type="button" onClick={() => setShopping(!active)}>
						{active ? "Finish shopping" : "Start shopping"}
					</button>
				</div>
			)}
			{active && <KeepAwake />}
			{!active && rows.length > 0 && (
				<p>
					Recommended purchase amounts round up to whole items or packages.
					Sizes are estimates. “≈” marks a rounded or estimated amount. Check
					the recipe when no purchase size is available.
				</p>
			)}
			{!past && (
				<form
					className="row"
					onSubmit={(e) => {
						e.preventDefault();
						const name = String(
							new FormData(e.currentTarget).get("name"),
						).trim();
						if (!name) return;
						save({
							extras: [
								...data.extras,
								{ id: crypto.randomUUID(), name, date: days[0], done: false },
							],
						});
						e.currentTarget.reset();
					}}
				>
					<input
						required
						name="name"
						aria-label="Extra item"
						placeholder="Anything else?"
					/>
					<button type="submit">{active ? "Quick add" : "Add item"}</button>
				</form>
			)}
			{!items.length && (
				<p className="panel">
					No items for this week.
					{!past && (
						<>
							{" "}
							Add an extra item or <a href="#recipes">Plan a recipe</a> to add
							its ingredients here.
						</>
					)}
				</p>
			)}
			{active ? (
				<>
					{items.length > 0 && !remaining && (
						<p className="panel">
							Everything is checked off. Open Completed to put an item back.
						</p>
					)}
					{category("Extras", extras)}
					{aisles.map((aisle) =>
						category(
							aisle,
							rows.filter((x) => x.aisle === aisle),
						),
					)}
					{completed.length > 0 && (
						<details className="shopping-group shopping-completed">
							<summary>Completed ({completed.length})</summary>
							{completed.map(renderItem)}
						</details>
					)}
				</>
			) : (
				<>
					{extras.map(renderItem)}
					{aisles.map((aisle) => (
						<article key={aisle}>
							<h2>{aisle}</h2>
							{rows.filter((x) => x.aisle === aisle).map(renderItem)}
						</article>
					))}
				</>
			)}
		</div>
	);
}
