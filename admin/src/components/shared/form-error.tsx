import type { ApiError } from "@/lib/api";

/** Why a save was refused: the message, then each field's reason. */
export function FormError({ error }: { error: ApiError | null }) {
  if (!error) return null;
  const reasons = Object.values(error.errors ?? {}).flat();

  return (
    <div role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
      {reasons.length === 0 ? (
        <p>{error.message}</p>
      ) : (
        <ul className="list-inside list-disc">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
