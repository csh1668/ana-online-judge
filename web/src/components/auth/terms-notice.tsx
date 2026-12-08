import Link from "next/link";

/** 가입 화면(회원가입·구글 로그인) 아래의 약관 동의 간주 안내. */
export function TermsNotice() {
	return (
		<p className="text-xs text-muted-foreground text-center">
			가입하면{" "}
			<Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
				이용약관
			</Link>
			과{" "}
			<Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
				개인정보처리방침
			</Link>
			에 동의하는 것으로 간주합니다.
		</p>
	);
}
