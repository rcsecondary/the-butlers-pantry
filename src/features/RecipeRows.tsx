import { Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { normalize, suggest } from "../domain/discovery";
import type { Recipe } from "../domain/model";
import { portions } from "../domain/recipes";

const units = [
	["", "Whole / count"],
	["g", "Grams"],
	["kg", "Kilograms"],
	["oz", "Ounces"],
	["lb", "Pounds"],
	["ml", "Milliliters"],
	["l", "Liters"],
	["cup", "Cups"],
	["tbsp", "Tablespoons"],
	["tsp", "Teaspoons"],
	["unmeasured", "As needed"],
];

function cleanName(value: string) {
	return value
		.trim()
		.toLowerCase()
		.replace(/\s+/g, " ")
		.replace(/\bhalapeno(s?)\b/g, "jalapeno$1");
}

/** Choose the most common measured unit per ingredient, not a shopping pack size. */
function ingredientGuide(recipes: Recipe[]) {
	const counts = new Map<string, Map<string, number>>();
	for (const recipe of recipes) {
		if (recipe.archived) continue;
		for (const { name, unit, amount } of portions(recipe, recipe.servings)) {
			if (amount === null) continue;
			const key = normalize(name);
			const tally = counts.get(key) ?? new Map<string, number>();
			tally.set(unit, (tally.get(unit) ?? 0) + 1);
			counts.set(key, tally);
		}
	}
	const defaults = new Map<string, string>();
	for (const [name, tally] of counts) {
		defaults.set(name, [...tally].sort((a, b) => b[1] - a[1])[0][0]);
	}
	defaults.set("jalapeno", "");
	defaults.set("egg", "");
	return defaults;
}

function IngredientRow({
	index,
	initial,
	guide,
	remove,
}: {
	index: number;
	initial?: ReturnType<typeof portions>[number];
	guide: Map<string, string>;
	remove?: () => void;
}) {
	const [name, setName] = useState(initial?.name ?? "");
	const [amount, setAmount] = useState(
		initial?.amount ? initial.raw.split(/\s/)[0] : "",
	);
	const [override, setOverride] = useState(
		initial?.amount === null ? "unmeasured" : initial?.unit,
	);
	const [editing, setEditing] = useState(false);
	const cleaned = cleanName(name);
	const key = normalize(cleaned);
	const unit = override ?? guide.get(key) ?? "";
	const options =
		editing && key.length >= 2 && !guide.has(key)
			? suggest([...guide.keys()], cleaned)
			: [];
	const number = index + 1;
	const unmeasured = unit === "unmeasured";
	return (
		<div className="ingredient-row">
			<label>
				<span className="row-field-label">Ingredient {number}</span>
				<input
					name="ingredientName"
					aria-label={`Ingredient ${number}`}
					required
					pattern=".*\S.*"
					placeholder="Ingredient"
					autoComplete="off"
					value={name}
					onFocus={() => setEditing(true)}
					onChange={(event) => setName(event.target.value)}
					onBlur={() => setName(cleaned)}
				/>
			</label>
			<label>
				<span className="row-field-label">Amount</span>
				<input
					aria-label={`Amount ${number}`}
					required={!unmeasured}
					disabled={unmeasured}
					value={unmeasured ? "" : amount}
					placeholder="Amount"
					pattern="(?:[0-9]*[1-9][0-9]*(?:\.[0-9]+)?|0*\.[0-9]*[1-9][0-9]*|[1-9][0-9]*/[1-9][0-9]*)"
					title="Enter a positive amount, such as 2, 0.5 or 1/2."
					onChange={(event) => setAmount(event.target.value)}
				/>
			</label>
			<label>
				<span className="row-field-label">Unit</span>
				<select
					aria-label={`Unit ${number}`}
					value={unit}
					onChange={(event) => setOverride(event.target.value)}
				>
					{units.map(([value, label]) => (
						<option key={value} value={value}>
							{label}
						</option>
					))}
				</select>
			</label>
			{remove && (
				<button
					className="remove-row"
					type="button"
					aria-label={`Remove ingredient ${number}`}
					onClick={remove}
				>
					<Trash2 aria-hidden="true" />
				</button>
			)}
			{options.length > 0 && (
				<div className="ingredient-options">
					{options.map((option) => (
						<button
							type="button"
							key={option}
							className="light"
							onMouseDown={(event) => event.preventDefault()}
							onClick={() => {
								setName(option);
								setEditing(false);
							}}
						>
							{option}
						</button>
					))}
				</div>
			)}
			<input
				type="hidden"
				name="ingredient"
				value={
					unmeasured
						? cleaned
						: [amount.replace(/^\./, "0."), unit, cleaned]
								.filter(Boolean)
								.join(" ")
				}
			/>
		</div>
	);
}

/** Keep stable row identities while serializing into the existing line-based recipe format. */
export function RecipeRows({
	draft,
	recipes,
}: {
	draft: Recipe;
	recipes: Recipe[];
}) {
	const guide = useMemo(() => ingredientGuide(recipes), [recipes]);
	const [ingredients, setIngredients] = useState(() => {
		const items = portions(draft, draft.servings);
		return Array.from({ length: items.length || 1 }, (_, i) => ({
			id: crypto.randomUUID(),
			initial: items.at(i),
		}));
	});
	const [steps, setSteps] = useState(() =>
		draft.steps
			.trim()
			.split(/\n+/)
			.map((text) => ({ id: crypto.randomUUID(), text })),
	);
	return (
		<>
			<section className="editor-list" aria-label="Recipe ingredients">
				<h2>Ingredients</h2>
				<small>
					Amounts accept fractions, like 1/2. Choose As needed when unmeasured.
				</small>
				<div className="ingredient-rows">
					<div className="ingredient-headings" aria-hidden="true">
						<span>Ingredient</span>
						<span>Amount</span>
						<span>Unit</span>
					</div>
					{ingredients.map((row, i) => (
						<IngredientRow
							key={row.id}
							index={i}
							guide={guide}
							initial={row.initial}
							remove={
								ingredients.length > 1
									? () =>
											setIngredients(
												ingredients.filter((item) => item.id !== row.id),
											)
									: undefined
							}
						/>
					))}
				</div>
				<button
					className="light"
					type="button"
					onClick={() =>
						setIngredients([
							...ingredients,
							{ id: crypto.randomUUID(), initial: undefined },
						])
					}
				>
					<Plus aria-hidden="true" size={16} />
					Add ingredient
				</button>
			</section>
			<section className="editor-list" aria-label="Recipe steps">
				<h2>Steps</h2>
				{steps.map((row, i) => (
					<div className="step-row" key={row.id}>
						<span className="step-number" aria-hidden="true">
							{i + 1}
						</span>
						<textarea
							required
							name="step"
							aria-label={`Step ${i + 1}`}
							rows={1}
							defaultValue={row.text}
							placeholder="Instructions"
						/>
						{steps.length > 1 && (
							<button
								type="button"
								className="remove-row"
								aria-label={`Remove step ${i + 1}`}
								onClick={() =>
									setSteps(steps.filter((item) => item.id !== row.id))
								}
							>
								<Trash2 aria-hidden="true" />
							</button>
						)}
					</div>
				))}
				<button
					className="light"
					type="button"
					onClick={() =>
						setSteps([...steps, { id: crypto.randomUUID(), text: "" }])
					}
				>
					<Plus aria-hidden="true" size={16} />
					Add step
				</button>
			</section>
		</>
	);
}
