# GitHub Issues

Use [malacon/family-calendar](https://github.com/malacon/family-calendar/issues) for specs, tickets and triage. Publishing a spec or ticket means creating an issue. Fetching a ticket includes its description, labels and comments.

**PRs as a request surface: no.**

By default, discover issues only. GitHub shares numbers between issues and pull requests, so check the type of an explicitly named request.

## Working with the tracker

Use the GitHub integration or `gh` from the project root. Before creating issues, verify the target is `malacon/family-calendar` with the integration or `gh repo view --json nameWithOwner`. Use [the triage labels](triage-labels.md) when classifying work.

- Link child tickets to their parent as GitHub sub-issues. If unavailable, start the child's description with `Part of #<parent>`.
- Record blockers with GitHub issue dependencies. If unavailable, use `Blocked by: #<number>` in the child's description. A ticket is ready to start when all its blockers have closed.
- For issue commands, dependency queries and wayfinding maps, follow the [GitHub conventions in the setup skill](../../.agents/skills/setup-matt-pocock-skills/issue-tracker-github.md).
