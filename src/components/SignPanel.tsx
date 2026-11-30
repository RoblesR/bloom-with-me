/** Channel 2 placeholder. Replaced by the real SignSource-backed player in the sign accuracy commit. */
export function SignPanel({ text }: { text: string }) {
  return (
    <div className="notice" role="status">
      <strong>Sign clip needed</strong>
      <p className="muted">A real signer recording for "{text}" will play here.</p>
    </div>
  )
}
