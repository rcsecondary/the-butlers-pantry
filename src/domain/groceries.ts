import { normalize } from "./discovery";
import type { Pantry } from "./model";
import { portions } from "./recipes";
import { packageLabel, shoppingUnit } from "./shoppingUnits";
import { week } from "./week";

const conversion: Record<string, [string, number]> = {
	kg: ["g", 1000],
	l: ["ml", 1000],
	lb: ["g", 453.59237],
	oz: ["g", 28.349523125],
	cup: ["tsp", 48],
	tbsp: ["tsp", 3],
};
// First match wins: storage and product form take priority over flavor or source.
const aisleRules: [string, RegExp][] = [
	["Frozen", /\b(frozen|thawed|ice cream)\b/],
	["Bakery", /\bbrioche\b/],
	["Refrigerated", /\bpie crust\b/],
	["Meat & fish", /\bham\b/],
	["Pantry", /\b(bake soda|pecan|raisin|muffin mix)\b/],
	["Refrigerated", /\bravioli\b/],
	["Dairy & eggs", /\b(ricotta|half and half)\b/],
	[
		"Pantry",
		/\b(in adobo|anchovy|gochujang|kecap manis|mirin|tamari|harissa|pepita|couscous|penne|rigatoni|refried bean|black bean|cannellini bean|white bean)\b/,
	],
	["Refrigerated", /\b(tofu|kimchi)\b/],
	[
		"Pantry",
		/\b(can|canned|tin|tinned|jarred|pickled|dried|dehydrated|powder|powdered|granulated|flake|seasoning|spice|salt|oil|vinegar|sauce|paste|puree|stock|broth|bouillon|extract|syrup|pesto|dressing|marinade|flour|starch|breadcrumb|noodle|pasta|rice|coconut milk|peanut butter|almond butter|creamed corn)\b/,
	],
	[
		"Bakery",
		/\b(bread|loaf|roll|bun|toast|bagel|pita|naan|flatbread|tortilla|baguette|ciabatta)\b/,
	],
	[
		"Dairy & eggs",
		/\b(milk|cream|butter|buttermilk|egg|yogurt|cheese|cheddar|mozzarella|parmesan|feta|halloumi|paneer|mascarpone|creme fraiche)\b/,
	],
	[
		"Meat & fish",
		/\b(salmon|beef|chicken|pork|turkey|steak|cod|shrimp|fish|tuna|lamb|bacon|sausage|chorizo|pancetta|ground chuck|scallop|crab)\b/,
	],
	[
		"Pantry",
		/\b(black pepper|white pepper|ground pepper|peppercorn|paprika|cumin|cinnamon|ground coriander|ground ginger|turmeric|cayenne|masala|zaatar|bay leaf|cardamom|seed|sugar|honey|yeast|cornstarch|oat|quinoa|couscou|lentil|chickpea|olive|pickle|caper|mustard|ketchup|mayonnaise|tahini|sriracha|wine|vodka|nut|almond|cashew|peanut|walnut|panko|fusilli|spaghetti|macaroni|fettuccine|orecchiette|tagliatelle|gnocchi)\b/,
	],
	[
		"Produce",
		/\b(pepper|jalapeno|chili|poblano|serrano|onion|shallot|leek|garlic|ginger|lemongrass|spinach|tomato|carrot|potato|broccoli|broccolini|cucumber|squash|pumpkin|zucchini|eggplant|mushroom|celery|cabbage|lettuce|romaine|arugula|kale|watercress|cauliflower|sprout|asparagus|green bean|pea|radish(?:e)?|bok choy|choy sum|corn|edamame)\b/,
	],
	[
		"Produce",
		/\b(basil|parsley|cilantro|mint|chive|thyme|sage|rosemary|dill|lemon|lime|avocado|apple|orange|mango|berry|blueberry|strawberry|raspberry|banana|watermelon|pear|grape|pineapple)\b/,
	],
];

function aisle(name: string) {
	const product = normalize(name);
	return (
		aisleRules.find(([, pattern]) => pattern.test(product))?.[0] ?? "Other"
	);
}
type Row = {
	name: string;
	unit: string;
	total: number;
	key: string;
	check: string;
	aisle: string;
	meals: string[];
};

