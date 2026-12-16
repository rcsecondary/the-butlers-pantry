import { Share2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Recipe } from "../domain/model";
import { starters } from "../domain/recipes";
import { recipeSharePath } from "../domain/sharing";
import { useFeedback } from "./Notifications";

/** Share only canonical built-in recipes, with an explicit copyable fallback on failure. */
export function ShareRecipe({ recipe }: { recipe: Recipe }) {
	const [message, report] = useState("");
	const [failed, fail] = useState(false);
	const [busy, wait] = useState(false);
	const options = useRef<HTMLDialogElement>(null);
	const feedback = useFeedback();
	if (!starters.includes(recipe)) return null;
	const url = new URL(
		`${import.meta.env.BASE_URL}${recipeSharePath(recipe)}`,
		location.origin,
	).href;
	const body = encodeURIComponent(`${recipe.name}\n${url}`);
	async function share(copy = false) {
		const mobile = matchMedia("(pointer: coarse), (max-width: 48rem)").matches;
		if (!copy && !navigator.share && mobile) {
			options.current?.showModal();
			return;
		}
		wait(true);
		fail(false);
		report("");
		try {
			if (!copy && navigator.share) {
				await navigator.share({ title: recipe.name, url });
			} else if (navigator.clipboard?.writeText) {
				await navigator.clipboard.writeText(url);
				feedback("Recipe link copied.");
			} else {
				fail(true);
				report("Automatic sharing is unavailable. Copy the recipe link below.");
			}
		} catch (error) {
			if (!(error instanceof DOMException && error.name === "AbortError")) {
				if (!copy && mobile) {
					options.current?.showModal();
					return;
				}
				fail(true);
				report("Could not share automatically. Copy the recipe link below.");
			}
		} finally {
			wait(false);
		}
	}
	return (
		<div className="recipe-share">
			<button
				type="button"
				className="light"
				aria-label={`Share ${recipe.name}`}
				title="Share recipe"
				disabled={busy}
				onClick={() => share()}
			>
				<Share2 aria-hidden="true" />
			</button>
			<dialog ref={options} aria-label={`Share ${recipe.name}`}>
				<strong>Share {recipe.name}</strong>
				<p>Native sharing is unavailable in this browser.</p>
				<div className="row">
					<a
						href={`sms:${/iPhone|iPad|iPod/.test(navigator.userAgent) ? "&" : "?"}body=${body}`}
					>
						Messages
					</a>
					<a
						href={`mailto:?subject=${encodeURIComponent(recipe.name)}&body=${body}`}
					>
						Email
					</a>
					<button
						type="button"
						onClick={() => {
							options.current?.close();
							void share(true);
						}}
					>
						Copy link
					</button>
					<button
						type="button"
						className="light"
						onClick={() => options.current?.close()}
					>
						Cancel
					</button>
				</div>
			</dialog>
			{message && (
				<div className="share-feedback">
					<small role={failed ? "alert" : "status"}>{message}</small>
					{failed && (
						<>
							<input
								aria-label={`Share link for ${recipe.name}`}
								readOnly
								value={url}
								onFocus={(event) => event.currentTarget.select()}
							/>
							<button
								type="button"
								className="light"
								onClick={(event) => {
									event.currentTarget
										.closest(".recipe-share")
										?.querySelector("button")
										?.focus();
									report("");
								}}
							>
								Close
							</button>
						</>
					)}
				</div>
			)}
		</div>
	);
}
