"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useRef, useState, useTransition } from "react";
import { removeMyAvatarAction, uploadMyAvatarAction } from "@/actions/avatar";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/gif,image/webp";

interface AvatarUploaderProps {
	name: string;
	avatarUrl: string | null;
	/** 가장(대리 로그인) 중이면 false. */
	canEdit: boolean;
}

export function AvatarUploader({ name, avatarUrl: initialUrl, canEdit }: AvatarUploaderProps) {
	const router = useRouter();
	const { update: updateSession } = useSession();
	const { toast } = useToast();
	const inputRef = useRef<HTMLInputElement>(null);
	const [avatarUrl, setAvatarUrl] = useState(initialUrl);
	const [isPending, startTransition] = useTransition();

	const fail = (description: string) => {
		toast({ title: "프로필 사진", description, variant: "destructive" });
	};

	const applied = async (next: string | null, message: string) => {
		setAvatarUrl(next);
		await updateSession({ avatarUrl: next });
		router.refresh();
		toast({ title: "프로필 사진", description: message });
	};

	const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		e.target.value = "";
		if (!file) return;
		if (file.size > MAX_BYTES) {
			fail("사진은 5MB 이하만 올릴 수 있습니다.");
			return;
		}
		const formData = new FormData();
		formData.append("file", file);
		startTransition(async () => {
			const result = await uploadMyAvatarAction(formData);
			if (!result.success) {
				fail(result.error);
				return;
			}
			await applied(result.avatarUrl, "프로필 사진을 바꿨습니다.");
		});
	};

	const handleRemove = () => {
		startTransition(async () => {
			const result = await removeMyAvatarAction();
			if (!result.success) {
				fail(result.error);
				return;
			}
			await applied(null, "프로필 사진을 삭제했습니다.");
		});
	};

	return (
		<div className="flex items-center gap-4 mb-5">
			<Avatar className="h-16 w-16">
				<AvatarImage src={avatarUrl ?? undefined} alt={name} />
				<AvatarFallback className="text-lg">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
			</Avatar>
			<div className="space-y-2 min-w-0">
				{canEdit ? (
					<div className="flex flex-wrap gap-2">
						<input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={handleFile} />
						<Button
							type="button"
							variant="outline"
							size="sm"
							disabled={isPending}
							onClick={() => inputRef.current?.click()}
						>
							<ImageUp className="h-4 w-4 mr-1" />
							{isPending ? "처리 중..." : "사진 변경"}
						</Button>
						{avatarUrl ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={isPending}
								onClick={handleRemove}
							>
								<Trash2 className="h-4 w-4 mr-1" />
								사진 삭제
							</Button>
						) : null}
					</div>
				) : (
					<p className="text-sm text-muted-foreground">
						대리 로그인 중에는 프로필 사진을 바꿀 수 없습니다.
					</p>
				)}
				<p className="text-xs text-muted-foreground">
					JPEG, PNG, GIF, WebP · 5MB 이하 · 정사각형으로 잘려 256×256으로 저장됩니다.
				</p>
			</div>
		</div>
	);
}
