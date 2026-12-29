import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import chalk from "chalk";
import Table from "cli-table3";
import { ApiClient } from "./client.js";
import { loadCachedContracts, saveCachedContracts } from "./cache.js";

// --- Types (mirroring api-contract.ts) ---

interface ParamDef {
	name: string;
	type: "string" | "number" | "boolean" | "object" | "array";
	required: boolean;
	default?: unknown;
	enum?: string[];
}

interface EndpointContract {
	method: "GET" | "POST" | "PUT" | "DELETE";
	path: string;
	description: string;
	pathParams: string[];
	queryParams: ParamDef[];
	bodyParams: ParamDef[];
	isCustom: boolean;
}

// --- Output mode (set from index.ts before parsing) ---

let jsonOutputMode = false;

export function setJsonMode(value: boolean): void {
	jsonOutputMode = value;
}

// --- Contract fetching ---

let cachedContracts: EndpointContract[] | null = null;

export async function fetchContracts(client: ApiClient): Promise<EndpointContract[]> {
	if (cachedContracts) return cachedContracts;

	const disk = loadCachedContracts<EndpointContract[]>(client.baseUrl);
	if (disk) {
		cachedContracts = disk;
		return disk;
	}

	const contracts = await client.get<EndpointContract[]>("/meta/endpoints");
	cachedContracts = contracts;
	saveCachedContracts(client.baseUrl, contracts);
	return contracts;
}

// --- Dynamic command registration ---

/**
 * Convert endpoint path to CLI command name.
 * "problems" → "problems list" (GET), "problems create" (POST)
 * "problems/:id" → "problems get" (GET), "problems update" (PUT), "problems delete" (DELETE)
 * "problems/:id/testcases" → "problems testcases list" (GET), etc.
 * "contests/:id/participants/:userId" → "contests participants remove"
 */
export function endpointToCommandInfo(ep: EndpointContract): { group: string; action: string } {
	const parts = ep.path.split("/").filter((p) => !p.startsWith(":"));
	// group is the first segment, rest form the action
	const group = parts[0];
	const subParts = parts.slice(1);

	const methodAction: Record<string, string> = {
		GET: "list",
		POST: "create",
		PUT: "update",
		DELETE: "delete",
	};

	let action: string;
	if (subParts.length === 0) {
		// Top-level: problems, users, contests, etc.
		if (ep.pathParams.length > 0) {
			// problems/:id → get/update/delete
			action =
				ep.method === "GET"
					? "get"
					: ep.method === "PUT"
						? "update"
						: ep.method === "DELETE"
							? "delete"
							: "create";
		} else {
			action = methodAction[ep.method];
		}
	} else {
		// Nested: problems/:id/testcases, contests/:id/freeze, etc.
		const subAction = subParts.join("-");
		if (ep.pathParams.length > subParts.length + 1) {
			// Has sub-resource param: contests/:id/participants/:userId
			action =
				ep.method === "DELETE"
					? `${subAction}-remove`
					: ep.method === "GET"
						? `${subAction}-get`
						: `${subAction}-${methodAction[ep.method]}`;
		} else if (ep.method === "GET" && !ep.path.split("/").pop()?.startsWith(":")) {
			// Path ends with a static segment → listing of that collection.
			// (Endpoints terminating in `:something` fall through to `-get` below.)
			action = `${subAction}-list`;
		} else if (ep.method === "GET") {
			action = `${subAction}-get`;
		} else if (ep.method === "POST") {
			action = `${subAction}`;
		} else {
			action = `${subAction}-${methodAction[ep.method]}`;
		}
	}

	return { group, action };
}

function paramToFlag(p: ParamDef): string {
	const kebab = p.name.replace(/([A-Z])/g, "-$1").toLowerCase();
	return `--${kebab}`;
}

function buildApiPath(pathTemplate: string, pathArgs: Record<string, string>): string {
	let result = pathTemplate;
	for (const [key, value] of Object.entries(pathArgs)) {
		result = result.replace(`:${key}`, value);
	}
	return `/${result}`;
}

function coerceValue(value: string, type: string): unknown {
	if (type === "number") return Number(value);
	if (type === "boolean") return value === "true";
	if (type === "object" || type === "array") {
		try {
			return JSON.parse(value);
		} catch (err) {
			throw new Error(
				`Invalid JSON for ${type} field: ${err instanceof Error ? err.message : String(err)}`
			);
		}
	}
	return value;
}

