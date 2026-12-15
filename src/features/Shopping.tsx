import { useState } from "react";
import { shoppingList } from "../domain/groceries";
import { type Pantry, type Save, schema } from "../domain/model";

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
export function Shopping({
	data,
	save,
	days,
}: {
	data: Pantry;
	save: Save;
	days: string[];
}) {
	const rows = shoppingList(data, days);
	return (
		<>
			<h1>Shopping list</h1>
			<p>
				Recommended purchase amounts round up to whole items or packages. Sizes
				are estimates. “≈” marks a rounded or estimated amount. Check the recipe
				when no purchase size is available.
			</p>
			<form
				className="row"
				onSubmit={(e) => {
					e.preventDefault();
					const name = String(new FormData(e.currentTarget).get("name")).trim();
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
				<button type="submit">Add item</button>
			</form>
			{data.extras
				.filter((x) => days.includes(x.date))
				.map((x) => (
					<div className="row" key={x.id}>
						<label>
							<input
								type="checkbox"
								checked={x.done}
								onChange={() =>
									save({
										extras: data.extras.map((y) =>
											x === y ? { ...x, done: !x.done } : y,
										),
									})
								}
							/>{" "}
							{x.name}
						</label>
						<button
							type="button"
							className="link"
							onClick={() =>
								save({ extras: data.extras.filter((y) => x !== y) })
							}
						>
							Remove
						</button>
					</div>
				))}
			{!rows.length && (
				<p>
					<a href="#recipes">Plan a recipe</a> to add its ingredients here.
				</p>
			)}
			{[...new Set(rows.map((x) => x.aisle))].map((aisle) => (
				<article key={aisle}>
					<h2>{aisle}</h2>
					{rows
						.filter((x) => x.aisle === aisle)
						.map((x) => {
							const checked = x.parts.every(
								(p) => data.checks[p.check] >= p.total,
							);
							const increased =
								!checked &&
								x.parts.some((p) => Object.hasOwn(data.checks, p.check));
							return (
								<div className="grocery" key={x.name}>
									<label>
										<input
											type="checkbox"
											checked={checked}
											onChange={(e) => {
												const checks = { ...data.checks };
												for (const part of x.parts) {
													if (e.target.checked) checks[part.check] = part.total;
													else delete checks[part.check];
												}
												save({ checks });
											}}
										/>{" "}
										<span>{x.name}</span>{" "}
										{x.buy ? <strong>{x.buy}</strong> : <small>{x.hint}</small>}
									</label>
									<small className="grocery-required">
										Needed: {x.required}
									</small>
									{increased && (
										<strong>Quantity increased. Check again.</strong>
									)}
									<MealNames meals={x.meals} />
								</div>
							);
						})}
				</article>
			))}
		</>
	);
}
