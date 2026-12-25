# NodeRedNodes

## Public repository privacy checks

Use a GitHub no-reply address for both author and committer. In each new clone, review the hooks, then enable them from the repository root with Git and Node.js 20 or newer available.

```sh
git config --local core.hooksPath .githooks
node scripts/privacy.cjs staged
```

If you already use custom hooks, integrate the three commands in `.githooks/` with them before changing the hooks path.

The pre-commit hook reads the complete staged versions of changed files. The message hook checks commit text. The pre-push hook checks every new commit in each outgoing range, including intermediate versions later deleted. Fetch the remote history first if the old tip is missing locally. A new branch uses the remote's tracking refs as its baseline. The read-only GitHub Actions workflow checks branch pushes and pull requests after upload.

The checks flag personal email addresses, common credential formats, private network addresses, device identifiers, local paths, private configuration, generated output and binary data. Reports give a reason and a file or commit reference, with sensitive paths redacted. Keep real deployment data outside Git. Use reserved example addresses and synthetic fixtures in tests.

Local hooks also check household names from `family-dashboard/site.local.json` or the generated `family-dashboard/dist/local/dashboard.html` when available. Put additional private words or phrases, one per line, in the local file located by `git rev-parse --git-path privacy-terms`. Keep that file in Git's private directory. CI uses generic rules only.

Run `node scripts/privacy.test.cjs` to exercise the hooks in a temporary repository with a local remote. The checks are heuristic. Review the staged diff for unrecognized personal details and secrets. Hooks can be bypassed and CI cannot retract published data.