type OutputMode = "auto" | "json";

function formatOutput(data: unknown, mode: OutputMode = "auto"): void {
	if (mode === "json") {
		console.log(JSON.stringify(data, null, 2));
		return;
	}

	if (Array.isArray(data)) {
		if (data.length === 0) {
			console.log(chalk.dim("(empty)"));
			return;
		}
		// Table format for arrays of objects
		if (typeof data[0] === "object" && data[0] !== null) {
			const keys = Object.keys(data[0] as Record<string, unknown>);
			const displayKeys = keys.slice(0, 8); // Limit columns
			const table = new Table({ head: displayKeys });
			for (const item of data) {
				const row = displayKeys.map((k) => {
					const v = (item as Record<string, unknown>)[k];
					if (v === null || v === undefined) return chalk.dim("-");
					if (typeof v === "boolean") return v ? chalk.green("Yes") : chalk.red("No");
					if (typeof v === "object") return JSON.stringify(v).slice(0, 30);
					return String(v).slice(0, 40);
				});
				table.push(row);
			}
			console.log(table.toString());
			return;
		}
	}

	if (typeof data === "object" && data !== null) {
		const obj = data as Record<string, unknown>;
		// Only treat the response as a list envelope when it has the canonical
		// `{ <items>: [...], total: N }` shape. Single-object responses (e.g.
		// `problems create` returns the new problem with `allowedLanguages: [...]`)
		// also contain array fields, but they aren't lists — outputting only the
		// array would hide the rest of the object (issue #20).
		if (typeof obj.total === "number") {
			const listKey = Object.keys(obj).find(
				(k) => Array.isArray(obj[k]) && k !== "testcaseResults"
			);
			if (listKey && Array.isArray(obj[listKey])) {
				formatOutput(obj[listKey], mode);
				console.log(chalk.dim(`Total: ${obj.total}`));
				return;
			}
		}
	}

	console.log(JSON.stringify(data, null, 2));
}

