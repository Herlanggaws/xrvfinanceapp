"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/actions/auth";
import {
  actionError,
  actionOk,
  type ActionResult,
} from "@/lib/actions/result";
import {
  createProject,
  setProjectArchived,
  updateProject,
} from "@/lib/services/projects";

function revalidateProjectPaths() {
  revalidatePath("/dashboard/projects");
  revalidatePath("/dashboard/invoices");
  revalidatePath("/dashboard/settings");
}

export async function createProjectAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await createProject({
      code: String(formData.get("code") ?? ""),
      name: String(formData.get("name") ?? ""),
      customerId: String(formData.get("customerId") ?? "") || null,
    });
    revalidateProjectPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to create project");
  }
}

export async function updateProjectAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await updateProject({
      id: String(formData.get("id") ?? ""),
      name: String(formData.get("name") ?? ""),
      customerId: String(formData.get("customerId") ?? "") || null,
    });
    revalidateProjectPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update project");
  }
}

export async function setProjectArchivedAction(
  formData: FormData,
): Promise<ActionResult> {
  try {
    await requireUser();
    await setProjectArchived({
      id: String(formData.get("id") ?? ""),
      isArchived: String(formData.get("isArchived") ?? "") === "true",
    });
    revalidateProjectPaths();
    return actionOk();
  } catch (error) {
    return actionError(error, "Failed to update project archive status");
  }
}
