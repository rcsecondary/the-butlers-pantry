import { ExternalLink } from "lucide-react";
import { useState } from "react";
import type { Recipe } from "../domain/model";
import { publication } from "../domain/recipes";

/** Only use the photo attached to this exact publication. */
export function RecipePhoto({ recipe }: { recipe: Recipe }) {
	const item = publication(recipe);
	const [failed, setFailed] = useState<string>();
	if (!item) return null;
	if (failed === item.photo) return <small>Photo unavailable</small>;
	return (
		<img
			className="recipe-photo"
			alt={`${item.name} as prepared by ${item.publisher}`}
			src={item.photo}
			loading="lazy"
			referrerPolicy="no-referrer"
			onError={() => setFailed(item.photo)}
		/>
	);
}

/** Link the rating to the original publication. */
export function RecipeSource({ recipe }: { recipe: Recipe }) {
	const item = publication(recipe);
	if (!item) return null;
	return (
		<div className="recipe-source">
			<a target="_blank" rel="noreferrer" href={recipe.source}>
				{item.publisher} ·{" "}
				{item.rating.toLocaleString(undefined, {
					minimumFractionDigits: 1,
					maximumFractionDigits: 2,
				})}
				/5 ({item.votes.toLocaleString()} ratings){"\u00a0"}
				<ExternalLink size={14} aria-hidden="true" />
			</a>
		</div>
	);
}
