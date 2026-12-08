import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
	title: "이용약관",
	description: "ANA Online Judge 이용약관",
};

export default function TermsPage() {
	return (
		<PageShell breadcrumb={[{ label: "이용약관" }]}>
			<Card>
				<PageHeader title="이용약관" description="시행일: 2026년 12월 8일" />
				<CardContent className="space-y-5 text-base leading-relaxed text-muted-foreground">
					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">제1조 (목적)</h3>
						<p>
							이 약관은 충남대학교 알고리즘 동아리 ANA(이하 &ldquo;동아리&rdquo;)가 비영리로
							운영하는 ANA Online Judge(이하 &ldquo;서비스&rdquo;)의 이용 조건과 절차, 동아리와
							회원의 권리와 의무를 정하는 것을 목적으로 합니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">제2조 (정의)</h3>
						<ul className="list-disc list-inside space-y-1">
							<li>
								<strong>서비스</strong> — 문제 열람, 코드 제출과 채점, 대회, 플레이그라운드,
								창작마당 등 동아리가 제공하는 온라인 저지 서비스
							</li>
							<li>
								<strong>회원</strong> — 이 약관에 동의하고 계정을 만들어 서비스를 이용하는 사람
							</li>
							<li>
								<strong>게시물</strong> — 회원이 서비스에 올린 제출 코드, 문제집, 창작 문제 등 모든
								자료
							</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							제3조 (약관의 효력과 변경)
						</h3>
						<p>
							이 약관은 서비스 화면에 게시하여 효력이 생기며, 회원가입 시 이 약관에 동의한 것으로
							봅니다. 동아리는 필요한 경우 약관을 변경할 수 있으며, 변경 내용과 시행일을 시행 전에
							서비스에 공지합니다. 회원은 변경된 약관에 동의하지 않으면 탈퇴할 수 있습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							제4조 (회원가입과 계정 관리)
						</h3>
						<ul className="list-disc list-inside space-y-1">
							<li>회원가입은 이용자가 약관에 동의하고 가입 양식을 작성하여 신청합니다.</li>
							<li>
								계정과 비밀번호의 관리 책임은 회원에게 있으며, 계정을 타인에게 양도하거나 빌려줄 수
								없습니다.
							</li>
							<li>
								대회 전용 계정은 운영진이 대회를 위해 발급하고 관리하며, 해당 대회에서만 사용합니다.
							</li>
							<li>
								한 사람이 여러 계정(부계정)을 만들어 쓸 수 있습니다. 다만 부계정을 랭킹, 난이도
								투표, 대회 결과 등을 조작하는 데 사용해서는 안 됩니다.
							</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">제5조 (회원 탈퇴)</h3>
						<p>
							회원은 언제든지{" "}
							<Link href="/settings" className="text-accent hover:underline">
								설정
							</Link>{" "}
							페이지에서 탈퇴할 수 있습니다. 탈퇴는 즉시 처리되며 되돌릴 수 없습니다. 탈퇴 후
							개인정보 처리는{" "}
							<Link href="/privacy" className="text-accent hover:underline">
								개인정보처리방침
							</Link>
							에 따릅니다. 제출 기록은 비공개로 전환되어 남고, 대회 기록과 출제 표기, 문제집은
							&ldquo;(탈퇴한 사용자)&rdquo; 이름으로 남습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">제6조 (금지 행위)</h3>
						<p className="mb-1">회원은 다음 행위를 해서는 안 됩니다.</p>
						<p className="mt-2 mb-1 text-foreground">① 표절과 부정행위</p>
						<ul className="list-disc list-inside space-y-1">
							<li>타인의 코드나 풀이를 베껴 제출하는 행위</li>
							<li>대회 중 다른 사람과 풀이, 코드, 반례, 핵심 아이디어를 주고받는 행위</li>
							<li>테스트케이스, 체커, 정답 코드 등 채점 데이터를 빼내거나 유출하는 행위</li>
							<li>채점 시스템의 오류를 악용해 정당하지 않은 결과를 얻는 행위</li>
						</ul>
						<p className="mt-2 mb-1 text-foreground">② 계정과 기록의 조작</p>
						<ul className="list-disc list-inside space-y-1">
							<li>타인의 계정을 사용하는 행위</li>
							<li>부계정 등을 이용해 랭킹, 레이팅, 난이도 투표, 대회 결과를 조작하는 행위</li>
							<li>
								사실과 다른 난이도·태그 투표를 반복하거나, 대가를 주고 특정 방향의 투표를 유도하는
								행위
							</li>
						</ul>
						<p className="mt-2 mb-1 text-foreground">③ 서비스와 시스템 공격</p>
						<ul className="list-disc list-inside space-y-1">
							<li>채점 서버를 공격하거나 샌드박스를 우회하려는 시도</li>
							<li>
								정상적인 이용 범위를 넘는 크롤링, 봇 등 자동화된 수단으로 과도한 요청을 보내는 행위
							</li>
							<li>허락 없이 취약점을 스캔하거나 시스템에 침입하려는 시도</li>
						</ul>
						<p className="mt-1">
							서비스의 취약점을 발견한 경우에는 공개하거나 악용하기 전에 운영진에게 비공개로 알려
							주십시오.
						</p>
						<p className="mt-2 mb-1 text-foreground">④ 부적절한 게시물</p>
						<ul className="list-disc list-inside space-y-1">
							<li>타인의 코드를 허락 없이 게시하는 행위</li>
							<li>
								표시 이름, 자기소개, 문제집 등에 욕설, 혐오 표현, 타인의 개인정보, 광고나 스팸을
								올리는 행위
							</li>
						</ul>
						<p className="mt-2">
							대회나 문제에 별도의 규칙이 공지된 경우에는 그 규칙이 이 약관의 일반 규칙보다
							우선합니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">제7조 (이용 제한)</h3>
						<p className="mb-1">
							회원이 제6조를 위반하거나 서비스 운영을 방해하는 경우, 동아리는 위반의 정도, 반복
							여부, 고의성, 영향을 고려하여 다음 조치를 할 수 있습니다.
						</p>
						<ul className="list-disc list-inside space-y-1">
							<li>경고, 게시물의 숨김 또는 삭제</li>
							<li>부정한 제출의 무효화, 랭킹·레이팅·대회 기록의 정정</li>
							<li>대회 실격</li>
							<li>관련된 계정(부계정 포함)의 서비스 이용을 일시 또는 영구적으로 제한</li>
						</ul>
						<p className="mt-1">
							동아리는 채점 오류나 장애, 부정행위가 확인된 경우 재채점 등으로 채점 결과와 기록을
							정정할 수 있습니다. 조치에 이의가 있는 회원은{" "}
							<a href="mailto:csh1668@gmail.com" className="text-accent hover:underline">
								csh1668@gmail.com
							</a>
							으로 소명하거나 재검토를 요청할 수 있습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							제8조 (게시물의 권리와 이용 허락)
						</h3>
						<p>
							게시물의 권리는 그 게시물을 작성한 회원에게 있습니다. 회원은 동아리가 서비스를
							운영하는 데 필요한 범위에서 게시물을 저장·채점·표시할 수 있도록 허락합니다. 공개로
							설정한 제출 코드와 문제집은 다른 이용자가 열람할 수 있습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							제9조 (문제와 테스트케이스의 저작권)
						</h3>
						<p>
							서비스에 게시된 문제와 테스트케이스의 저작권은 출처에 표기된 원저작자에게 있습니다.
							회원은 원저작자의 허락 없이 이를 서비스 밖으로 복제하거나 배포할 수 없습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							제10조 (서비스의 변경과 중단)
						</h3>
						<p>
							서비스는 동아리가 운영하므로 상시 이용 가능성을 보장하지 않습니다. 동아리는 운영상
							또는 기술상 필요에 따라 서비스의 전부 또는 일부를 변경하거나 중단할 수 있으며, 가능한
							경우 미리 공지합니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">제11조 (면책)</h3>
						<p>
							동아리는 천재지변, 서버 장애, 그 밖에 동아리가 통제할 수 없는 사유로 서비스를 제공하지
							못한 경우 책임을 지지 않습니다. 동아리는 채점 결과, 랭킹 등 서비스에서 제공하는 정보의
							정확성을 보증하지 않으며, 회원이 서비스를 이용하며 기대한 이익을 얻지 못한 것에 대해
							책임을 지지 않습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							제12조 (준거법과 관할)
						</h3>
						<p>
							이 약관은 대한민국 법률에 따라 해석하며, 서비스 이용과 관련한 분쟁은 민사소송법에 따른
							관할 법원에서 해결합니다.
						</p>
					</div>
				</CardContent>
			</Card>
		</PageShell>
	);
}
