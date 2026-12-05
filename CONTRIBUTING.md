# Contributing

Thanks for your interest in contributing to mcp-server-data-tools.

## Adding a new tool

1. Fork the repo and create a branch.
2. Add your tool definition to the `TOOLS` array in `src/index.js`.
3. Add the handler in the `handleTool` switch statement.
4. Update the README table with your new tool.
5. Open a pull request with a clear description of what the tool does.

## Guidelines

- Keep tools focused: one tool, one job.
- Use only Node.js built-in modules when possible.
- Handle errors gracefully and return helpful messages.
- Follow the existing code style.

## Reporting issues

Open a GitHub issue with:
- What you expected to happen
- What actually happened
- Steps to reproduce
