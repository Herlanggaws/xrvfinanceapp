"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import { createUser } from "@/lib/services/users";

function revalidateUserPaths() {
  revalidatePath("/dashboard/settings/users");
  revalidatePath("/dashboard/settings");
}

export async function createUserAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await createUser({
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
    revalidateUserPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Gagal menambah user");
  }
}
