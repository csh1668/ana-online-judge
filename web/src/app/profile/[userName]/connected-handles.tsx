import { UserNameDisplay } from "@/components/user-name-display";
import type { ExternalSite } from "@/db/schema";
import { profileUrlFor } from "@/lib/external-sites/styles";

const SITE_LABELS: Record<ExternalSite, string> = {
	codeforces: "Codeforces",
	atcoder: "AtCoder",
};

type ConnectedHandle = {
	provider: ExternalSite;
	handle: string;
	rating: number | null;
};

type SolvedacHandle = {
	handle: string;
	tier: number | null;
	rating: number | null;
};

export function ConnectedHandlesCard({
	handles,
	solvedac,
}: {
	handles: ConnectedHandle[];
	solvedac: SolvedacHandle | null;
}) {
	if (handles.length === 0 && solvedac === null) return null;
	return (
		<div className="space-y-1">
			<ul className="space-y-1">
				{solvedac !== null && (
					<li className="flex items-center gap-2 text-sm">
						<span className="text-muted-foreground">solved.ac:</span>
						<a
							href={`https://solved.ac/profile/${encodeURIComponent(solvedac.handle)}`}
							target="_blank"
							rel="noopener noreferrer"
							className="hover:underline"
						>
							<UserNameDisplay
								user={{
									name: solvedac.handle,
									username: solvedac.handle,
									mainExternalSite: null,
									mainExternalRating: null,
									aojRating: null,
									solvedacTier: solvedac.tier,
									solvedacRating: solvedac.rating,
								}}
							/>
						</a>
					</li>
				)}
				{handles.map((h) => (
					<li key={h.provider} className="flex items-center gap-2 text-sm">
						<span className="text-muted-foreground">{SITE_LABELS[h.provider]}:</span>
						<a
							href={profileUrlFor(h.provider, h.handle)}
							target="_blank"
							rel="noopener noreferrer"
							className="hover:underline"
						>
							<UserNameDisplay
								user={{
									name: h.handle,
									username: h.handle,
									mainExternalSite: h.provider,
									mainExternalRating: h.rating,
									aojRating: null,
									solvedacTier: null,
									solvedacRating: null,
								}}
							/>
						</a>
					</li>
				))}
			</ul>
		</div>
	);
}
