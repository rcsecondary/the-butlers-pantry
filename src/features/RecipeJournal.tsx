import { useState } from "react";
import type { Pantry, Save } from "../domain/model";

export function RecipeJournal({
	id,
	data,
	save,
}: {
	id: string;
	data: Pantry;
	save: Save;
}) {
	const saved = data.journal?.[id] ?? { note: "", rating: 0 };
	const [draft, setDraft] = useState<typeof saved>();
	const value = draft ?? saved;
	return (
		<form
			className="library-journal"
			onSubmit={(event) => {
				event.preventDefault();
				const journal = { ...data.journal };
				if (value.note.trim() || value.rating) journal[id] = value;
				else delete journal[id];
				save({ journal });
				setDraft(undefined);
			}}
		>
			<h2>My kitchen notes</h2>
			<small>
				Stored in your profile, separate from the original recipe and publisher
				rating. Not shared by recipe link.
			</small>
			<label>
				My rating
				<select
					value={value.rating}
					onChange={(event) =>
						setDraft({ ...value, rating: Number(event.target.value) })
					}
				>
					<option value={0}>Not rated</option>
					{[1, 2, 3, 4, 5].map((score) => (
						<option key={score} value={score}>
							{score} / 5
						</option>
					))}
				</select>
			</label>
			<label>
				Personal notes
				<textarea
					rows={3}
					placeholder="Substitutions, timing or ideas for next time"
					value={value.note}
					onChange={(event) => setDraft({ ...value, note: event.target.value })}
				/>
			</label>
			<button type="submit" disabled={!draft}>
				Save notes and rating
			</button>
			{draft && (
				<button
					type="button"
					className="link"
					onClick={() => setDraft(undefined)}
				>
					Discard changes
				</button>
			)}
		</form>
	);
}
