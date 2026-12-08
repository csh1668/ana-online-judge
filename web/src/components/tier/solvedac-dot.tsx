/** solved.ac 연동 표시용 5px 초록 점. 부모는 `relative`여야 한다. */
export function SolvedacDot() {
	return (
		<span
			aria-hidden="true"
			className="absolute right-[-2.5px] bottom-[-1px] size-[5px] rounded-full bg-solvedac ring-[1.5px] ring-background"
		/>
	);
}