export async function registerAutoCommands(program: Command): Promise<void> {
	const client = new ApiClient();
	let contracts: EndpointContract[];

	try {
		contracts = await fetchContracts(client);
	} catch (error) {
		console.error(
			chalk.red("Failed to fetch API schema. Is the server running?"),
			error instanceof Error ? error.message : ""
		);
		process.exit(1);
	}

	// Group endpoints by first path segment
	const groups = new Map<string, { command: Command; endpoints: EndpointContract[] }>();

	for (const ep of contracts) {
		if (ep.isCustom) continue; // Skip custom handlers (file upload/download)
		if (ep.path === "meta/endpoints") continue; // Skip meta

		const { group, action } = endpointToCommandInfo(ep);

		if (!groups.has(group)) {
			const cmd = program.command(group).description(`${group} management`);
			groups.set(group, { command: cmd, endpoints: [] });
		}

		const g = groups.get(group)!;
		g.endpoints.push(ep);

		// Build the subcommand
		const pathParamArgs = ep.pathParams.map((p) => `<${p}>`).join(" ");
		const cmdName = pathParamArgs ? `${action} ${pathParamArgs}` : action;

		const sub = g.command
			.command(cmdName)
			.description(`[${ep.method}] ${ep.description}`);

		// Add query param options (for GET)
		for (const p of ep.queryParams) {
			const flag = paramToFlag(p);
			const desc = p.enum ? `(${p.enum.join("|")})` : `(${p.type})`;
			if (p.default !== undefined) {
				sub.option(`${flag} <value>`, `${p.name} ${desc}`, String(p.default));
			} else if (p.required) {
				sub.requiredOption(`${flag} <value>`, `${p.name} ${desc}`);
			} else {
				sub.option(`${flag} <value>`, `${p.name} ${desc}`);
			}
		}

		// --body-file is offered for any POST/PUT endpoint. When available it can
		// supply every body field (including complex object/array fields like
		// `translations`), so required fields become optional at the option level.
		const acceptsBodyFile = ep.method === "POST" || ep.method === "PUT";

		// Add body param options (for POST/PUT)
		for (const p of ep.bodyParams) {
			const flag = paramToFlag(p);
			const desc = p.enum ? `(${p.enum.join("|")})` : `(${p.type})`;
			if (p.required && !acceptsBodyFile) {
				sub.requiredOption(`${flag} <value>`, `${p.name} ${desc}`);
			} else {
				sub.option(`${flag} <value>`, `${p.name} ${desc}`);
			}
		}

		if (acceptsBodyFile) {
			sub.option("--body-file <path>", "Read body fields from JSON file");
		}

		// Action handler
		sub.action(async (...args: unknown[]) => {
			const actionClient = new ApiClient();

			// Parse args: path params come first, then options
			const pathValues: Record<string, string> = {};
			let optIdx = 0;
			for (const pp of ep.pathParams) {
				pathValues[pp] = args[optIdx] as string;
				optIdx++;
			}
			const opts = args[optIdx] as Record<string, string>;

			const apiPath = buildApiPath(ep.path, pathValues);

			try {
				let result: unknown;

				if (ep.method === "GET") {
					const queryParts: string[] = [];
					for (const p of ep.queryParams) {
						const flagName = p.name;
						const kebab = p.name.replace(/([A-Z])/g, "-$1").toLowerCase();
						const val = opts[camelize(kebab)] ?? opts[flagName];
						if (val !== undefined) {
							queryParts.push(`${p.name}=${encodeURIComponent(val)}`);
						}
					}
					const qs = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
					result = await actionClient.get(`${apiPath}${qs}`);
				} else if (ep.method === "DELETE") {
					const queryParts: string[] = [];
					for (const p of ep.queryParams) {
						const val = opts[camelize(paramToFlag(p).slice(2))];
						if (val !== undefined) {
							queryParts.push(`${p.name}=${encodeURIComponent(val)}`);
						}
					}
					const qs = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";
					result = await actionClient.delete(`${apiPath}${qs}`);
				} else {
					// POST/PUT — build body from options
					const body: Record<string, unknown> = {};

					// Load from file if specified
					if (opts.bodyFile) {
						const fileContent = fs.readFileSync(opts.bodyFile, "utf-8");
						Object.assign(body, JSON.parse(fileContent));
					}

					for (const p of ep.bodyParams) {
						const kebab = p.name.replace(/([A-Z])/g, "-$1").toLowerCase();
						const val = opts[camelize(kebab)];
						if (val !== undefined) {
							body[p.name] = coerceValue(val, p.type);
						}
					}

					result =
						ep.method === "POST"
							? await actionClient.post(apiPath, body)
							: await actionClient.put(apiPath, body);
				}

				formatOutput(result, jsonOutputMode ? "json" : "auto");
			} catch (error) {
				console.error(
					chalk.red("Error:"),
					error instanceof Error ? error.message : String(error)
				);
				process.exit(1);
			}
		});
	}

	// Add manual commands for custom endpoints (file upload/download)
	addCustomCommands(program, contracts);
}

const IMAGE_MIME: Record<string, string> = {
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".png": "image/png",
	".gif": "image/gif",
	".webp": "image/webp",
};

