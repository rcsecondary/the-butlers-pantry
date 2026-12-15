import { useState } from "react";
import { normalize } from "../domain/discovery";

/** Browse alphabetized categories without modifier keys; search is optional. */
export function RecipeCategories({
	label,
	caption = label,
	options,
	selected,
	change,
	searchable = true,
}: {
	label: string;
	caption?: string;
	options: string[];
	selected: string[];
	change: (values: string[]) => void;
	searchable?: boolean;
}) {
	const [query, setQuery] = useState("");
	const shown = options
		.filter(
			(option) => !searchable || normalize(option).includes(normalize(query)),
		)
		.sort((a, b) => a.localeCompare(b));
	return (
		<fieldset className="editor-category" aria-label={label}>
			<legend>{caption}</legend>
			<details>
				<summary title={selected.join(", ")}>
					{selected.length
						? `${selected.slice(0, 2).join(", ")}${selected.length > 2 ? ` +${selected.length - 2}` : ""}`
						: "Select one or more"}
				</summary>
				{searchable && (
					<input
						type="search"
						aria-label={`Find ${label.toLowerCase()}`}
						placeholder="Find an option"
						value={query}
						onChange={(event) => setQuery(event.target.value)}
					/>
				)}
				<div className="editor-category-options">
					{shown.map((option) => (
						<label key={option}>
							<input
								type="checkbox"
								checked={selected.includes(option)}
								onChange={() =>
									change(
										selected.includes(option)
											? selected.filter((value) => value !== option)
											: [...selected, option],
									)
								}
							/>
							{option}
						</label>
					))}
					{!shown.length && <small>No matching categories.</small>}
				</div>
			</details>
		</fieldset>
	);
}
