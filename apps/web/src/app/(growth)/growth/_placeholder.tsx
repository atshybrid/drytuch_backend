export default function GrowthPlaceholder({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50 p-8 text-center">
      <h1 className="text-lg font-semibold text-stone-900">{title}</h1>
      {description ? <p className="mt-2 text-sm text-stone-500">{description}</p> : null}
      <p className="mt-4 text-xs text-stone-400">Coming soon</p>
    </div>
  );
}
