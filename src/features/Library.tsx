import {
	CalendarCheck,
	Clock,
	Heart,
	Link2,
	Plus,
	RefreshCw,
	TriangleAlert,
	Utensils,
} from "lucide-react";
import { useMemo, useState } from "react";
import { filters, isBigBatch, matches } from "../domain/discovery";
import { importPage } from "../domain/exchange";
import {
	enabledSlots,
	mealTypes,
	type Pantry,
	type Recipe,
	recipeSchema,
	type Save,
} from "../domain/model";
import { suggestSides } from "../domain/pairings";
import {
	blank,
	fmt,
	inferRecipeMetadata,
	portions,
	publication,
	recipeCategories,
	specialtyTools,
	starters,
} from "../domain/recipes";
import { rank, today } from "../domain/week";
import { RecipeCategories } from "./RecipeCategories";
import { RecipeFilters } from "./RecipeFilters";
import { RecipeRows } from "./RecipeRows";
import { RecipePhoto, RecipeSource } from "./RecipeSource";

function showImportDialog(dialog: HTMLDialogElement | null) {
	dialog?.showModal();
}

function ImportForm({
	edit,
	close,
}: {
	edit: (r: Recipe) => void;
	close: () => void;
}) {
	const [choices, set] = useState<Recipe[]>([]);
	const [status, report] = useState("");
	return (
		<dialog
			ref={showImportDialog}
			className="import-dialog"
			aria-labelledby="import-title"
			onClose={close}
		>
			<h2 id="import-title">Import recipe</h2>
			<p>
				Use a public HTTPS recipe URL. Verify yield (defaults to 1 if unknown),
				equipment, amounts and nutrition before saving.
			</p>
			<form
				onSubmit={async (e) => {
					e.preventDefault();
					const source = String(new FormData(e.currentTarget).get("url"));
					report("Reading...");
					set([]);
					try {
						const recipes = await importPage(source);
						set(recipes);
						report("Select a recipe to review.");
					} catch {
						report(
							"Blocked or unsupported page. Paste the recipe into the editor instead.",
						);
						set([{ ...blank, source }]);
					}
				}}
			>
				<label>
					Recipe URL
					<input
						type="url"
						name="url"
						required
						placeholder="https://"
						disabled={status === "Reading..."}
					/>
				</label>
				<div className="row">
					<button
						type="button"
						className="light"
						onClick={(e) => e.currentTarget.closest("dialog")?.close()}
					>
						Cancel
					</button>
					<button type="submit" disabled={status === "Reading..."}>
						Read recipe
					</button>
				</div>
			</form>
			<p aria-live="polite">{status}</p>
			{choices.map((r) => (
				<button
					key={`${r.name}:${r.ingredients}`}
					type="button"
					onClick={() => edit(r)}
				>
					{r.name || "Paste manually"}
				</button>
			))}
		</dialog>
	);
}

