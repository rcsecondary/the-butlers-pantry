import { ChevronLeft, ChevronRight, CornerUpLeft } from "lucide-react";
import { shift, today, week } from "../domain/week";

const rangeFormat = new Intl.DateTimeFormat(undefined, {
	weekday: "short",
	month: "short",
	day: "numeric",
	year: "numeric",
	timeZone: "UTC",
});

/** Format a nonempty date range, sharing the year unless it spans New Year. */
export function range(days: string[]) {
	return rangeFormat.formatRange(
		new Date(days[0]),
		new Date(days[days.length - 1]),
	);
}

/** Keep one-week navigation and a stable reset slot consistent across planning screens. */
export function WeekNavigation({
	date,
	start,
	label,
	change,
}: {
	date: string;
	start: number;
	label?: string;
	change: (date: string) => void;
}) {
	const current = week(date, start)[0] === week(today(), start)[0];
	return (
		<section className="week-switch" aria-label="Week navigation">
			<button
				type="button"
				className="light"
				onClick={() => change(shift(date, -7))}
			>
				<ChevronLeft aria-hidden="true" />
				<span>Previous week</span>
			</button>
			<div className="week-selection">
				{label && (
					<strong aria-live="polite" aria-atomic="true">
						{label}
					</strong>
				)}
				{current ? (
					<span className="tag">This week</span>
				) : (
					<button
						type="button"
						className="week-return"
						onClick={() => change(today())}
					>
						<CornerUpLeft aria-hidden="true" />
						<span>This week</span>
					</button>
				)}
			</div>
			<button
				type="button"
				className="light"
				onClick={() => change(shift(date, 7))}
			>
				<span>Next week</span>
				<ChevronRight aria-hidden="true" />
			</button>
		</section>
	);
}
