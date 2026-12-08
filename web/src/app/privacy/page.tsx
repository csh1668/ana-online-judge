import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
	title: "개인정보처리방침",
	description: "ANA Online Judge 개인정보처리방침",
};

export default function PrivacyPage() {
	return (
		<PageShell breadcrumb={[{ label: "개인정보처리방침" }]}>
			<Card>
				<PageHeader title="개인정보처리방침" description="시행일: 2026년 12월 8일" />
				<CardContent className="space-y-5 text-base leading-relaxed text-muted-foreground">
					<p>
						충남대학교 알고리즘 동아리 ANA(이하 &ldquo;동아리&rdquo;)는 비영리로 운영하는 ANA Online
						Judge(이하 &ldquo;서비스&rdquo;)를 이용하는 회원의 개인정보를 「개인정보 보호법」에 따라
						처리하며, 다음과 같이 개인정보처리방침을 둡니다.
					</p>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							1. 처리하는 개인정보 항목
						</h3>
						<ul className="list-disc list-inside space-y-1">
							<li>
								<strong>필수</strong> — 아이디, 비밀번호(단방향 암호화하여 저장), 이름(표시 이름)
							</li>
							<li>
								<strong>선택</strong> — 이메일, 자기소개, 프로필 이미지(URL), 외부 사이트
								핸들(Codeforces, AtCoder)
							</li>
							<li>
								<strong>구글 로그인 이용 시</strong> — 구글 계정 식별자, 이메일
							</li>
							<li>
								<strong>서비스 이용 중 생성되는 정보</strong> — 제출한 소스 코드와 채점 결과,
								플레이그라운드·창작마당 작업물, 접속 기록(서버 로그), 로그인 유지를 위한 쿠키
							</li>
							<li>
								<strong>회원가입 시</strong> — 자동 가입 방지를 위해 Cloudflare Turnstile이 접속
								정보(IP 주소, 브라우저 정보)를 처리합니다.
							</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							2. 개인정보의 처리 목적
						</h3>
						<ul className="list-disc list-inside space-y-1">
							<li>회원 식별과 로그인</li>
							<li>제출한 코드의 채점 등 서비스 제공</li>
							<li>랭킹·통계 제공</li>
							<li>문의 대응</li>
							<li>자동 가입, 대회 부정행위 등 부정 이용 방지</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">3. 보유 및 이용 기간</h3>
						<p className="mb-1">
							회원의 개인정보는 회원 탈퇴 시 지체 없이 파기합니다. 다만 다음 정보는 서비스 통계와
							대회 결과의 무결성을 위해 회원을 식별할 수 있는 정보를 제거한 상태로 보관합니다.
						</p>
						<ul className="list-disc list-inside space-y-1">
							<li>제출 기록(소스 코드와 채점 결과) — 모두 비공개로 전환하여 보관</li>
							<li>대회 참가 기록과 스코어보드</li>
							<li>
								문제 출제·검수 표기와 작성한 문제집 — 작성자를 &ldquo;(탈퇴한 사용자)&rdquo;로 표시
							</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							4. 개인정보의 제3자 제공
						</h3>
						<p className="mb-1">
							서비스는 파트너 연동에 따라 <strong>solved.ac</strong>에 다음 정보를 제공합니다.
						</p>
						<ul className="list-disc list-inside space-y-1">
							<li>
								대회 전용 계정을 제외한 모든 회원: 서비스의 사용자 번호와 solved.ac에 연동된 문제의
								풀이 기록. 사용자 번호는 가입 순서대로 부여되는 일련번호로, 그 자체로는 개인을
								식별할 수 없습니다.
							</li>
							<li>solved.ac 계정을 연동한 회원: 위 정보에 더해 표시 이름과 계정 연결 정보</li>
							<li>회원이 탈퇴하면 정보 제공을 중단하고 solved.ac에 계정 해제를 요청합니다.</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							5. 처리 위탁 및 국외 이전
						</h3>
						<p className="mb-1">
							서비스의 데이터는 동아리가 운영하는 국내 서버에 저장됩니다. 서비스는 다음 외부
							서비스를 이용하며, 이 과정에서 일부 정보가 국외에 있는 해당 사업자의 서버에서 처리될
							수 있습니다.
						</p>
						<ul className="list-disc list-inside space-y-1">
							<li>
								<strong>Google</strong> — 구글 로그인을 선택한 경우의 계정 인증
							</li>
							<li>
								<strong>Cloudflare</strong> — 회원가입 시 Turnstile을 통한 자동 가입 방지 확인, DNS
								제공
							</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							6. 개인정보의 파기 절차 및 방법
						</h3>
						<p>
							회원 탈퇴는 설정 페이지에서 할 수 있으며, 즉시 처리되고 되돌릴 수 없습니다. 탈퇴하면
							아이디와 이름은 익명 값으로 바뀌고, 이메일·비밀번호·구글 계정 식별자·자기소개·프로필
							이미지·외부 사이트 핸들·API 토큰·알림·solved.ac 연동 정보는 데이터베이스에서
							삭제됩니다. 개인 창작마당 문제와 플레이그라운드 세션·파일도 삭제됩니다. 3항에서 정한
							정보는 식별 정보를 제거한 상태로 남습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							7. 정보주체의 권리와 행사 방법
						</h3>
						<p>
							회원은 언제든지 자신의 개인정보를 열람·정정·삭제하거나 처리 정지를 요구할 수 있습니다.
							이름·자기소개·프로필 이미지·외부 사이트 핸들은{" "}
							<Link href="/settings" className="text-accent hover:underline">
								설정
							</Link>{" "}
							페이지에서 직접 열람·수정할 수 있고, 같은 페이지에서 탈퇴할 수 있습니다. 그 밖의
							요청은 아래 개인정보 보호책임자의 이메일로 보내 주시면 지체 없이 처리합니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">8. 쿠키의 운영</h3>
						<p>
							서비스는 로그인 상태를 유지하기 위해 세션 쿠키를 사용합니다. 브라우저 설정에서 쿠키를
							거부할 수 있으나, 이 경우 로그인이 필요한 기능을 이용할 수 없습니다.
						</p>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">9. 안전성 확보 조치</h3>
						<ul className="list-disc list-inside space-y-1">
							<li>비밀번호는 단방향 해시로 암호화하여 저장합니다.</li>
							<li>모든 통신은 HTTPS로 암호화합니다.</li>
							<li>개인정보에 접근할 수 있는 권한을 운영진으로 제한합니다.</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							10. 개인정보 보호책임자
						</h3>
						<ul className="list-disc list-inside space-y-1">
							<li>
								연락처:{" "}
								<a href="mailto:csh1668@gmail.com" className="text-accent hover:underline">
									csh1668@gmail.com
								</a>
							</li>
						</ul>
					</div>

					<div>
						<h3 className="text-base font-semibold text-foreground mb-1.5">
							11. 개인정보처리방침의 변경
						</h3>
						<p>
							이 방침을 변경하는 경우 시행 전에 서비스 공지로 알리며, 변경된 방침은 공지한
							시행일부터 적용됩니다.
						</p>
						<p className="mt-2 mb-1 text-foreground">개정 이력</p>
						<ul className="list-disc list-inside space-y-1">
							<li>2026년 12월 8일 — 제정</li>
						</ul>
					</div>
				</CardContent>
			</Card>
		</PageShell>
	);
}