type Package = {
	match: RegExp;
	unit: string;
	size: number;
	label: string;
	sizeLabel?: string;
	/** Ingredient-specific estimate, used only for explicitly matched cup quantities. */
	gramsPerCup?: number;
};

const chickenCuts =
	/^(?:(?:large|medium|small|boneless|skinless|raw) )*chicken (?:breasts?|thighs?)$/;
const fishFillets =
	/^(?:skinless )?(?:salmon|cod|tuna|haddock|tilapia) fillets?$/;
const wholeEggs = /^(?:(?:large|medium|small|free[ -]range|whole) )*eggs?$/;
const packages: Package[] = [
	{
		match:
			/^(?:(?:extra virgin|virgin) )?olive oil$|^(?:vegetable|canola|sunflower|sesame|coconut) oil$/,
		unit: "ml",
		size: 500,
		label: "bottle",
	},
	{
		match: wholeEggs,
		unit: "",
		size: 12,
		label: "pack",
		sizeLabel: "12 eggs",
	},
	{
		match:
			/\bflour$|\b(?:white|brown|granulated|caster|powdered|icing) sugar$|^sugar$/,
		unit: "g",
		size: 1000,
		label: "bag",
	},
	{
		match:
			/^(?:(?:dry|uncooked|white|brown|basmati|jasmine|arborio|long[ -]grain|short[ -]grain) )*rice$/,
		unit: "g",
		size: 500,
		label: "bag",
		gramsPerCup: 185,
	},
	{
		match:
			/^(?:(?:hot|cold) )?cooked (?:(?:white|brown|basmati|jasmine|long[ -]grain|short[ -]grain) )*rice$/,
		unit: "g",
		size: 250,
		label: "pouch",
		gramsPerCup: 195,
	},
	{
		match: /^(?:spaghetti|pasta|penne|fusilli|linguine|rigatoni|orzo)$/,
		unit: "g",
		size: 500,
		label: "bag",
	},
	{ match: /^canned .+$/, unit: "g", size: 400, label: "can" },
	{
		match: /^(?:(?:whole|skim|skimmed|semi-skimmed|oat|almond|soy) )?milk$/,
		unit: "ml",
		size: 1000,
		label: "carton",
	},
	{
		match: /^(?:(?:heavy|double|single|whipping) )?cream$/,
		unit: "ml",
		size: 300,
		label: "carton",
	},
	{
		match: /^(?:(?:salted|unsalted) )?butter$/,
		unit: "g",
		size: 250,
		label: "pack",
	},
	{ match: /^(?:baby )?spinach$/, unit: "g", size: 200, label: "bag" },
	{
		match: /^(?:greek |plain |natural )?yog[uh]urt$/,
		unit: "g",
		size: 500,
		label: "tub",
	},
	{
		match: /^(?:feta|mozzarella|cheddar|parmesan)$/,
		unit: "g",
		size: 200,
		label: "pack",
	},
	{
		match:
			/^(?:ground (?:beef|turkey|pork|chicken)|(?:flank|sirloin|ribeye) steak|(?:(?:peeled|deveined|raw) )*(?:shrimp|prawns))$/,
		unit: "g",
		size: 500,
		label: "pack",
	},
	{ match: chickenCuts, unit: "g", size: 500, label: "pack" },
	{
		match: chickenCuts,
		unit: "",
		size: 2,
		label: "pack",
		sizeLabel: "2 pieces",
	},
	{ match: fishFillets, unit: "g", size: 400, label: "pack" },
	{
		match: fishFillets,
		unit: "",
		size: 2,
		label: "pack",
		sizeLabel: "2 fillets",
	},
	{
		match: /^mixed skinless cod and salmon fillets$/,
		unit: "g",
		size: 400,
		label: "pack",
	},
	{
		match: /^(?:thin )?pork sausages$/,
		unit: "",
		size: 6,
		label: "pack",
		sizeLabel: "6 sausages",
	},
	{
		match: /^(?:diced )?(?:firm |extra-firm )?tofu$/,
		unit: "g",
		size: 400,
		label: "pack",
		gramsPerCup: 250,
	},
	{
		match: /^(?:shredded )?cooked chicken(?: breasts?)?$/,
		unit: "g",
		size: 250,
		label: "pack",
		gramsPerCup: 140,
	},
	{
		match: /^(?:(?:dry|dried|split|red|black|French|green) )*lentils$/i,
		unit: "g",
		size: 500,
		label: "bag",
		gramsPerCup: 192,
	},
	{
		match: /^(?:tomato passata|passata)$/,
		unit: "ml",
		size: 500,
		label: "carton",
	},
	{
		match: /^(?:mayonnaise|peanut butter|tomato paste)$/,
		unit: "g",
		size: 200,
		label: "jar",
	},
	{
		match:
			/^(?:soy sauce|white wine vinegar|red wine vinegar|balsamic vinegar)$/,
		unit: "ml",
		size: 250,
		label: "bottle",
	},
];

