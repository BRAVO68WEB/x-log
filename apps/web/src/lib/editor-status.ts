export function editorStatusLabel(
  input: { saving: boolean; savedAt: Date | null; published: boolean },
  formatTime: (date: Date) => string = (date) =>
    date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
): string {
  if (input.saving) return "Saving";
  if (input.savedAt) return `Saved ${formatTime(input.savedAt)}`;
  return input.published ? "Published" : "Unpublished";
}
