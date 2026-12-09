# GitHub Issues

Publish specs and tickets as GitHub issues in `6610685098/Smartdoc` using `gh`. Verify the target with `gh repo view --json nameWithOwner`. Link tickets to their parent spec with GitHub sub-issues and record prerequisites with native issue dependencies. Fetch tickets with `gh issue view <number> --json number,title,body,labels,comments`. Use `--body-file` for multiline bodies.

**PRs as a request surface: no.**