/** Estimate whole purchases for known pairs, using explicit cup weights where available. */
export function purchase(row: Pick<Row, "name" | "total" | "unit">) {
	if (!Number.isFinite(row.total) || row.total <= 0) return undefined;
	const name = row.name.toLowerCase();
	const [unit, factor] = conversion[row.unit] ?? [row.unit, 1];
	const [base, scale]: [string, number] =
		unit === "tsp" ? ["ml", 5] : [unit, 1];
	const pack = packages.find(
		(p) =>
			p.match.test(name) &&
			(p.unit === base || (unit === "tsp" && p.gramsPerCup !== undefined)),
	);
	if (pack) {
		const amount =
			unit === "tsp" && pack.gramsPerCup !== undefined
				? (row.total * factor * pack.gramsPerCup) / 48
				: row.total * factor * scale;
		return packageLabel(amount, pack);
	}
	if (
		!unit &&
		/^(?:(?:red|green|yellow|white|cherry|large|medium|small) )?(?:apples?|onions?|carrots?|lemons?|limes?|tomatoes|tomato|potatoes|potato|avocados?|cucumbers?)$/.test(
			name,
		)
	)
		return `${Math.ceil(row.total)} whole`;
	return undefined;
}

function shoppingName(name: string) {
	name = name
		.replace(/\s+/g, " ")
		.trim()
		.replace(
			/,?\s+(?:to taste|as needed|(?:finely )?(?:minced|diced|chopped|sliced|grated|peeled))$/,
			"",
		)
		.replace(/^(?:beef mince|minced beef)$/, "ground beef")
		.replace(
			/^(?:finely |roughly )?(?:sliced|diced|chopped|grated|shredded|peeled) /,
			"",
		)
		.replace(/^minced (?=garlic|ginger|onion|chili)/, "")
		.replace(/^jalape[nñ]os?(?: peppers?)?$/, "jalapeños")
		.replace(/^(?:sweet )?corn kernels?$/, "corn kernels")
		.replace(/^frozen (?:sweet )?corn kernels?$/, "frozen corn")
		.replace(/^slices? (?:of )?cheddar(?: cheese)?$/, "cheddar")
		.replace(
			/^(?:stalks? celery|celery (?:ribs?|stalks?|sticks?))$/,
			"celery stalks",
		)
		.replace(/^sprig /, "sprigs ")
		.replace(/^bay leaf$/, "bay leaves")
		.replace(/^(?:warm |boiling )water$/, "water")
		.replace(/^hot (?=(?:chicken|vegetable) (?:broth|stock)$)/, "")
		.replace(
			/^(?:large|medium|small) (?=(?:(?:red|white|yellow|green) )?(?:onions?|carrots?|tomato(?:es)?|potato(?:es)?|lemons?|limes?|avocados?|cucumbers?|bell peppers?)$)/,
			"",
		)
		.replace(/^(?:cloves? (?:of )?garlic|garlic cloves?)$/, "garlic cloves")
		.replace(/^(?:scallions?|spring onions?)$/, "green onions")
		.replace(/^courgettes?$/, "zucchini")
		.replace(/^aubergines?$/, "eggplant")
		.replace(/^zucchinis$/, "zucchini")
		.replace(/^eggplants$/, "eggplant")
		.replace(/\bgarbanzo beans?$/, "chickpeas")
		.replace(/\bprawns?$/, "shrimp")
		.replace(/\byoghurt$/, "yogurt")
		.replace(/^fresh coriander(?: leaves)?$/, "cilantro")
		.replace(
			/^fresh (?=(?:ginger|cilantro|parsley|basil|garlic|chives|rosemary|dill)\b)/,
			"",
		)
		.replace(/^(basil|parsley|cilantro) leaves$/, "$1")
		.replace(/^(cheddar|mozzarella|parmesan|feta) cheese$/, "$1")
		.replace(/^cracked black pepper$/, "black pepper")
		.replace(/^extra-virgin /, "extra virgin ");
	if (wholeEggs.test(name)) return "eggs";
	return name
		.replace(/\b(tomato|potato)$/, "$1es")
		.replace(
			/\b(apple|onion|carrot|lemon|lime|avocado|cucumber|breast|thigh|fillet|sausage|bell pepper|chickpea|mushroom|shallot|tortilla)$/,
			"$1s",
		);
}

