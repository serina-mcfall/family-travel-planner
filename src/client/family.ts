import type { Profile } from '../shared/types'
import { getProfiles, saveProfiles } from './api'
import { announce } from './status'

// Finds an element the page is guaranteed to have, or fails loudly.
function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id)
  if (!element) throw new Error(`Missing #${id} in index.html`)
  return element as T
}

const OPTIONAL_FIELDS = ['dietary', 'access', 'interests'] as const

let profiles: Profile[] = []
let editingId: string | null = null

export async function initFamily(): Promise<void> {
  byId<HTMLFormElement>('profile-form').addEventListener('submit', onSubmit)
  byId('profile-cancel').addEventListener('click', () => {
    const id = editingId
    resetForm()
    if (id) focusPersonButton(id, 'edit')
  })
  setUpDeleteDialog()

  try {
    profiles = await getProfiles()
    renderList()
  } catch {
    showMessage("Couldn't load your family. Please reload the page.")
  }
}

// ---------- The list ----------

function renderList(): void {
  const list = byId<HTMLUListElement>('family-list')
  list.replaceChildren()
  byId('family-empty').hidden = profiles.length > 0

  for (const person of profiles) {
    const item = document.createElement('li')
    item.className = 'person card'

    const name = document.createElement('p')
    name.className = 'person-name'
    name.textContent = person.name // textContent, never innerHTML
    const year = document.createElement('span')
    year.className = 'person-year'
    year.textContent = ` · born ${person.birthYear}`
    name.append(year)
    item.append(name)

    const details = OPTIONAL_FIELDS.filter((field) => person[field])
    if (details.length > 0) {
      const dl = document.createElement('dl')
      for (const field of details) {
        const term = document.createElement('dt')
        term.textContent = FIELD_LABELS[field]
        const value = document.createElement('dd')
        value.textContent = person[field] ?? ''
        dl.append(term, value)
      }
      item.append(dl)
    }

    const actions = document.createElement('div')
    actions.className = 'actions'
    actions.append(
      personButton('Edit', person, 'edit', () => startEditing(person)),
      personButton('Delete', person, 'delete', (button) => askToDelete(person, button)),
    )
    item.append(actions)
    list.append(item)
  }
}

const FIELD_LABELS = { dietary: 'Dietary', access: 'Access', interests: 'Interests' }

// A button whose accessible name includes the person, e.g. "Edit Grandma Jo".
function personButton(
  label: string,
  person: Profile,
  kind: 'edit' | 'delete',
  onClick: (button: HTMLButtonElement) => void,
): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.personId = person.id
  button.dataset.kind = kind
  if (kind === 'delete') button.className = 'danger-quiet'
  button.append(label)
  const hidden = document.createElement('span')
  hidden.className = 'visually-hidden'
  hidden.textContent = ` ${person.name}`
  button.append(hidden)
  button.addEventListener('click', () => onClick(button))
  return button
}

function focusPersonButton(id: string, kind: 'edit' | 'delete'): void {
  document
    .querySelector<HTMLButtonElement>(`button[data-person-id="${CSS.escape(id)}"][data-kind="${kind}"]`)
    ?.focus()
}

// ---------- Add and edit ----------

function startEditing(person: Profile): void {
  editingId = person.id
  clearErrors()
  field('name').value = person.name
  field('birthYear').value = String(person.birthYear)
  for (const name of OPTIONAL_FIELDS) field(name).value = person[name] ?? ''
  byId('profile-form-heading').textContent = `Edit ${person.name}`
  byId('profile-submit').textContent = 'Save changes'
  byId('profile-cancel').hidden = false
  field('name').focus()
}

function resetForm(): void {
  editingId = null
  byId<HTMLFormElement>('profile-form').reset()
  clearErrors()
  byId('profile-form-heading').textContent = 'Add a person'
  byId('profile-submit').textContent = 'Add person'
  byId('profile-cancel').hidden = true
}

