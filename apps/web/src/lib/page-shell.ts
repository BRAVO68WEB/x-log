export const pageShellVariants = {
  feed: "mx-auto w-full min-w-0 max-w-7xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8",
  profile: "mx-auto w-full min-w-0 max-w-6xl px-4 py-8 sm:px-6",
  read: "mx-auto w-full min-w-0 max-w-6xl px-4 py-8",
  write: "mx-auto w-full min-w-0 max-w-7xl px-3 py-4 sm:px-6 sm:py-8",
  list: "mx-auto w-full min-w-0 max-w-3xl px-4 py-8",
  form: "mx-auto w-full min-w-0 max-w-4xl px-4 py-8",
  admin: "mx-auto w-full min-w-0 max-w-7xl px-4 py-8",
} as const;

export type PageShellVariant = keyof typeof pageShellVariants;

export function pageShellClass(variant: PageShellVariant): string {
  return pageShellVariants[variant];
}
