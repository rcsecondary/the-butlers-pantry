// Typical retail sizes and approximate edible weights, not store inventory.
type Product = {
	match: RegExp;
	size: number;
	label: string;
	unit: "g" | "ml" | "";
	cup?: number;
	piece?: number;
};

function weight(
	match: RegExp,
	size: number,
	label: string,
	cup?: number,
	piece?: number,
): Product {
	return { match, size, label, unit: "g", cup, piece };
}
function volume(match: RegExp, size: number, label: string): Product {
	return { match, size, label, unit: "ml" };
}
function count(match: RegExp, size = 1, label = "whole"): Product {
	return { match, size, label, unit: "" };
}

const products: Product[] = [
	count(/^(?:bananas?|baguette|pie crust)$/),
	count(/^egg yolks$/, 12, "carton"),
	weight(/^frozen hash browns$/, 850, "bag"),
	weight(/^ground pork sausages$/, 454, "pack"),
	weight(/^baking soda$/, 454, "box", 220),
	weight(/^brioche$/, 454, "loaf"),
	weight(/^cooked ham$/, 225, "pack", 140),
	weight(/^(?:pecans|walnuts)$/, 225, "bag", 115),
	weight(/^raisins$/, 340, "bag", 150),
	weight(/^chia seeds$/, 225, "bag", 170),
	weight(/^rolled oats$/, 510, "tub", 80),
	weight(/^blueberries$/, 170, "pack", 148),
	weight(/^corn muffin mix$/, 241, "box"),
	weight(/^roma tomatoes$/, 90, "tomato", 180, 90),
	weight(/^zucchini$/, 220, "whole", 125, 220),
	volume(/^active dry yeast$/, 11.25, "sachet"),
	volume(/^vanilla extract$/, 60, "bottle"),
	volume(/^white vinegar$/, 500, "bottle"),
	count(/^lasagna noodles$/, 18, "box"),
	count(/^jumbo pasta shells$/, 36, "box"),
	weight(/^ziti pasta$/, 454, "box"),
	weight(/^(?:refrigerated|mushroom) ravioli$/, 567, "pack"),
	weight(/^ricotta$/, 425.25, "tub", 245),
	weight(/^cottage cheese$/, 454, "tub", 226),
	weight(/^(?:pecorino|gruyere) cheese$/, 200, "pack", 105),
	weight(/^cream cheese$/, 226, "pack", 232),
	volume(/^half and half$/, 946, "carton"),
	weight(/^rotisserie chicken$/, 500, "pack", 140),
	weight(/^sweet italian sausages?$/, 454, "pack"),
	count(/^slices white bread$/, 16, "loaf"),
	volume(/^(?:mustard powder|dried basil)$/, 75, "spice jar"),
	weight(/^dry fusilli$/, 500, "bag", 100),
	weight(/^dried cranberries$/, 150, "bag", 120),
	weight(/^cubed watermelon$/, 500, "tub", 150),
	weight(/^seeded pumpkin$/, 500, "pack"),
	weight(/^mashed potatoes$/, 500, "tub"),
	weight(/^thawed phyllo dough$/, 450, "pack"),
	weight(/^celery$/, 500, "bunch"),
	weight(/^jarred roasted red peppers$/, 300, "jar"),
	weight(/^oil-packed sun-dried tomatoes$/, 200, "jar"),
	weight(/^(?:pitted )?(?:green|black|kalamata) olives$/, 150, "jar", 135, 4),
	weight(/^(?:garlic chives|fresh sage)$/, 30, "bunch", 30),
	weight(/^lettuce$/, 300, "head", 50),
	weight(/^ripe tomatoes$/, 150, "tomato", 180, 150),
	volume(
		/^(?:rose harissa|tamarind puree|shrimp paste|lemongrass paste|capers)$/,
		100,
		"jar",
	),
	volume(/^(?:kimchi|dill pickle slices|pickled red onions)$/, 400, "jar"),
	volume(/^adobo sauce$/, 200, "can"),
	volume(/^instant yeast$/, 10, "sachet"),
	volume(/^(?:lemon|lime) zest$/, 15, "fruit"),
	volume(/^minced shallots$/, 30, "shallot"),
	volume(/^minced red chili$/, 10, "chili"),
	count(/^pasteurized (?:egg yolks|eggs)$/, 12, "carton"),
	count(/^anchovy fillets$/, 10, "tin"),
	count(/^nests egg noodles$/, 4, "pack"),
	count(/^bay leaves$/, 15, "jar"),
	count(/^cardamom pods$/, 30, "jar"),
	count(/^choy sum stems$/, 8, "bunch"),
	count(/^chipotle peppers in adobo$/, 6, "can"),
	count(/^radishes$/, 8, "bunch"),
	count(/^lemongrass stalk|^red chilli \(optional\)$/),
	count(/^makrut lime leaves$/, 10, "pack"),
	count(/^lettuce leaves$/, 12, "head"),
	count(/^kale leaves$/, 8, "bunch"),
	count(/^lemon wedge$/, 8, "lemon"),
	count(/^pinch (?:sugar|red pepper flakes)$/, 100, "pack"),
	count(/^handful basil$/, 2, "bunch"),
	count(/^handful cherry tomatoes$/, 4, "punnet"),
	count(/^handful parmesan$/, 6, "pack"),
	weight(
		/^(?:frozen corn|corn kernels|frozen corn kernels|sweet corn kernels|frozen peas|thawed peas|shelled edamame|frozen shelled fava beans|frozen diced onions)$/,
		340,
		"bag",
		160,
	),
	weight(
		/^(?:sharp |mild |white |extra sharp )?(?:cheddar|mozzarella|monterey jack)(?: cheese)?$/,
		200,
		"pack",
		113,
		20,
	),
	weight(/^parmesan$/, 200, "pack", 100),
	weight(
		/^(?:crumbled )?(?:feta|stilton cheese|halloumi|paneer|vegetarian hard cheese|vegetarian parmesan-style cheese)$/,
		200,
		"pack",
		150,
	),
	weight(/^(?:unsalted |salted )?butter$/, 250, "pack", 227),
	weight(
		/^(?:sour cream|mascarpone|low-fat crème fraîche|coconut yogurt)$/,
		250,
		"tub",
		240,
	),
	weight(/^(?:plain |greek |natural )?yogurt$/, 500, "tub", 245),
	weight(/^(?:baby )?spinach$/, 200, "bag", 30),
	weight(
		/^(?:kale|kale leaves|tuscan kale|watercress|arugula)$/,
		150,
		"bag",
		30,
	),
	weight(
		/^(?:cilantro|parsley|chives|dill|mint|mint leaves|basil|thai basil leaves|rosemary|sage|thyme leaves)$/,
		30,
		"bunch",
		30,
		0.5,
	),
	weight(/^(?:green |red |savoy )?cabbage$/, 900, "head", 90, 900),
	weight(
		/^(?:broccoli|broccoli florets|steamed broccoli florets|steamed broccoli|cauliflower)$/,
		400,
		"head",
		90,
		400,
	),
	weight(
		/^(?:baby |russet |yukon gold |medium sweet |sweet |baked )?potatoes$/,
		1000,
		"bag",
		150,
		180,
	),
	weight(/^butternut squash$/, 1000, "squash", 140, 1000),
	weight(/^carrots$/, 500, "bag", 128, 65),
	weight(/^(?:yellow |white |red )?onions$/, 150, "onion", 160, 150),
	weight(/^green onions$/, 90, "bunch", 100, 15),
	weight(/^(?:cherry|grape) tomatoes$/, 250, "punnet", 150, 15),
	weight(/^(?:english )?cucumbers$/, 300, "cucumber", 105, 300),
	weight(/^persian cucumbers$/, 100, "cucumber", 105, 100),
	weight(/^ginger(?: matchsticks)?$/, 100, "piece", 96),
	weight(/^sun-dried tomatoes$/, 150, "jar", 110, 5),
	weight(/^(?:cremini |shiitake )?mushrooms$/, 225, "pack", 70),
	weight(
		/^(?:brussels sprouts|shaved brussels sprouts|broccolini|asparagus|french green beans|green beans|snap peas|sugar snap peas|bean sprouts)$/,
		300,
		"bag",
		110,
	),
	weight(
		/^(?:all-purpose |plain |bread |self-raising )?flour$/,
		1000,
		"bag",
		120,
	),
	weight(
		/^(?:dark brown |brown |white |caster |granulated )?sugar$/,
		1000,
		"bag",
		200,
	),
	weight(/^panko(?: breadcrumbs)?$/, 200, "bag", 60),
	weight(/^(?:quinoa|instant couscous)$/, 500, "bag", 175),
	weight(
		/^(?:canned whole peeled tomatoes|creamed corn|refried beans|tomato sauce)$/,
		400,
		"can",
		240,
	),
	weight(
		/^cooked (?:black beans|cannellini beans|chickpeas|white beans)$/,
		240,
		"can",
		170,
	),
	weight(
		/^(?:raw |roasted |toasted |ground )?(?:almonds|cashews|peanuts|pine nuts|pumpkin seeds|sunflower seeds|pepitas|sesame seeds)$/,
		150,
		"bag",
		135,
	),
	weight(
		/^(?:lean ground beef|ground chuck|pork chorizo|cured chorizo|pancetta|bacon|cooked bacon|ready-to-eat spanish chorizo|thin white fish fillets|white fish fillets)$/,
		400,
		"pack",
	),
	weight(
		/^(?:dry |whole wheat |fresh |dried )?(?:fusilli|tagliatelle|elbow macaroni|fettuccine|orecchiette|potato gnocchi|egg noodles|flat rice noodles|soba noodles|udon noodles|chow mein noodles)$/,
		500,
		"pack",
	),
	weight(
		/^(?:tomato paste|double-concentrated tomato paste)$/,
		170,
		"can",
		260,
	),
	weight(/^(?:smooth )?peanut butter$/, 350, "jar", 256),
	weight(/^(?:kosher |sea |seasoned )?salt$/, 500, "box", 288),
	weight(
		/^(?:cornstarch|baking powder|cocoa powder|nutritional yeast)$/,
		150,
		"box",
		120,
	),
	volume(/^(?:light )?coconut milk$/, 400, "can"),
	volume(
		/^(?:hot |low-sodium )?(?:chicken|vegetable|beef) (?:stock|broth)$/,
		1000,
		"carton",
	),
	volume(
		/^(?:dry )?(?:red wine|white wine|vodka|shaoxing wine)$/,
		750,
		"bottle",
	),
	volume(
		/^(?:honey|maple syrup|lemon juice|lime juice|mirin|tamari|kecap manis|sriracha|rice vinegar|apple cider vinegar|malt vinegar|toasted sesame oil|(?:light |dark |reduced-sodium |low-sodium )?soy sauce|worcestershire sauce|sweet chili sauce|fish sauce|oyster sauce|hoisin sauce|chili garlic sauce)$/,
		250,
		"bottle",
	),
	volume(
		/^(?:mayonnaise|ketchup|whole grain mustard|yellow mustard|dijon mustard|tahini|basil pesto|sun-dried tomato pesto|gochujang|harissa paste|chili garlic paste|chipotle paste|thai red curry paste|mild curry paste|korma paste)$/,
		200,
		"jar",
	),
	volume(/^(?:peanut oil|marinara sauce)$/, 500, "bottle"),
	volume(/^light cream$/, 300, "carton"),
	count(
		/^(?:jalapeños|(?:red |yellow |green )?bell peppers|shallots|red chile|red chile pepper|thai chili|zucchini|eggplant|large oranges|leek|small mango|yellow squash|roma tomatoes|ripe tomatoes|ears sweet corn|head romaine|lettuce|ciabatta loaf|sourdough loaf|head broccoli|heads bok choy|bunch .+|can .+)$/,
	),
	count(/^garlic cloves$/, 10, "bulb"),
	count(/^green onions$/, 6, "bunch"),
	count(/^(?:corn|flour) tortillas$/, 8, "pack"),
	count(/^(?:burger|hamburger) buns$/, 8, "pack"),
	count(
		/^(?:pita breads|small flatbreads|(?:small |mini )?naan breads)$/,
		4,
		"pack",
	),
	count(
		/^slices (?:bread|crusty bread|texas toast|whole wheat bread)$/,
		16,
		"loaf",
	),
	count(/^slices (?:smoked )?bacon$/, 12, "pack"),
	count(/^slices (?:gouda|havarti) cheese$/, 10, "pack"),
	count(/^celery stalks$/, 8, "bunch"),
	count(/^sprigs (?:rosemary|basil|dill)$/, 8, "bunch"),
	count(/^(?:beef stock cube|cube (?:chicken|vegetable) bouillon)$/, 6, "box"),
	volume(
		/^(?:black pepper|white pepper|black peppercorns|(?:ground )?(?:cinnamon|coriander|cumin)|(?:hot |sweet )?(?:smoked )?paprika|chili powder|garam masala|curry powder|dried (?:rosemary|oregano|thyme)|italian seasoning|garlic powder|onion powder|cayenne|chinese five-spice powder|turmeric|cumin seeds|celery seeds|red pepper flakes|chili flakes|zaatar)$/,
		75,
		"spice jar",
	),
];

