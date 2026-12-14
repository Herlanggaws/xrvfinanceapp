import { CLAUDE_ACTOR_ID } from "@/lib/system-actor";
import { jsonOk, withAgentAuth } from "@/lib/agent/http";
import {
  createCustomer,
  listCustomers,
  updateCustomer,
} from "@/lib/services/customers";

export async function GET(request: Request) {
  return withAgentAuth(request, async () => {
    const customers = await listCustomers();
    return jsonOk({ customers });
  });
}

export async function POST(request: Request) {
  return withAgentAuth(request, async () => {
    const body = (await request.json()) as {
      name?: string;
      notes?: string | null;
    };
    const customer = await createCustomer({
      name: body.name ?? "",
      notes: body.notes,
    });
    return jsonOk({ customer }, 201);
  });
}

export async function PATCH(request: Request) {
  return withAgentAuth(request, async () => {
    const body = (await request.json()) as {
      id?: string;
      name?: string;
      notes?: string | null;
    };
    const customer = await updateCustomer({
      id: body.id ?? "",
      name: body.name ?? "",
      notes: body.notes,
    });
    return jsonOk({ customer, actor: CLAUDE_ACTOR_ID });
  });
}
