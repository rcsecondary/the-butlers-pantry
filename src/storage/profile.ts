import { get, update } from "idb-keyval";
import { initial, type Pantry, schema } from "../domain/model";

const key = "butlers-pantry";
/** Never replace an unreadable or newer profile with defaults. */
export async function load(): Promise<Pantry> {
	const data = await get(key);
	return data === undefined ? initial : schema.parse(data);
}
/** Reject stale tabs inside the same transaction as the write. */
export async function persist(previous: Pantry, next: Pantry) {
	const validated = schema.parse(next);
	await update(key, (current) => {
		if (JSON.stringify(current ?? initial) !== JSON.stringify(previous))
			throw Error(
				"Another tab changed your pantry. Export your edits before reloading.",
			);
		return validated;
	});
	return validated;
}