async function onSubmit(event: SubmitEvent): Promise<void> {
  event.preventDefault()
  clearErrors()

  const name = field('name').value.trim()
  const birthYear = Number(field('birthYear').value.trim())
  const thisYear = new Date().getFullYear()

  // Check here first so messages appear beside the right field.
  // The Worker checks again, because the page can't be trusted.
  const errors: Partial<Record<'name' | 'birthYear', string>> = {}
  if (name === '') errors.name = 'Please enter a name.'
  if (!Number.isInteger(birthYear) || birthYear < 1900 || birthYear > thisYear) {
    errors.birthYear = `Please enter a year between 1900 and ${thisYear}, like 1985.`
  }
  if (errors.name || errors.birthYear) {
    if (errors.name) showFieldError('name', errors.name)
    if (errors.birthYear) showFieldError('birthYear', errors.birthYear)
    field(errors.name ? 'name' : 'birthYear').focus()
    return
  }

  const person: Profile = {
    id: editingId ?? `p_${crypto.randomUUID().slice(0, 8)}`,
    name,
    birthYear,
  }
  for (const key of OPTIONAL_FIELDS) {
    const value = field(key).value.trim()
    if (value) person[key] = value
  }

  const wasEditing = editingId !== null
  const next = wasEditing
    ? profiles.map((p) => (p.id === person.id ? person : p))
    : [...profiles, person]

  const submit = byId<HTMLButtonElement>('profile-submit')
  submit.disabled = true
  try {
    const result = await saveProfiles(next)
    if (!result.ok) {
      showFormError(result.errors.profiles ?? "Couldn't save. Please check the details.")
      return
    }
    profiles = result.profiles
    resetForm()
    renderList()
    announce(`Saved ${person.name}.`)
    // After an edit, return to that person; after an add, stay ready for the next.
    if (wasEditing) focusPersonButton(person.id, 'edit')
    else field('name').focus()
  } catch {
    showFormError("Couldn't save. Please try again.")
  } finally {
    submit.disabled = false
  }
}

function field(name: string): HTMLInputElement {
  return byId<HTMLInputElement>(`profile-${name}`)
}

// Shows a message under a field and links it, so screen readers read both.
function showFieldError(name: 'name' | 'birthYear', message: string): void {
  const input = field(name)
  const error = byId(`profile-${name}-error`)
  error.textContent = message
  error.hidden = false
  input.setAttribute('aria-invalid', 'true')
  input.setAttribute('aria-describedby', error.id)
}

function showFormError(message: string): void {
  const error = byId('profile-error')
  error.textContent = message
  error.hidden = false
  announce(message)
}

function clearErrors(): void {
  for (const name of ['name', 'birthYear'] as const) {
    const input = field(name)
    input.removeAttribute('aria-invalid')
    input.removeAttribute('aria-describedby')
    byId(`profile-${name}-error`).hidden = true
  }
  byId('profile-error').hidden = true
}

// ---------- Delete ----------

let pendingDelete: { person: Profile; trigger: HTMLButtonElement } | null = null
let deleteConfirmed = false

function setUpDeleteDialog(): void {
  const dialog = byId<HTMLDialogElement>('delete-dialog')
  byId('delete-cancel').addEventListener('click', () => dialog.close())
  byId('delete-confirm').addEventListener('click', () => {
    deleteConfirmed = true
    dialog.close()
    void confirmDelete()
  })
  // Runs for Cancel, Escape and Delete alike.
  dialog.addEventListener('close', () => {
    if (!deleteConfirmed && pendingDelete) pendingDelete.trigger.focus()
  })
}

function askToDelete(person: Profile, trigger: HTMLButtonElement): void {
  pendingDelete = { person, trigger }
  deleteConfirmed = false
  byId('delete-dialog-text').textContent = `Delete ${person.name}? This can't be undone.`
  byId<HTMLDialogElement>('delete-dialog').showModal()
}

async function confirmDelete(): Promise<void> {
  if (!pendingDelete) return
  const { person, trigger } = pendingDelete
  pendingDelete = null

  try {
    const result = await saveProfiles(profiles.filter((p) => p.id !== person.id))
    if (!result.ok) throw new Error('rejected')
    profiles = result.profiles
    if (editingId === person.id) resetForm()
    renderList()
    hideMessage()
    announce(`Deleted ${person.name}.`)
    byId('family-heading').focus()
  } catch {
    showMessage(`Couldn't delete ${person.name}. Please try again.`)
    trigger.focus()
  }
}

// ---------- Screen-level message ----------

function showMessage(text: string): void {
  const message = byId('family-message')
  message.textContent = text
  message.classList.add('error')
  message.hidden = false
  announce(text)
}

function hideMessage(): void {
  byId('family-message').hidden = true
}
