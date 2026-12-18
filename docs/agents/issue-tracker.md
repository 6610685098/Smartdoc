# GitHub Issues

Publish specs and tickets as GitHub issues in `6610685098/Smartdoc` using `gh`. Verify the target with `gh repo view --json nameWithOwner`. Link tickets to their parent spec with GitHub sub-issues and record prerequisites with native issue dependencies. Fetch tickets with `gh issue view <number> --json number,title,body,labels,comments`. Use `--body-file` for multiline bodies.

For PRs into `develop`, use a standalone line such as `Closes #27` in the PR description for each Smartdoc issue to close on merge. The workflow runs for branches in this repository. For PRs into `main`, GitHub handles closing keywords directly.

**PRs as a request surface: no.**
