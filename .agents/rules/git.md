# Git & Commit Rules

## Agent Commit Message Format

Unless the user explicitly requests otherwise, **all git commits authored or created by an AI agent must begin with the UTF-8 sparkles symbol (`✨`), the full model name, and the effort level from its system prompt, followed by a colon**, like this:

```text
✨<Full Model Name>, effort <Effort Level>: <Brief summary of changes>

- <Detailed change item 1>
- <Detailed change item 2>
```

### Examples:
- `✨Gemini 4 Hydrogen, effort 0.10: Fix card stack drag preview and boundary clipping`
- `✨Gemini 2.5 Pro, effort 0.50: Refactor solver algorithm and state tree traversal`
