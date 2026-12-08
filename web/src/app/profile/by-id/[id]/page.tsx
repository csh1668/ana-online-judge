import { notFound, redirect } from "next/navigation";
import { getUsernameByIdAction } from "@/actions/profile-lookup";

/** `/profile/by-id/37` → `/profile/<아이디>`. solved.ac 계정 ID(= AOJ 사용자 번호)에서 프로필로 가는 경로. */
export default async function ProfileByIdPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	if (!/^[1-9][0-9]{0,9}$/.test(id)) notFound();
	const username = await getUsernameByIdAction(Number(id));
	if (!username) notFound();
	redirect(`/profile/${encodeURIComponent(username)}`);
}
