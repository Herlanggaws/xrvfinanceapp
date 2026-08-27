import { Suspense } from "react";
import { listCustomers } from "@/lib/services/customers";
import { listProjects } from "@/lib/services/projects";
import { AddProjectDialog } from "@/components/add-project-dialog";
import { EditProjectDialog } from "@/components/edit-project-dialog";
import { ProjectsFilters } from "@/components/projects-filters";
import { ToggleProjectArchivedButton } from "@/components/toggle-project-archived-button";
import { ListPagination } from "@/components/list-pagination";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FilterSkeleton } from "@/components/ui/skeleton";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstParam(value: string | string[] | undefined) {
  if (Array.isArray(value)) return value[0];
  return value;
}

function parsePositiveInt(value: string | undefined) {
  if (!value) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
}

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const q = firstParam(params.q)?.trim() || undefined;
  const includeArchived = firstParam(params.archived) === "1";
  const page = parsePositiveInt(firstParam(params.page)) ?? 1;

  const [result, customersResult] = await Promise.all([
    listProjects({ q, includeArchived, page, pageSize: 25 }),
    listCustomers({ pageSize: 200 }),
  ]);

  const { items, total, pageSize } = result;
  const customerOptions = customersResult.items.map((c) => ({
    id: c.id,
    name: c.name,
  }));
  const hasActiveFilters = Boolean(q || includeArchived);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="text-sm text-stone-500">
            Project master used on invoices and journals
          </p>
        </div>
        <AddProjectDialog customers={customerOptions} />
      </div>

      <Suspense fallback={<FilterSkeleton />}>
        <ProjectsFilters />
      </Suspense>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
          <CardTitle>All projects</CardTitle>
          {total > 0 ? (
            <span className="text-sm font-normal text-stone-500">
              {total} total
            </span>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-4">
          {items.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[200px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((project) => (
                  <TableRow key={project.id}>
                    <TableCell className="font-medium">{project.code}</TableCell>
                    <TableCell>{project.name}</TableCell>
                    <TableCell className="text-stone-600">
                      {project.customerName || "—"}
                    </TableCell>
                    <TableCell>
                      {project.isArchived ? (
                        <Badge variant="warning">Archived</Badge>
                      ) : (
                        <Badge variant="success">Active</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <EditProjectDialog
                          project={project}
                          customers={customerOptions}
                        />
                        <ToggleProjectArchivedButton
                          projectId={project.id}
                          projectCode={project.code}
                          isArchived={project.isArchived}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <EmptyState
              title={
                hasActiveFilters
                  ? "No projects match these filters."
                  : "No projects yet."
              }
              description={
                hasActiveFilters
                  ? "Try a different search or include archived."
                  : "Projects are also created automatically from invoice project codes."
              }
            />
          )}
          <Suspense fallback={null}>
            <ListPagination page={result.page} pageSize={pageSize} total={total} />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  );
}
