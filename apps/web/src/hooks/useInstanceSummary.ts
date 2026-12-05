"use client";

import { useQuery } from "react-query";

export interface InstanceSummary {
  instance_name: string;
  instance_description: string | null;
  instance_domain: string;
  use_profile_as_landing?: boolean;
  theme_id?: string;
  primary_profile?: { username: string } | null;
}

export function useInstanceSummary() {
  return useQuery<InstanceSummary>(
    "instanceSettings",
    async () => {
      const res = await fetch("/api/public/instance", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load settings");
      return res.json() as Promise<InstanceSummary>;
    },
    { staleTime: 5 * 60 * 1000 }
  );
}