function mimeTypeFor(filePath: string): string {
	return IMAGE_MIME[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

/**
 * Collect local image files referenced by markdown (`![alt](src)` / `<img src>`)
 * relative to baseDir. Remote and site-absolute sources are skipped.
 */
function discoverLocalImages(markdown: string, baseDir: string): string[] {
	const found = new Set<string>();
	const consider = (raw: string) => {
		let src = raw.trim().replace(/^<|>$/g, "");
		if (!src || /^(?:[a-z][a-z0-9+.-]*:|\/\/|\/)/i.test(src)) return;
		try {
			src = decodeURIComponent(src);
		} catch {
			// keep raw
		}
		found.add(path.resolve(baseDir, src));
	};
	for (const m of markdown.matchAll(/!\[[^\]]*\]\((<[^>]*>|[^\s)]+)(?:\s+"[^"]*")?\)/g)) {
		consider(m[1]);
	}
	for (const m of markdown.matchAll(/<img\b[^>]*?\bsrc=(["'])([^"']*)\1/gi)) {
		consider(m[2]);
	}
	return [...found];
}

function addCustomCommands(program: Command, contracts: EndpointContract[]): void {
	const customEndpoints = contracts.filter((ep) => ep.isCustom);
	if (customEndpoints.length === 0) return;

	// File download
	const filesGroup = program.commands.find((c) => c.name() === "files") ??
		program.command("files").description("files management");

	filesGroup
		.command("download <storagePath>")
		.description("Download a file from storage")
		.option("-o, --output <path>", "Output file path")
		.action(async (storagePath: string, opts: { output?: string }) => {
			const client = new ApiClient();
			const buffer = await client.downloadFile(
				`/files/download?path=${encodeURIComponent(storagePath)}`
			);
			const output = opts.output || storagePath.split("/").pop() || "file";
			fs.writeFileSync(output, buffer);
			console.log(chalk.green(`Downloaded → ${output} (${buffer.length} bytes)`));
		});

	// Testcase upload
	const problemsGroup = program.commands.find((c) => c.name() === "problems") ??
		program.command("problems").description("problems management");

	problemsGroup
		.command("testcases-upload <problemId>")
		.description("Upload a testcase (input + output files)")
		.requiredOption("-i, --input <path>", "Input file")
		.requiredOption("-o, --output <path>", "Output file")
		.option("-s, --score <n>", "Score", "0")
		.option("--visible", "Make visible (default: hidden)")
		.action(async (problemId: string, opts: Record<string, string>) => {
			const client = new ApiClient();
			const formData = new FormData();
			const inputBuf = fs.readFileSync(opts.input);
			const outputBuf = fs.readFileSync(opts.output);
			formData.append("inputFile", new Blob([inputBuf]), path.basename(opts.input));
			formData.append("outputFile", new Blob([outputBuf]), path.basename(opts.output));
			formData.append("score", opts.score || "0");
			formData.append("isHidden", opts.visible ? "false" : "true");

			const result = await client.postFormData(`/problems/${problemId}/testcases`, formData);
			console.log(chalk.green("Testcase uploaded:"), JSON.stringify(result, null, 2));
		});

	problemsGroup
		.command("translations-upload <problemId> <language>")
		.description(
			"Upsert a translation with statement images in one request. Local image refs in the markdown (e.g. ![](fig.png)) are resolved relative to --content-file, uploaded, and rewritten to stored URLs"
		)
		.requiredOption("-t, --title <title>", "Statement title")
		.requiredOption("-c, --content-file <path>", "Markdown statement file")
		.option(
			"--image <paths...>",
			"Image files to attach (default: every local image referenced in the markdown)"
		)
		.option("--translator-id <n>", "Translator user id")
		.action(
			async (
				problemId: string,
				language: string,
				opts: { title: string; contentFile: string; image?: string[]; translatorId?: string }
			) => {
				const client = new ApiClient();
				const content = fs.readFileSync(opts.contentFile, "utf-8");
				const baseDir = path.dirname(path.resolve(opts.contentFile));
				const imagePaths =
					opts.image && opts.image.length > 0
						? opts.image.map((p) => path.resolve(p))
						: discoverLocalImages(content, baseDir);

				const formData = new FormData();
				formData.append("title", opts.title);
				formData.append("content", content);
				if (opts.translatorId) formData.append("translatorId", opts.translatorId);
				for (const imgPath of imagePaths) {
					if (!fs.existsSync(imgPath)) {
						console.error(chalk.red(`Image not found: ${imgPath}`));
						process.exit(1);
					}
					const buf = fs.readFileSync(imgPath);
					formData.append(
						"images",
						new Blob([buf], { type: mimeTypeFor(imgPath) }),
						path.basename(imgPath)
					);
				}

				if (imagePaths.length > 0) {
					console.log(chalk.cyan(`Attaching ${imagePaths.length} image(s):`));
					for (const p of imagePaths) console.log(chalk.dim(`  ${path.basename(p)}`));
				}

				const result = await client.postFormData<{
					images: { name: string; url: string }[];
					unreferenced: string[];
				}>(`/problems/${problemId}/translations/${language}/upload`, formData);
				console.log(chalk.green(`Translation "${language}" uploaded.`));
				for (const img of result.images ?? []) {
					console.log(chalk.dim(`  ${img.name} → ${img.url}`));
				}
				if (result.unreferenced?.length) {
					console.log(
						chalk.yellow(`Warning: not referenced in statement: ${result.unreferenced.join(", ")}`)
					);
				}
			}
		);

	problemsGroup
		.command("testcases-bulk-upload <problemId>")
		.description(
			"Bulk upload testcases. Auto-pairs files in --dir by shared stem (.in/.out or .in/.ans)"
		)
		.option("-d, --dir <path>", "Directory containing paired testcase files")
		.option(
			"--pairs <items...>",
			"Explicit pairs: INPUT:OUTPUT INPUT:OUTPUT ... (overrides --dir)"
		)
		.option("-s, --score <n>", "Default score for each testcase", "0")
		.option("--subtask-group <n>", "Subtask group for each testcase", "0")
		.option("--visible", "Make visible (default: hidden)")
		.action(
			async (
				problemId: string,
				opts: {
					dir?: string;
					pairs?: string[];
					score?: string;
					subtaskGroup?: string;
					visible?: boolean;
				}
			) => {
				const client = new ApiClient();

				const pairs: Array<{ input: string; output: string }> = [];
				if (opts.pairs && opts.pairs.length > 0) {
					for (const item of opts.pairs) {
						const [input, output] = item.split(":");
						if (!input || !output) {
							console.error(chalk.red(`Invalid pair "${item}" (expected INPUT:OUTPUT)`));
							process.exit(1);
						}
						pairs.push({ input, output });
					}
				} else if (opts.dir) {
					pairs.push(...discoverPairs(opts.dir));
					if (pairs.length === 0) {
						console.error(
							chalk.red(`No paired testcase files found in ${opts.dir} (.in/.out or .in/.ans)`)
						);
						process.exit(1);
					}
				} else {
					console.error(chalk.red("Provide either --dir <path> or --pairs INPUT:OUTPUT ..."));
					process.exit(1);
				}

				console.log(chalk.cyan(`Uploading ${pairs.length} testcase pair(s)...`));
				for (const p of pairs) {
					console.log(chalk.dim(`  ${path.basename(p.input)}  →  ${path.basename(p.output)}`));
				}

				const formData = new FormData();
				const score = opts.score ?? "0";
				const isHidden = !opts.visible;
				const subtaskGroup = Number(opts.subtaskGroup ?? "0");
				const metadata = pairs.map(() => ({ score: Number(score), isHidden, subtaskGroup }));

				for (const p of pairs) {
					const inputBuf = fs.readFileSync(p.input);
					const outputBuf = fs.readFileSync(p.output);
					formData.append("inputFiles", new Blob([inputBuf]), path.basename(p.input));
					formData.append("outputFiles", new Blob([outputBuf]), path.basename(p.output));
				}
				formData.append("metadata", JSON.stringify(metadata));

				const result = await client.postFormData<unknown[]>(
					`/problems/${problemId}/testcases/bulk`,
					formData
				);
				console.log(
					chalk.green(`Uploaded ${Array.isArray(result) ? result.length : 0} testcase(s).`)
				);
			}
		);
}

function naturalCompare(a: string, b: string): number {
	return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function discoverPairs(dir: string): Array<{ input: string; output: string }> {
	const entries = fs.readdirSync(dir);
	const byStem = new Map<string, { in?: string; out?: string; ans?: string }>();

	for (const name of entries) {
		const full = path.join(dir, name);
		if (!fs.statSync(full).isFile()) continue;
		const ext = path.extname(name).toLowerCase();
		const stem = name.slice(0, name.length - ext.length);
		if (ext !== ".in" && ext !== ".out" && ext !== ".ans") continue;
		const bucket = byStem.get(stem) ?? {};
		if (ext === ".in") bucket.in = full;
		else if (ext === ".out") bucket.out = full;
		else bucket.ans = full;
		byStem.set(stem, bucket);
	}

	const pairs: Array<{ input: string; output: string; stem: string }> = [];
	for (const [stem, b] of byStem) {
		if (!b.in) continue;
		const output = b.out ?? b.ans;
		if (!output) continue;
		pairs.push({ input: b.in, output, stem });
	}
	pairs.sort((a, b) => naturalCompare(a.stem, b.stem));
	return pairs.map(({ input, output }) => ({ input, output }));
}

/** Convert kebab-case to camelCase */
function camelize(str: string): string {
	return str.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}