/** Combine compatible ingredients before rounding to packs, preserving preparation and units. */
export function groceries(data: Pantry, days: string[]) {
	const rows = new Map<string, Row>();
	for (const e of data.entries.filter((e) => days.includes(e.date))) {
		for (const [i, x] of portions(e.recipe, e.servings).entries()) {
			const [unit, factor] =
				/^slices? (?:of )?cheddar(?: cheese)?$/.test(x.name) && !x.unit
					? (["slice", 1] as const)
					: (conversion[x.unit] ?? [x.unit, 1]);
			const name = shoppingName(x.name);
			const key = JSON.stringify([
				name,
				unit,
				x.amount === null ? [e.id, i] : null,
			]);
			const row: Row = rows.get(key) ?? {
				key,
				unit,
				name,
				total: 0,
				meals: [],
				check: `${days[0]}:${key}`,
				aisle: aisle(name),
			};
			row.total += (x.amount ?? 0) * factor;
			if (!row.meals.includes(e.recipe.name)) row.meals.push(e.recipe.name);
			rows.set(key, row);
		}
	}
	return [...rows.values()].sort(
		(a, b) => a.aisle.localeCompare(b.aisle) || a.name.localeCompare(b.name),
	);
}

function kitchenFraction(value: number, label: string) {
	const singular = label
		.replace(/oes$/, "o")
		.replace(/ies$/, "y")
		.replace(/(?<![siu])s$/, "");
	if (value < 1 / 8) return `< 1/8 ${singular}`;
	let denominator = 1;
	let rounded = Math.round(value);
	for (const d of [2, 3, 4, 8]) {
		const candidate = Math.round(value * d) / d;
		if (Math.abs(candidate - value) < Math.abs(rounded - value)) {
			denominator = d;
			rounded = candidate;
		}
	}
	const whole = Math.floor(rounded);
	const numerator = Math.round((rounded - whole) * denominator);
	const fraction = numerator ? `${numerator}/${denominator}` : "";
	const amount = [whole || "", fraction].filter(Boolean).join(" ");
	return `${Math.abs(value - rounded) > 0.00001 ? "≈ " : ""}${amount} ${rounded <= 1 ? singular : label}`;
}

/** Format a scaled ingredient for cooking without changing the amount used for shopping. */
export function cookingMeasure(amount: number, unit: string) {
	if (unit === "cup") {
		if (amount >= 1 / 8) return kitchenFraction(amount, "cups");
		return cookingMeasure(amount * 16, "tbsp");
	}
	if (unit === "tbsp" && amount < 1 / 8)
		return kitchenFraction(amount * 3, "tsp");
	if (unit === "kg" || unit === "l") {
		if (Number.isInteger(amount * 4)) return `${amount} ${unit}`;
		return cookingMeasure(amount * 1000, unit === "kg" ? "g" : "ml");
	}
	if (unit === "g" || unit === "ml") {
		if (amount < 0.01) return `< 0.01 ${unit}`;
		const rounded = Number(
			amount.toFixed(amount < 1 ? 2 : amount < 10 ? 1 : 0),
		);
		return `${Math.abs(rounded - amount) > 1e-8 ? "≈ " : ""}${rounded} ${unit}`;
	}
	return kitchenFraction(amount, unit).trimEnd();
}

