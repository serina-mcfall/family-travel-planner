// Screen readers announce whatever appears in here, politely (after they
// finish what they're saying). One of these serves the whole page.
export function LiveRegion({ message }: { message: string }) {
  return (
    <div aria-live="polite" className="visually-hidden">
      {message}
    </div>
  )
}
