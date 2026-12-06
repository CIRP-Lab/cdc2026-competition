/** Next links add the base path automatically. Public asset URLs need it explicitly. */
export function publicAsset(path: `/assets/${string}`) {
  return `${process.env.NEXT_PUBLIC_CDC_BASE_PATH ?? ""}${path}`;
}
