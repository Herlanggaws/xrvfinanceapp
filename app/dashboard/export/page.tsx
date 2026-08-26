import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function ExportPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Export</h1>
        <p className="text-sm text-stone-500">CSV exports for accountant</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Invoices CSV</CardTitle>
          <CardDescription>
            Download all non-voided invoices as CSV
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <a href="/api/export/invoices">Download invoices.csv</a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
