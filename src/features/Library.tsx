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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { filters, isBigBatch, matches } from "../domain/discovery";
import { importPage } from "../domain/exchange";
import {
	mealTypes,
	type Pantry,
	type Recipe,
	recipeSchema,
	type Save,
} from "../domain/model";
import {
	blank,
	inferRecipeMetadata,
	recipeCategories,
	specialtyTools,
	starters,
} from "../domain/recipes";
import { today } from "../domain/week";
import { AddToPlan } from "./AddToPlan";
import { Instructions } from "./Instructions";
import { orderedRecipes, sortOptions, useLibraryView } from "./libraryView";
import { RecipeJournal } from "./RecipeJournal";
import "./library.css";
import { RecipeCategories } from "./RecipeCategories";
import { RecipeFilters } from "./RecipeFilters";
import { RecipeRows } from "./RecipeRows";
import { RecipePhoto, RecipeSource } from "./RecipeSource";
import { ShareRecipe } from "./ShareRecipe";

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
/** Search and manage the library without mutating bundled recipes. */
export function Library({
	data,
	save,
	days,
	recipeId,
}: {
	data: Pantry;
	save: Save;
	days: string[];
	recipeId?: string;
}) {
	const sharedRecipe = recipeId
		? starters.find((recipe) => encodeURIComponent(recipe.id) === recipeId)
		: undefined;
	const { f, filter, sort, sortBy, snapshot } = useLibraryView(data, days[0]);
	const back = useRef<{ id: string; top: number } | null>(null);
	const [planning, plan] = useState<Recipe>();
	const [draft, edit] = useState<Recipe>();
	const [importing, setImporting] = useState(false);
	const [selected, open] = useState<Recipe | undefined>(sharedRecipe);
	const [n, scale] = useState(sharedRecipe?.servings ?? 4);
	const [notice, notify] = useState<{
		message: string;
		start: string;
		id: string;
	}>();
	const recipes = useMemo(() => [...data.recipes, ...starters], [data.recipes]);
	useEffect(() => {
		open(sharedRecipe);
		if (sharedRecipe) scale(sharedRecipe.servings);
	}, [sharedRecipe]);
	useLayoutEffect(() => {
		if (selected || planning || !back.current) return;
		const { id, top } = back.current;
		back.current = null;
		const button = document.getElementById(`view-${id}`);
		if (button) {
			button.focus({ preventScroll: true });
			window.scrollBy(0, button.getBoundingClientRect().top - top);
		}
	}, [selected, planning]);
	function closeRecipe() {
		open(undefined);
		if (recipeId) location.hash = "recipes";
	}
	const past = days[6] < today();
	const dialog = planning && (
		<AddToPlan
			data={data}
			recipe={planning}
			recipes={recipes}
			f={f}
			initialServings={selected ? n : planning.servings}
			days={days}
			close={() => plan(undefined)}
			add={(entries, start) => {
				save({ entries: [...data.entries, ...entries] });
				const main = entries[0];
				notify({
					start,
					id: main.id,
					message: `Added ${entries.map((entry) => entry.recipe.name).join(", ")} to ${main.weekOnly ? `the week of ${start}` : main.date} · ${main.slot}`,
				});
				plan(undefined);
				closeRecipe();
			}}
		/>
	);
	function store(r: Recipe) {
		save({ recipes: [r, ...data.recipes.filter((x) => x.id !== r.id)] });
		edit(undefined);
		closeRecipe();
	}
	if (recipeId !== undefined && !sharedRecipe)
		return (
			<div className="panel">
				<h1>Recipe unavailable</h1>
				<p role="alert">
					This shared recipe was not found. No recipes or plans were changed.
				</p>
				<a href="#recipes">Back to recipes</a>
			</div>
		);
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
		const validServings = n >= 1 && n <= 999 && Number.isInteger(n);
		return (
			<article className="panel recipe-detail">
				{dialog}
				<div className="cook-nav">
					<button type="button" className="light" onClick={closeRecipe}>
						Back to recipes
					</button>
					<ShareRecipe key={selected.id} recipe={selected} />
				</div>
				<div className="recipe-intro">
					<RecipePhoto recipe={selected} />
					<div>
						<h1>{selected.name}</h1>
						<RecipeSource recipe={selected} />
					</div>
					<div className="portion-actions">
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
						<button
							type="button"
							disabled={!validServings}
							aria-haspopup="dialog"
							onClick={() => plan(selected)}
						>
							Add to plan
						</button>
					</div>
				</div>
				{validServings ? (
					<Instructions r={selected} n={n} />
				) : (
					<p>Enter 1 to 999 whole servings.</p>
				)}
				<RecipeJournal
					key={selected.id}
					data={data}
					save={save}
					id={selected.id}
				/>
				<div className="recipe-management">
					<button
						type="button"
						className="light"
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
				</div>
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
			{dialog}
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
				<p>Past week · Read-only. Add to plan starts with the current week.</p>
			)}
			{notice && data.entries.some((entry) => entry.id === notice.id) && (
				<p aria-live="polite">
					{notice.message} / <a href={`#week/${notice.start}`}>View plan</a>
				</p>
			)}
			<section className="library-tools">
				<RecipeFilters
					recipes={recipes}
					f={f}
					filter={filter}
					count={shown.length}
				/>
			</section>
			<div className="row library-results">
				<p aria-live="polite">{shown.length} recipes</p>
				<label>
					Sort by
					<select
						value={sort}
						onChange={(event) =>
							sortBy(sortOptions[event.target.selectedIndex])
						}
					>
						{sortOptions.map((option) => (
							<option key={option}>{option}</option>
						))}
					</select>
				</label>
				<button type="button" className="link" onClick={() => filter(filters)}>
					Reset filters
				</button>
			</div>
			{!shown.length && (
				<div className="panel library-empty">
					<h2>
						{f.favorites && !data.favorites.length
							? "No favorites yet"
							: "No matching recipes"}
					</h2>
					<p>
						{f.favorites && !data.favorites.length
							? "Choose the heart on a recipe to save it here."
							: "Try a shorter search or remove a filter above."}
					</p>
					<button type="button" onClick={() => filter(filters)}>
						Show all recipes
					</button>
				</div>
			)}
			<div className="grid">
				{orderedRecipes(shown, data, days, sort, snapshot).map(
					({ r, shared, repeat }) => {
						const liked = data.favorites.includes(r.id);
						return (
							<article className="recipe-card" key={r.id}>
								<ShareRecipe recipe={r} />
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
										<Clock /> {r.prep ?? "?"} min prep · {r.cook ?? "?"} min
										cook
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
										{specialtyTools(r.tools)?.join(", ") ??
											"specialty equipment"}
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
								{!!data.journal?.[r.id]?.rating && (
									<small>My rating: {data.journal[r.id].rating} / 5</small>
								)}
								<div className="recipe-actions">
									<button
										type="button"
										className="light"
										id={`view-${r.id}`}
										onClick={(event) => {
											back.current = {
												id: r.id,
												top: event.currentTarget.getBoundingClientRect().top,
											};
											open(r);
											scale(r.servings);
											window.scrollTo(0, 0);
										}}
									>
										View recipe
									</button>
									<button
										type="button"
										aria-haspopup="dialog"
										onClick={(event) => {
											back.current = {
												id: r.id,
												top: event.currentTarget.getBoundingClientRect().top,
											};
											plan(r);
										}}
									>
										<Plus />
										Add to plan
									</button>
								</div>
							</article>
						);
					},
				)}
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
