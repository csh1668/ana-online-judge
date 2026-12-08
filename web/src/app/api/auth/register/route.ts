import { hash } from "bcryptjs";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { siteSettings, users } from "@/db/schema";
import { isReservedUsername } from "@/lib/account/withdrawal-rules";
import { isFirstUser, isRegistrationOpen, REGISTRATION_OPEN_KEY } from "@/lib/auth-utils";
import { verifyTurnstileToken } from "@/lib/turnstile";

const registerSchema = z.object({
	username: z
		.string()
		.min(3, "아이디는 3자 이상이어야 합니다.")
		.max(20, "아이디는 20자 이하여야 합니다.")
		.regex(/^[a-zA-Z0-9_]+$/, "아이디는 영문, 숫자, 밑줄(_)만 사용 가능합니다.")
		.refine((u) => !isReservedUsername(u), "사용할 수 없는 아이디입니다."),
	name: z.string().min(1, "이름을 입력해주세요."),
	password: z.string().min(8, "비밀번호는 8자 이상이어야 합니다."),
	email: z.string().email("올바른 이메일 형식이 아닙니다.").optional().or(z.literal("")),
	turnstileToken: z.string().min(1, "CAPTCHA 검증이 필요합니다.").optional(),
});

function clientIpFrom(request: Request): string | undefined {
	const forwarded = request.headers.get("x-forwarded-for");
	if (forwarded) {
		const first = forwarded.split(",")[0]?.trim();
		if (first) return first;
	}
	return request.headers.get("x-real-ip") ?? undefined;
}

export async function POST(request: Request) {
	try {
		const body = await request.json();
		const validatedFields = registerSchema.safeParse(body);

		if (!validatedFields.success) {
			return NextResponse.json(
				{ error: validatedFields.error.flatten().fieldErrors },
				{ status: 400 }
			);
		}

		const { username, name, password, email, turnstileToken } = validatedFields.data;

		// 첫 사용자가 아니면 회원가입 가능 여부 확인
		const firstUser = await isFirstUser();
		if (!firstUser) {
			const registrationOpen = await isRegistrationOpen();
			if (!registrationOpen) {
				return NextResponse.json(
					{ error: "현재 회원가입이 비활성화되어 있습니다." },
					{ status: 403 }
				);
			}

			// CAPTCHA 검증 (첫 사용자는 skip)
			const captchaOk = await verifyTurnstileToken(turnstileToken, clientIpFrom(request));
			if (!captchaOk) {
				return NextResponse.json(
					{ error: "CAPTCHA 검증에 실패했습니다. 다시 시도해주세요." },
					{ status: 400 }
				);
			}
		}

		// Check if username already exists
		const existingUser = await db.select().from(users).where(eq(users.username, username)).limit(1);

		if (existingUser.length > 0) {
			return NextResponse.json({ error: "이미 사용 중인 아이디입니다." }, { status: 400 });
		}

		// Check if email already exists (if email is provided)
		if (email) {
			const existingEmail = await db.select().from(users).where(eq(users.email, email)).limit(1);

			if (existingEmail.length > 0) {
				return NextResponse.json({ error: "이미 사용 중인 이메일입니다." }, { status: 400 });
			}
		}

		// Hash password
		const hashedPassword = await hash(password, 12);

		// 첫 번째 사용자는 자동으로 admin
		const role = firstUser ? "admin" : "user";

		// Create user
		const newUser = await db
			.insert(users)
			.values({
				username,
				name,
				password: hashedPassword,
				email: email || null,
				role,
			})
			.returning({
				id: users.id,
				username: users.username,
				name: users.name,
				role: users.role,
			});

		// 첫 사용자인 경우 REGISTRATION_OPEN_KEY 설정 생성
		if (firstUser) {
			await db
				.insert(siteSettings)
				.values({ key: REGISTRATION_OPEN_KEY, value: "true" })
				.onConflictDoNothing();
		}

		return NextResponse.json(
			{
				message: firstUser
					? "회원가입이 완료되었습니다. 관리자 권한이 부여되었습니다."
					: "회원가입이 완료되었습니다.",
				user: newUser[0],
			},
			{ status: 201 }
		);
	} catch (error) {
		console.error("Registration error:", error);
		return NextResponse.json({ error: "회원가입 중 오류가 발생했습니다." }, { status: 500 });
	}
}

// 회원가입 가능 여부 조회 API
export async function GET() {
	try {
		const firstUser = await isFirstUser();
		// 첫 사용자면 무조건 열려있음
		if (firstUser) {
			return NextResponse.json({ registrationOpen: true, isFirstUser: true });
		}

		const registrationOpen = await isRegistrationOpen();
		return NextResponse.json({ registrationOpen, isFirstUser: false });
	} catch (error) {
		console.error("Check registration status error:", error);
		return NextResponse.json({ error: "상태 확인 중 오류가 발생했습니다." }, { status: 500 });
	}
}