function neededAmount(
	total: number,
	unit: string,
	name: string,
	estimated = false,
) {
	if (!unit) return kitchenFraction(total, name);
	if (unit === "ml") {
		if (total < 15) return kitchenFraction(total / 5, "tsp");
		if (total < 60) return kitchenFraction(total / 15, "tbsp");
		if (
			Math.abs(total / 10 - Math.round(total / 10)) < 1e-8 &&
			(total % 30 === 0 || total % 80 === 0)
		)
			return kitchenFraction(total / 240, "cups");
	}
	if (total < 0.05) return `< 0.1 ${unit}`;
	const rounded = Number(total.toFixed(total < 10 ? 1 : 0));
	return `${estimated || Math.abs(rounded - total) > 1e-8 ? "≈ " : ""}${rounded} ${unit}`;
}

/** One checkbox per product, with independent checks for incompatible or unmeasured needs. */
export function shoppingList(data: Pantry, days: string[]) {
	const groups = new Map<string, Row[]>();
	for (const row of groceries(data, days)) {
		const parts = groups.get(row.name) ?? [];
		parts.push(row);
		groups.set(row.name, parts);
	}
	return [...groups.values()].map((parts) => {
		const { name, aisle } = parts[0];
		const amounts = new Map<string, number>();
		const density = packages.find(
			(p) => p.gramsPerCup && p.match.test(name),
		)?.gramsPerCup;
		const hasWeight = parts.some((p) => p.unit === "g");
		const mixed = parts.some((p) => p.unit !== "");
		let estimated = false;
		for (const part of parts) {
			let { unit, total } = part;
			if (!total) continue;
			const standard = shoppingUnit(name, unit, mixed);
			if (unit === "slice" && name === "cheddar") {
				unit = "g";
				total *= 20;
				estimated = true;
			} else if (standard) {
				estimated ||= standard.factor !== 1 && standard.product.unit === "g";
				unit = standard.product.unit;
				total *= standard.factor;
			} else if (
				!unit &&
				hasWeight &&
				(chickenCuts.test(name) || fishFillets.test(name))
			) {
				unit = "g";
				total *= fishFillets.test(name)
					? 170
					: name.endsWith("thighs")
						? 120
						: 200;
				estimated = true;
			} else if (unit === "tsp" && density) {
				unit = "g";
				total *= density / 48;
				estimated = true;
			} else if (unit === "tsp") {
				unit = "ml";
				total *= 5;
			}
			amounts.set(unit, (amounts.get(unit) ?? 0) + total);
		}
		const [unit, total] = [...amounts][0] ?? ["", 0];
		const pack = shoppingUnit(name, unit, mixed)?.product;
		const buy =
			amounts.size !== 1
				? undefined
				: pack?.unit === unit
					? packageLabel(total, pack)
					: purchase({ name, unit, total });
		const unspecified = parts.some((p) => !p.total);
		const hint =
			name === "water"
				? "From tap"
				: name === "kimchi brine"
					? "From kimchi jar"
					: name === "feta brine"
						? "From feta tub"
						: "Check quantity";
		// Preserve recipe measures when package estimation alone required a weight.
		const measured = parts.filter((p) => p.total > 0);
		const volumeOnly = measured.every(
			(p) => p.unit === "tsp" || p.unit === "ml",
		);
		const countOnly = measured.every((p) => !p.unit);
		const display =
			amounts.size === 0
				? "As needed (amount not specified)"
				: volumeOnly
					? neededAmount(
							measured.reduce(
								(sum, p) => sum + p.total * (p.unit === "tsp" ? 5 : 1),
								0,
							),
							"ml",
							name,
						)
					: countOnly
						? neededAmount(measured[0].total, "", name)
						: amounts.size > 1
							? `Check recipe amounts: ${[...amounts].map(([u, n]) => neededAmount(n, u, name)).join("; ")}`
							: neededAmount(total, unit, name, estimated);
		const required =
			display + (unspecified && amounts.size ? "; extra as needed" : "");
		return {
			name,
			aisle,
			parts,
			required,
			buy,
			hint,
			meals: [...new Set(parts.flatMap((p) => p.meals))],
		};
	});
}
/** Drop obsolete checkmarks and remember the last checked quantity. */
export function reconcile(data: Pantry) {
	const checks: Pantry["checks"] = {};
	const starts = new Set(data.entries.map((e) => week(e.date, data.start)[0]));
	for (const start of starts) {
		for (const row of groceries(data, week(start, data.start))) {
			if (Object.hasOwn(data.checks, row.check))
				checks[row.check] = Math.min(row.total, data.checks[row.check]);
		}
	}
	return checks;
}
