import { Doodle } from './Doodle'

// Opens the browser's own print window, where people can print on paper
// or choose "Save as PDF". The print stylesheet in global.css decides
// what appears on the page.
export function PrintButton() {
  return (
    <button type="button" className="print-button no-print" onClick={() => window.print()}>
      <Doodle name="printer" size={18} />
      Print this plan
    </button>
  )
}
