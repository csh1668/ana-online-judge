"use client";

import { ListChecks, LogOut, Settings, Shield, User } from "lucide-react";
import Link from "next/link";
import { signOut, useSession } from "next-auth/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserNameDisplay } from "@/components/user-name-display";

export function UserMenu() {
	const { data: session } = useSession();
	const currentUser = session?.user;

	if (!currentUser) {
		return (
			<div className="flex items-center gap-2">
				<Button
					variant="ghost"
					asChild
					className="text-header-foreground hover:bg-header-foreground/10 hover:text-header-foreground"
				>
					<Link href="/login">로그인</Link>
				</Button>
				<Button asChild className="bg-header-foreground text-header hover:bg-header-foreground/90">
					<Link href="/register">회원가입</Link>
				</Button>
			</div>
		);
	}

	const initials =
		currentUser.name
			?.split(" ")
			.map((n) => n[0])
			.join("")
			.toUpperCase()
			.slice(0, 2) || "U";

	const avatarSrc = currentUser.avatarUrl ?? currentUser.image ?? undefined;
	const isAdmin = currentUser.role === "admin";

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="ghost"
					className="relative h-9 w-9 rounded-[2px] hover:bg-header-foreground/10"
				>
					<Avatar className="h-9 w-9">
						<AvatarImage src={avatarSrc} alt={currentUser.name ?? currentUser.username} />
						<AvatarFallback className="bg-primary text-primary-foreground">
							{initials}
						</AvatarFallback>
					</Avatar>
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent className="w-56" align="end" forceMount>
				<DropdownMenuLabel className="font-normal">
					<div className="flex flex-col space-y-1">
						<p className="text-sm font-medium leading-none">
							<UserNameDisplay
								user={{
									name: currentUser.name ?? currentUser.username,
									username: currentUser.username,
									mainExternalSite: currentUser.mainExternalSite,
									mainExternalRating: currentUser.mainExternalRating,
									aojRating: null,
									solvedacTier: null,
									solvedacRating: null,
								}}
							/>
						</p>
						<p className="text-xs leading-none text-muted-foreground">{currentUser.email}</p>
					</div>
				</DropdownMenuLabel>
				<DropdownMenuSeparator />
				<DropdownMenuItem asChild>
					<Link href={`/profile/${currentUser.username}`} className="cursor-pointer">
						<User className="mr-2 h-4 w-4" />
						프로필
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href="/submissions?me=true" className="cursor-pointer">
						<ListChecks className="mr-2 h-4 w-4" />내 제출
					</Link>
				</DropdownMenuItem>
				<DropdownMenuItem asChild>
					<Link href="/settings" className="cursor-pointer">
						<Settings className="mr-2 h-4 w-4" />
						설정
					</Link>
				</DropdownMenuItem>
				{isAdmin && (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuItem asChild>
							<Link href="/admin" className="cursor-pointer">
								<Shield className="mr-2 h-4 w-4" />
								관리자
							</Link>
						</DropdownMenuItem>
					</>
				)}
				<DropdownMenuSeparator />
				<DropdownMenuItem
					className="cursor-pointer text-destructive focus:text-destructive"
					onClick={() => signOut({ callbackUrl: "/" })}
				>
					<LogOut className="mr-2 h-4 w-4" />
					로그아웃
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
