import { AuthGuard } from "@/components/AuthGuard";
import type { Metadata } from "next";
import AnalyticsDashboard from "./AnalyticsDashboard";
import { PageShell } from "@/components/layout/PageShell";

export const metadata: Metadata = {
  title: "Analytics — x-log",
  description: "First-party page view analytics",
};

export default function AnalyticsPage() {
  return (
    <AuthGuard>
      <PageShell variant="admin">
        <div className="max-w-7xl mx-auto">
          <AnalyticsDashboard />
        </div>
      </PageShell>
    </AuthGuard>
  );
}
