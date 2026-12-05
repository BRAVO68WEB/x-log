"use client";

import { ProfileForm } from "@/components/ProfileForm";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { OIDCAccountsSection } from "@/components/OIDCAccountsSection";
import { McpKeysSection } from "@/components/McpKeysSection";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/hooks/useAuth";
import { PageShell } from "@/components/layout/PageShell";

export default function ProfileClient() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <PageShell variant="form">
        <div className="max-w-4xl mx-auto flex justify-center items-center min-h-[400px]">
          <LoadingSpinner size="lg" />
        </div>
      </PageShell>
    );
  }

  if (!user) {
    return (
      <PageShell variant="form">
        <div className="max-w-4xl mx-auto">
          <h1 className="type-h1 mb-8">
            Your Profile
          </h1>
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-muted-foreground">Please log in to edit your profile.</p>
            </CardContent>
          </Card>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell variant="form">
      <div className="max-w-4xl mx-auto space-y-8">
        <h1 className="type-h1">Edit Profile</h1>

        <Card>
          <CardContent className="p-6">
            <ProfileForm username={user.username} />
          </CardContent>
        </Card>

        <OIDCAccountsSection />

        <McpKeysSection />
      </div>
    </PageShell>
  );
}
