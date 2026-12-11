// Tags HEAD as v<version>, pushes main and the tag together, and creates the
// GitHub release. Does not publish to npm.
//
// Every step checks whether it is already done, so a run that failed partway
// can be run again. Pass --dry-run to run the checks and print the steps only.
import { execFileSync, execSync } from "node:child_process";

const REMOTE = "origin";
const BRANCH = "main";
const dryRun = process.argv.includes("--dry-run");



function git(...args) {
	return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
}

function succeeds(command, args) {
	try {
		execFileSync(command, args, { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}

function step(description, command, args) {
	console.log(`→ ${description}`);
	if (dryRun) {
		console.log(`  (dry run) ${command} ${args.join(" ")}`);
		return;
	}
	try {
		execFileSync(command, args, { stdio: "inherit" });
	} catch {
		fail(`"${description}" failed; fix the cause and run again (finished steps are skipped)`);
	}
}

function skip(description) {
	console.log(`✓ ${description}`);
}

function fail(message) {
	console.error(`release: ${message}`);
	process.exit(1);
}

/** Commit a tag points at on the remote, or null when the remote has no such tag. */
function remoteTagCommit(tag) {
	const refs = new Map(
		git("ls-remote", "--tags", REMOTE)
			.split("\n")
			.filter(Boolean)
			.map(line => line.split("\t").reverse()),
	);
	// Annotated tags are listed twice; the ^{} entry is the commit.
	return refs.get(`refs/tags/${tag}^{}`) ?? refs.get(`refs/tags/${tag}`) ?? null;
}



// Checks: nothing below changes anything until all of them pass.
const branch = git("branch", "--show-current");
if (branch !== BRANCH) fail(`on branch "${branch || "(detached)"}", expected "${BRANCH}"`);

const changes = git("diff", "--name-only", "HEAD");
if (changes) {
	const list = changes.split("\n").map(file => `  ${file}`).join("\n");
	console.warn(`Not in this release (uncommitted; the type-check still sees them):\n${list}\n`);
}

const { version } = JSON.parse(git("show", "HEAD:package.json"));
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version ?? ""))
	fail(`HEAD's package.json has no valid version (got ${JSON.stringify(version)})`);

const subject = git("log", "-1", "--format=%s");
if (subject !== version) fail(`HEAD's subject is "${subject}", expected "${version}"`);

if (!succeeds("gh", ["auth", "status"])) fail("gh is not signed in; run `gh auth login`");

const tag = `v${version}`;
const head = git("rev-parse", "HEAD");

git("fetch", REMOTE, BRANCH);
if (!succeeds("git", ["merge-base", "--is-ancestor", `${REMOTE}/${BRANCH}`, head]))
	fail(`${REMOTE}/${BRANCH} has commits HEAD doesn't; pull first`);

const localTag = succeeds("git", ["rev-parse", "-q", "--verify", `refs/tags/${tag}`])
	? git("rev-parse", `${tag}^{commit}`)
	: null;
if (localTag && localTag !== head) fail(`local tag ${tag} points at ${localTag}, not HEAD`);

const remoteTag = remoteTagCommit(tag);
if (remoteTag && remoteTag !== head) fail(`${REMOTE} tag ${tag} points at ${remoteTag}, not HEAD`);

console.log("→ Type-checking");
execSync("pnpm typecheck", { stdio: "inherit" });



// Steps
console.log(`\nReleasing ${tag} (${head.slice(0, 7)})${dryRun ? " — dry run" : ""}\n`);

if (localTag || remoteTag) skip(`Tag ${tag} exists`);
else step(`Creating tag ${tag}`, "git", ["tag", "-m", tag, tag, head]);

const refspecs = [`${head}:refs/heads/${BRANCH}`];
if (!remoteTag) refspecs.push(`refs/tags/${tag}`);
if (git("rev-parse", `${REMOTE}/${BRANCH}`) === head && remoteTag)
	skip(`${REMOTE}/${BRANCH} and tag ${tag} are pushed`);
else step(`Pushing ${BRANCH} and tag ${tag}`, "git", ["push", "--atomic", REMOTE, ...refspecs]);

if (succeeds("gh", ["release", "view", tag])) skip(`GitHub release ${tag} exists`);
else step(`Creating GitHub release ${tag}`, "gh", ["release", "create", tag, "--verify-tag", "--generate-notes"]);

console.log(`\n${dryRun ? "Dry run done" : `Released ${tag}`}. npm publish is a separate step.`);