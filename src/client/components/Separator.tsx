// A " · " between two pieces of text, as seen on screen. Screen readers hear
// a comma (a natural pause) instead of "middle dot".
export function Separator() {
  return (
    <>
      <span aria-hidden="true"> · </span>
      <span className="visually-hidden">, </span>
    </>
  )
}
