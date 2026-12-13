// Puts a message in the polite live region so screen readers announce it.
// Clearing first means the same message is announced again if repeated.
export function announce(message: string): void {
  const status = document.getElementById('status')
  if (!status) return
  status.textContent = ''
  setTimeout(() => {
    status.textContent = message
  }, 50)
}
