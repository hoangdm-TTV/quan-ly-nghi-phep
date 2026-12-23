export default function Feedback({ state }: { state: { success?: string; error?: string } }) {
  if (state.error)
    return (
      <p role="alert" className="mt-2 text-xs text-rose-700">
        {state.error}
      </p>
    );
  if (state.success)
    return (
      <p role="status" className="mt-2 text-xs text-emerald-700">
        {state.success}
      </p>
    );
  return null;
}
