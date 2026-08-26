import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-100 px-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>XERV Finance</CardTitle>
          <CardDescription>
            Finance system for PT Elang Senang Sejahtera
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-3">
          <Button asChild>
            <Link href="/login">Sign in</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/api/health">Health check</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
