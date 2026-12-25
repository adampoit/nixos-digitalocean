#!/usr/bin/env node --experimental-strip-types

import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const imagePaths = ['flake.nix', 'modules'];

function git(...args: string[]) {
	return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function latestTag(to: string) {
	try {
		return git('describe', '--tags', '--abbrev=0', '--match', 'v*', to);
	} catch {
		return undefined;
	}
}

function nixpkgsVersion(revision: string) {
	const lock = JSON.parse(git('show', `${revision}:flake.lock`));
	const { locked, original } = lock.nodes[lock.nodes.root.inputs.nixpkgs];
	const date = new Date(locked.lastModified * 1000).toISOString().slice(0, 10);
	return { rev: locked.rev as string, label: `${original.ref} ${locked.rev.slice(0, 12)} (${date})` };
}

const { values } = parseArgs({
	options: {
		from: { type: 'string', short: 'f' },
		to: { type: 'string', short: 't', default: 'HEAD' },
		help: { type: 'boolean', short: 'h', default: false },
	},
});

if (values.help) {
	console.log(`Usage: npm run --silent changelog -- [options]

Prints release notes for changes that affect the image.

Options:
  -f, --from <ref>  Starting ref (default: latest tag before --to, if any)
  -t, --to <ref>    Ending ref (default: HEAD)
  -h, --help        Show this help message`);
	process.exit(0);
}

const to = values.to;
const from = values.from ?? latestTag(to);
const entries: string[] = [];

const current = nixpkgsVersion(to);
const previous = from ? nixpkgsVersion(from) : undefined;
if (!previous) {
	entries.push(`- nixpkgs: ${current.label}`);
} else if (previous.rev !== current.rev) {
	entries.push(`- Updated nixpkgs from ${previous.label} to ${current.label}`);
}

const commits = git('log', '--format=- %s (%h)', from ? `${from}..${to}` : to, '--', ...imagePaths);
if (commits) entries.push(commits);

console.log(`## Changes\n\n${entries.join('\n') || 'No notable changes.'}`);
