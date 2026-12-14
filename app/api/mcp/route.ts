import { createMcpHandler } from "mcp-handler";
import { requireAgentAuth } from "@/lib/agent/auth";
import { registerReadTools } from "@/lib/mcp/read-tools";
import { registerWriteTools } from "@/lib/mcp/write-tools";

const mcpHandler = createMcpHandler(
  (server) => {
    registerReadTools(server);
    registerWriteTools(server);
  },
  {
    serverInfo: {
      name: "xerv-finance",
      version: "2.0.0",
    },
  },
);

async function handler(request: Request) {
  const denied = requireAgentAuth(request);
  if (denied) return denied;

  return mcpHandler(request);
}

export { handler as GET, handler as POST, handler as DELETE };