/** Return one common purchase basis only for product-specific conversions. */
export function shoppingUnit(name: string, unit: string, mixed: boolean) {
	if (!unit && !mixed) {
		const each = products.find((p) => p.unit === "" && p.match.test(name));
		if (each) return { product: each, factor: 1 };
		if (
			!/^(?:thai basil leaves|butternut squash|green cabbage|red cabbage|savoy cabbage|cabbage|cauliflower|broccoli|sun-dried tomatoes|persian cucumbers|english cucumbers|sweet potatoes|medium sweet potatoes|baked potatoes|yukon gold potatoes|russet potatoes|kalamata olives)$/.test(
				name,
			)
		)
			return;
	}
	const product = products.find((p) => p.unit !== "" && p.match.test(name));
	if (!product) return;
	if (product.unit === unit) return { product, factor: 1 };
	if (unit === "tsp" && product.unit === "ml") return { product, factor: 5 };
	if (product.cup && (unit === "tsp" || unit === "ml"))
		return { product, factor: product.cup / (unit === "ml" ? 240 : 48) };
	if (!unit && product.piece) return { product, factor: product.piece };
}

/** Round aggregated requirements once, never individual recipe amounts. */
export function packageLabel(
	total: number,
	pack: { size: number; unit: string; label: string; sizeLabel?: string },
) {
	const count = Math.ceil(total / pack.size);
	if (pack.label === "whole") return `${count} whole`;
	const plural =
		pack.label === "loaf"
			? "loaves"
			: pack.label === "squash"
				? "squash"
				: pack.label +
					(pack.label.endsWith("ch") || pack.label === "tomato" ? "es" : "s");
	const size = pack.sizeLabel ?? `${pack.size} ${pack.unit || "pieces"}`;
	return `${count} ${count === 1 ? pack.label : plural} (${size} each)`;
}
