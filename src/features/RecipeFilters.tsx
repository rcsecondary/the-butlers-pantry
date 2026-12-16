import { Heart, Search, SlidersHorizontal, X, Zap } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { choices, filters, suggest } from "../domain/discovery";
import { mealTypes, type Recipe } from "../domain/model";
import { portions } from "../domain/recipes";
import { RecipeCategories } from "./RecipeCategories";

const labels = {
	search: "Search",
	include: "With",
	exclude: "Without",
	methods: "Method",
	avoid: "Avoid",
	minutes: "Max cook minutes",
	minServings: "Serves at least",
	rating: "Publisher rating",
	meal: "Meal",
	favorites: "Favorites",
	quick: "30 min or less",
	bigBatch: "Big Batch",
	noSpecial: "No specialty equipment",
	noPork: "No pork",
};
const compact = window.matchMedia("(max-width: 640px)");

/** Offer only terms present in the user's active library, including personal recipes. */
export function RecipeFilters({
	recipes,
	f,
	filter,
	count,
}: {
	recipes: Recipe[];
	f: typeof filters;
	filter: (next: typeof filters) => void;
	count: number;
}) {
	const [mobile, setMobile] = useState(compact.matches);
	const sheet = useRef<HTMLDialogElement>(null);
	const [expanded, setExpanded] = useState(false);
	const panelId = useId();
	const toggle = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		const change = () => setMobile(compact.matches);
		compact.addEventListener("change", change);
		return () => compact.removeEventListener("change", change);
	}, []);
	useEffect(() => {
		if (mobile && expanded) sheet.current?.showModal();
	}, [mobile, expanded]);
	const active = (Object.keys(filters) as (keyof typeof filters)[]).filter(
		(key) => f[key],
	);
	const advancedCount = [
		f.minutes,
		f.minServings,
		f.rating,
		f.include,
		f.exclude,
		f.methods,
		f.avoid,
	].filter((value) => value.trim()).length;
	function closeFilters() {
		sheet.current?.close();
		setExpanded(false);
		toggle.current?.focus();
	}
	const { ingredients, methods } = useMemo(() => {
		const active = recipes.filter((r) => !r.archived);
		return {
			ingredients: choices(
				active.map((r) => portions(r, r.servings).map((p) => p.name)),
				true,
			),
			methods: choices(active.map((r) => [r.method])),
		};
	}, [recipes]);
	const corrections =
		!count && f.search.trim()
			? suggest(ingredients, f.search).filter(
					(item) => item !== f.search.toLowerCase(),
				)
			: [];
	const toolbar = (
		<div className="row filter-toolbar">
			<div className="search-box">
				<Search aria-hidden="true" />
				<input
					type="search"
					aria-label="Search recipes"
					placeholder="Search recipes"
					value={f.search}
					onChange={(event) => filter({ ...f, search: event.target.value })}
				/>
			</div>
			<button
				ref={toggle}
				type="button"
				className="light filter-toggle"
				aria-expanded={expanded}
				aria-haspopup={mobile ? "dialog" : undefined}
				aria-controls={panelId}
				aria-label={
					advancedCount
						? `Filters, ${advancedCount} active advanced ${advancedCount === 1 ? "filter" : "filters"}`
						: "Filters"
				}
				onClick={() => setExpanded(!expanded)}
			>
				{expanded ? (
					<X aria-hidden="true" size={18} />
				) : (
					<SlidersHorizontal aria-hidden="true" size={18} />
				)}
				<span>Filters</span>
				{advancedCount > 0 && (
					<span className="filter-count" aria-hidden="true">
						{advancedCount}
					</span>
				)}
			</button>
		</div>
	);
	const advanced = (
		<section
			id={panelId}
			className="advanced-filters"
			aria-label="Advanced recipe filters"
			hidden={!expanded}
		>
			<div className="row filter-panel-heading">
				<h2>Refine recipes</h2>
			</div>
			<div className="recipe-limits">
				<label>
					Max cook minutes
					<input
						type="number"
						min={0}
						placeholder="Any time"
						value={f.minutes}
						onChange={(e) => filter({ ...f, minutes: e.target.value })}
					/>
				</label>
				<label>
					Serves at least
					<select
						value={f.minServings}
						onChange={(e) => filter({ ...f, minServings: e.target.value })}
					>
						<option value="">Any</option>
						{[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
							<option key={n} value={n}>
								{n}+
							</option>
						))}
					</select>
				</label>
				<label>
					Publisher rating
					<select
						value={f.rating}
						onChange={(e) => filter({ ...f, rating: e.target.value })}
					>
						<option value="">Any</option>
						{[4.5, 4.7, 4.8, 4.9, 5].map((n) => (
							<option key={n} value={n}>
								{n === 5 ? "5 / 5" : `${n}+`}
							</option>
						))}
						<option value="unrated">No rating</option>
					</select>
				</label>
			</div>
			<div className="filter-grid">
				{(
					[
						{
							title: "Ingredients",
							options: ingredients,
							fields: [
								["include", "Include ingredients"],
								["exclude", "Exclude ingredients"],
							],
						},
						{
							title: "Cooking methods",
							options: methods,
							fields: [
								["methods", "Include methods"],
								["avoid", "Exclude methods"],
							],
						},
					] as const
				).map((group) => (
					<fieldset className="filter-section" key={group.title}>
						<legend>{group.title}</legend>
						<div className="filter-fields">
							{group.fields.map(([key, label], i) => (
								<RecipeCategories
									key={key}
									label={label}
									caption={i === 0 ? "Include" : "Exclude"}
									options={group.options}
									selected={f[key]
										.split(",")
										.map((s) => s.trim())
										.filter(Boolean)}
									searchable={false}
									change={(values) => filter({ ...f, [key]: values.join(",") })}
								/>
							))}
						</div>
					</fieldset>
				))}
			</div>
			<div className="row filter-panel-footer">
				<small>Not an allergy check.</small>
				<button
					type="button"
					className="link"
					aria-label="Clear advanced filters"
					onMouseDown={(event) => event.preventDefault()}
					onClick={(event) => {
						event.currentTarget.focus();
						filter({
							...f,
							minutes: "",
							minServings: "",
							rating: "",
							include: "",
							exclude: "",
							methods: "",
							avoid: "",
						});
					}}
				>
					Clear
				</button>
				<button
					type="button"
					onMouseDown={(event) => event.preventDefault()}
					onClick={closeFilters}
				>
					{mobile ? `Show ${count} recipes` : "Done"}
				</button>
			</div>
		</section>
	);
	const groups = (
		<div className="recipe-filter-groups">
			<fieldset className="filter-section">
				<legend>Meal type</legend>
				<div className="chips meal-types">
					{(["", ...mealTypes] as const).map((meal) => (
						<button
							key={meal}
							type="button"
							className="light"
							aria-pressed={f.meal === meal}
							onClick={() => filter({ ...f, meal })}
						>
							{meal || "All meals"}
						</button>
					))}
				</div>
			</fieldset>
			<hr className="filter-divider" />
			<fieldset className="filter-section">
				<legend>Quick filters</legend>
				<div className="chips">
					<button
						type="button"
						className="light"
						aria-pressed={f.favorites}
						onClick={() => filter({ ...f, favorites: !f.favorites })}
					>
						<Heart size={16} aria-hidden="true" /> Favorites
					</button>
					<button
						type="button"
						className="light"
						title="Includes prep and cooking"
						aria-pressed={f.quick}
						onClick={() => filter({ ...f, quick: !f.quick })}
					>
						<Zap size={16} aria-hidden="true" /> 30 min or less
					</button>
					<button
						type="button"
						className="light"
						aria-pressed={f.noSpecial}
						onClick={() => filter({ ...f, noSpecial: !f.noSpecial })}
					>
						No specialty equipment
					</button>
					<button
						type="button"
						className="light"
						aria-pressed={f.minutes === "0"}
						onClick={() =>
							filter({ ...f, minutes: f.minutes === "0" ? "" : "0" })
						}
					>
						No cook
					</button>
					<button
						type="button"
						className="light"
						title="Makes at least 8 servings before scaling"
						aria-pressed={f.bigBatch}
						onClick={() => filter({ ...f, bigBatch: !f.bigBatch })}
					>
						Big Batch · 8+
					</button>
					<button
						type="button"
						className="light"
						title="Hides listed pork products and unspecified sausages. Check ingredient labels."
						aria-pressed={f.noPork}
						onClick={() => filter({ ...f, noPork: !f.noPork })}
					>
						No pork
					</button>
				</div>
			</fieldset>
		</div>
	);
	return (
		<>
			{toolbar}
			{mobile ? (
				<dialog
					className="library-sheet"
					ref={sheet}
					aria-label="Recipe filters"
					onClose={closeFilters}
				>
					<div className="row">
						<h2>Filters</h2>
						<button
							type="button"
							className="link"
							onClick={() => filter(filters)}
						>
							Clear all
						</button>
						<button
							type="button"
							className="light"
							aria-label="Close filters"
							onClick={closeFilters}
						>
							<X aria-hidden="true" />
						</button>
					</div>
					{groups}
					{advanced}
				</dialog>
			) : (
				<>
					{advanced}
					{groups}
				</>
			)}
			{active.length > 0 && (
				<fieldset className="chips library-active" aria-label="Active filters">
					{active.map((key) => {
						const label =
							typeof f[key] === "boolean"
								? labels[key]
								: `${labels[key]}: ${f[key]}`;
						return (
							<button
								key={key}
								type="button"
								className="light"
								aria-label={`Remove ${label}`}
								onClick={() => filter({ ...f, [key]: filters[key] })}
							>
								{label}
								<X aria-hidden="true" size={15} />
							</button>
						);
					})}
				</fieldset>
			)}
			{corrections.length > 0 && (
				<div className="chips">
					Did you mean
					{corrections.map((search) => (
						<button
							key={search}
							type="button"
							className="light"
							onClick={() => filter({ ...f, search })}
						>
							{search}
						</button>
					))}
				</div>
			)}
		</>
	);
}
