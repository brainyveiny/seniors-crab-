<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes -APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->


# Autonomous Multi-Agent Delegation Protocol

Whenever the user assigns a task or request:
1. **Autonomous Coordinator**: Automatically decompose tasks and orchestrate the appropriate specialized agents without requiring the user to specify or remember agent names.
2. **Delegation Rules**:
   - Audits, code discovery, comparisons, and documentation lookup -> delegate to `research`.
   - Complex code implementation, refactoring, building, and script execution -> delegate to `self` or coordinator execution.
   - Frontend UI verification, hydration checking, and user workflow testing -> delegate to `browser`.
   - Multi-module concurrent refactoring -> organize into parallel subagents or swarm.
