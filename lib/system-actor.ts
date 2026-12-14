/**
 * Fallback `created_by` for system-originated writes (scripts, services without a user).
 * Legacy rows already use this UUID; never change it.
 */
export const SYSTEM_ACTOR_ID = "00000000-0000-4000-8000-6865726d6573";

/** `created_by` for actions performed through the agent API / MCP (columns are uuid, not text). */
export const CLAUDE_ACTOR_ID = "00000000-0000-4000-8000-636c61756465";