/** Shared draft form for copies, imports and personal recipes. */
export function Editor({
	draft,
	recipes,
	finish,
	cancel,
}: {
	draft: Recipe;
	recipes: Recipe[];
	finish: (r: Recipe) => void;
	cancel: () => void;
}) {
	const [error, set] = useState("");
	const [prep, setPrep] = useState(draft.prep?.toString() ?? "");
	const [cook, setCook] = useState(draft.cook?.toString() ?? "");
	const [methods, setMethods] = useState(() =>
		recipeCategories([draft.method], "method"),
	);
	const [tools, setTools] = useState(() =>
		recipeCategories([draft.tools], "tools"),
	);
	const options = useMemo(
		() => ({
			methods: recipeCategories(
				[draft.method, ...recipes.map((r) => r.method)],
				"method",
			),
			tools: recipeCategories(
				[draft.tools, ...recipes.map((r) => r.tools)],
				"tools",
			),
		}),
		[draft, recipes],
	);
	const total = prep !== "" && cook !== "" ? Number(prep) + Number(cook) : null;
	return (
		<form
			className="panel recipe-editor"
			onSubmit={(e) => {
				e.preventDefault();
				const form = new FormData(e.currentTarget);
				const fields = Object.fromEntries(form);
				const names = form
					.getAll("ingredientName")
					.map((name) => String(name).trim());
				if (!names.length || names.some((name) => !name)) {
					set(
						"Add at least one ingredient and complete every ingredient name.",
					);
					return;
				}
				const steps = form.getAll("step").map((step) =>
					String(step)
						.trim()
						.replace(/\s*\n\s*/g, " "),
				);
				const empty = steps.indexOf("");
				if (!steps.length) {
					set("Add at least one step.");
					return;
				}
				if (empty !== -1) {
					set(`Enter instructions for step ${empty + 1} or remove it.`);
					return;
				}
				const parsed = recipeSchema.safeParse({
					...draft,
					...fields,
					ingredients: form.getAll("ingredient").join("\n"),
					steps: steps.join("\n"),
					mealTypes: form.getAll("mealTypes"),
					id: draft.id || crypto.randomUUID(),
					method: methods.join(", "),
					tools: tools.join(", "),
					servings: Number(fields.servings),
					prep: fields.prep ? Number(fields.prep) : null,
					cook: fields.cook ? Number(fields.cook) : null,
				});
				if (parsed.success)
					finish({
						...parsed.data,
						...inferRecipeMetadata(parsed.data, draft),
					});
				else set("Check the title, servings, ingredients and steps.");
			}}
		>
			<h1>{draft.id ? "Edit" : "New"} recipe</h1>
			<label>
				Recipe name
				<input
					required
					pattern=".*\S.*"
					name="name"
					defaultValue={draft.name}
				/>
			</label>
			<fieldset className="chips editor-meal-types">
				<legend>Meal types</legend>
				{mealTypes.map((type) => (
					<label key={type}>
						<input
							type="checkbox"
							name="mealTypes"
							value={type}
							defaultChecked={draft.mealTypes?.includes(type)}
						/>{" "}
						{type}
					</label>
				))}
			</fieldset>
			<div className="editor-timing">
				<label>
					Servings
					<input
						type="number"
						name="servings"
						min={1}
						max={999}
						required
						defaultValue={draft.servings}
					/>
				</label>
				<label>
					Prep time (min)
					<input
						type="number"
						name="prep"
						min={0}
						value={prep}
						onChange={(event) => setPrep(event.target.value)}
					/>
				</label>
				<label>
					Cook time (min)
					<input
						type="number"
						name="cook"
						min={0}
						value={cook}
						onChange={(event) => setCook(event.target.value)}
					/>
				</label>
			</div>
			<small className="editor-time-hint">
				{total === null
					? "Enter both times to calculate total time. Use 0 for no cooking."
					: `${total} min total${total <= 30 ? " · Quick meal" : ""}`}
			</small>
			<RecipeRows draft={draft} recipes={recipes} />
			<div className="editor-categories">
				<RecipeCategories
					label="Cooking methods"
					options={options.methods}
					selected={methods}
					change={setMethods}
				/>
				<RecipeCategories
					label="Equipment"
					options={options.tools}
					selected={tools}
					change={setTools}
				/>
			</div>
			{specialtyTools(tools.join(", ")) && (
				<small>Specialty equipment detected from your selections.</small>
			)}
			<p className="editor-nutrition">
				<strong>Nutrition per serving:</strong>{" "}
				{draft.nutrition || "Not available"}
				{draft.nutrition && (
					<small>
						Imported values are kept only if ingredients and servings stay
						unchanged.
					</small>
				)}
			</p>
			<label>
				Source (optional)
				<input
					name="source"
					defaultValue={draft.source}
					placeholder="Recipe URL or reference"
				/>
			</label>
			{error && <p role="alert">{error}</p>}
			<div className="row editor-actions">
				<button type="submit">Save recipe</button>
				<button type="button" className="light" onClick={cancel}>
					Cancel
				</button>
			</div>
		</form>
	);
}
/** Track progress independently per dish, scaling from the original yield. */
export function Instructions({ r, n }: { r: Recipe; n: number }) {
	const [done, setDone] = useState<number[]>([]);
	const steps = r.steps.split("\n").filter((s) => s.trim());
	return (
		<div className="cook-guide">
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
			<p className={r.special ? "recipe-warning" : undefined}>
				{r.special ? "Specialty equipment" : "Equipment"}:{" "}
				{r.tools || "Unknown"}
			</p>
			<details open className="cook-ingredients">
				<summary>Ingredients</summary>
				{n !== r.servings && (
					<p>
						Only recognized quantities scale. Check unmeasured items and amounts
						in the steps.
					</p>
				)}
				<ul>
					{portions(r, n).map((i, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: Snapshot order is fixed and identical lines can repeat.
						<li key={`${index}:${i.raw}`}>
							<label>
								<input type="checkbox" />
								<span>
									{i.amount
										? [fmt(i.amount), i.unit, i.name].filter(Boolean).join(" ")
										: i.raw}
								</span>
							</label>
						</li>
					))}
				</ul>
			</details>
			<div className="row cook-progress">
				<h3>Directions</h3>
				<small aria-live="polite">
					{done.length} of {steps.length} done
				</small>
			</div>
			<ol>
				{steps.map((s, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: Step numbers identify repeated instructions in a fixed snapshot.
					<li key={`${i}:${s}`}>
						<label>
							<input
								type="checkbox"
								checked={done.includes(i)}
								onChange={(e) =>
									setDone(
										e.target.checked
											? [...done, i]
											: done.filter((step) => step !== i),
									)
								}
							/>
							<span>{s}</span>
						</label>
					</li>
				))}
			</ol>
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
/** Search and manage the library without mutating bundled recipes. */
export function Library({
	data,
	save,
	days,
}: {
	data: Pantry;
	save: Save;
	days: string[];
}) {
	const [f, filter] = useState(filters);
	const [draft, edit] = useState<Recipe>();
	const [importing, setImporting] = useState(false);
	const [selected, open] = useState<Recipe>();
	const [n, scale] = useState(4);
	const [notice, notify] = useState("");
	const recipes = useMemo(() => [...data.recipes, ...starters], [data.recipes]);
	const past = days[6] < today();
	function add(recipe: Recipe, servings: number, sides: Recipe[] = []) {
		const slots = enabledSlots(data.slots);
		const slot =
			slots.find((s) => s === f.meal) ??
			recipe.mealTypes?.find((s) => slots.some((slot) => slot === s)) ??
			slots.at(-1);
		if (!slot)
			return alert("Enable a meal slot in Settings before adding meals.");
		save({
			entries: [
				...data.entries,
				...[recipe, ...sides].map((dish) => ({
					recipe: dish,
					servings,
					id: crypto.randomUUID(),
					slot,
					date: days[3],
					weekOnly: true,
				})),
			],
		});
		notify(
			`Added ${[recipe, ...sides].map((dish) => dish.name).join(", ")} to the week of ${days[0]}`,
		);
		open(undefined);
	}
	function store(r: Recipe) {
		save({ recipes: [r, ...data.recipes.filter((x) => x.id !== r.id)] });
		edit(undefined);
		open(undefined);
	}
	if (draft)
		return (
			<Editor
				draft={draft}
				recipes={recipes}
				finish={store}
				cancel={() => edit(undefined)}
			/>
		);
	if (selected) {
		const suggestions = suggestSides(selected, recipes, f);
		return (
			<article className="panel">
				<button type="button" className="light" onClick={() => open(undefined)}>
					Back to recipes
				</button>
				<h1>{selected.name}</h1>
				<RecipePhoto recipe={selected} />
				<RecipeSource recipe={selected} />
				<label>
					Servings{" "}
					<input
						type="number"
						min={1}
						max={999}
						value={n || ""}
						onChange={(e) => scale(Number(e.target.value))}
					/>
				</label>
				{n >= 1 && n <= 999 && Number.isInteger(n) ? (
					<>
						<form
							onSubmit={(event) => {
								event.preventDefault();
								if (past) return;
								const ids = new FormData(event.currentTarget).getAll("side");
								add(
									selected,
									n,
									suggestions
										.filter(({ side }) => ids.includes(side.id))
										.map(({ side }) => side),
								);
							}}
						>
							{suggestions.length > 0 && (
								<fieldset className="pairings">
									<legend>Suggested sides</legend>
									{!past && (
										<small>
											Optional · Each side serves {n} and goes on the same
											week's shopping list.
										</small>
									)}
									{suggestions.map(({ side, reason, time }) => (
										<label key={side.id}>
											<input
												type="checkbox"
												name="side"
												value={side.id}
												disabled={past}
											/>
											<span>
												{side.name}
												{time !== null ? ` · ${time} min` : ""}
												<small>{reason}</small>
											</span>
										</label>
									))}
								</fieldset>
							)}
							{!past && <button type="submit">Add to week</button>}
						</form>
						<Instructions r={selected} n={n} />
					</>
				) : (
					<p>Enter 1 to 999 whole servings.</p>
				)}
				<button
					type="button"
					onClick={() =>
						edit({ ...selected, id: "", name: `${selected.name} copy` })
					}
				>
					Make a copy
				</button>
				{data.recipes.includes(selected) && (
					<>
						{" "}
						<button type="button" onClick={() => edit(selected)}>
							Edit
						</button>{" "}
						<button
							type="button"
							className="light"
							onClick={() => store({ ...selected, archived: true })}
						>
							Archive
						</button>
					</>
				)}
			</article>
		);
	}
	const shown = recipes.filter(
		(r) =>
			!r.archived &&
			matches(r, f) &&
			(!f.favorites || data.favorites.includes(r.id)),
	);
	return (
		<>
			<div className="row library-heading">
				<h1>Recipe book</h1>
				<div className="row library-actions">
					<button
						type="button"
						className="import-button"
						aria-haspopup="dialog"
						onClick={() => setImporting(true)}
					>
						<Link2 />
						Import
					</button>
					<button type="button" onClick={() => edit(blank)}>
						<Plus />
						New recipe
					</button>
				</div>
			</div>
			{importing && (
				<ImportForm
					close={() => setImporting(false)}
					edit={(recipe) => {
						setImporting(false);
						edit(recipe);
					}}
				/>
			)}
			{past && (
				<p>
					Past week · Read-only. Select this week or a future week to add meals.
				</p>
			)}
			{!past && notice && (
				<p aria-live="polite">
					{notice} / <a href={`#week/${days[0]}`}>View plan</a>
				</p>
			)}
			<section className="library-tools">
				<RecipeFilters
					recipes={recipes}
					f={f}
					filter={filter}
					empty={!shown.length}
				/>
			</section>
			<div className="row">
				<p aria-live="polite">{shown.length} recipes</p>
				<button type="button" className="link" onClick={() => filter(filters)}>
					Reset filters
				</button>
			</div>
			<div className="grid">
				{rank(
					shown,
					data.entries.filter((e) => days.includes(e.date)),
				).map(({ r, shared, repeat }) => {
					const liked = data.favorites.includes(r.id);
					return (
						<article className="recipe-card" key={r.id}>
							<RecipePhoto recipe={r} />
							<div className="row recipe-card-header">
								<h2>{r.name}</h2>
								<button
									type="button"
									className="link"
									aria-label={`Favorite ${r.name}`}
									aria-pressed={liked}
									onClick={() =>
										save({
											favorites: liked
												? data.favorites.filter((x) => x !== r.id)
												: [...data.favorites, r.id],
										})
									}
								>
									<Heart fill={liked ? "currentColor" : "none"} />
								</button>
							</div>
							<p className="recipe-stats">
								<span>
									<Clock /> {r.prep ?? "?"} min prep · {r.cook ?? "?"} min cook
								</span>
								<span>
									<Utensils /> {r.servings}{" "}
									{r.servings === 1 ? "serving" : "servings"}
								</span>
							</p>
							<div className="recipe-badges">
								<span className="tag" data-method={r.method.trim()}>
									{r.method || "Method unknown"}
								</span>
								{r.mealTypes?.length || r.quick || isBigBatch(r) ? (
									<small>
										{[
											...(r.mealTypes ?? []),
											r.quick ? "Quick" : "",
											isBigBatch(r) ? "Big Batch" : "",
										]
											.filter(Boolean)
											.join(" · ")}
									</small>
								) : null}
							</div>
							{r.special && (
								<small className="recipe-warning" title={r.tools}>
									<TriangleAlert aria-hidden="true" size={15} />
									Requires{" "}
									{specialtyTools(r.tools)?.join(", ") ?? "specialty equipment"}
								</small>
							)}
							{(r.cook === null ||
								!r.tools ||
								!r.method ||
								r.prep === null) && (
								<small className="recipe-warning">
									<TriangleAlert aria-hidden="true" />
									Incomplete details
								</small>
							)}
							{repeat ? (
								<small>
									<CalendarCheck aria-hidden="true" />
									Already planned
								</small>
							) : shared.length ? (
								<small className="recipe-reuse">
									<RefreshCw aria-hidden="true" />
									Reuses {shared.length}{" "}
									{shared.length === 1 ? "ingredient" : "ingredients"} from
									other meals this week
								</small>
							) : null}
							<RecipeSource recipe={r} />
							<div className="recipe-actions">
								<button
									type="button"
									className="light"
									onClick={() => {
										open(r);
										scale(r.servings);
										window.scrollTo(0, 0);
									}}
								>
									View recipe
								</button>
								{!past && (
									<button type="button" onClick={() => add(r, r.servings)}>
										<Plus />
										Add to week
									</button>
								)}
							</div>
						</article>
					);
				})}
			</div>
			{data.recipes
				.filter((x) => x.archived)
				.map((r) => (
					<button
						key={r.id}
						type="button"
						onClick={() => store({ ...r, archived: false })}
					>
						Restore {r.name}
					</button>
				))}
		</>
	);
}
