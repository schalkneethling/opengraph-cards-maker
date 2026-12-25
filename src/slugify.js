export function slugify(value = "") {
  return (
    String(value)
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      // The line above leaves single hyphens only, so there is at most one at each end.
      .replace(/^-|-$/g, "")
  );
}
