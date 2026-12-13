import { sumCosts } from '../shared/costs'
import type { Itinerary } from '../shared/itinerary'
import type { BudgetLevel, Profile, TripRequest } from '../shared/types'
import { getProfiles, requestPlan } from './api'
import { byId, el } from './dom'
import { announce } from './status'

// Field names in form order, so focus goes to the FIRST problem.
const FIELD_ORDER = ['destination', 'startDate', 'endDate', 'travellerIds', 'budgetLevel', 'notes']

const money = new Intl.NumberFormat('en-NZ', { style: 'currency', currency: 'NZD' })
const longDate = new Intl.DateTimeFormat('en-NZ', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC', // the date string has no time zone, so read it as UTC
})

export async function initPlan(): Promise<void> {
  byId<HTMLFormElement>('trip-form').addEventListener('submit', onSubmit)
  // The family may have changed on the other screen, so reload on return.
  window.addEventListener('hashchange', () => {
    if (location.hash === '#plan') void loadTravellers()
  })
  await loadTravellers()
}

// ---------- Travellers ----------

async function loadTravellers(): Promise<void> {
  let profiles: Profile[]
  try {
    profiles = await getProfiles()
  } catch {
    const error = byId('plan-load-error')
    error.textContent = "Couldn't load your family. Please reload the page."
    error.hidden = false
    return
  }
  byId('plan-load-error').hidden = true

  byId('plan-no-family').hidden = profiles.length > 0
  byId('trip-form').hidden = profiles.length === 0

  // Keep earlier ticks when the list is rebuilt.
  const ticked = new Set(checkedTravellerIds())
  const container = byId('trip-travellers')
  container.replaceChildren()
  for (const person of profiles) {
    const label = el('label', undefined, 'choice')
    const box = el('input')
    box.type = 'checkbox'
    box.name = 'travellerIds'
    box.value = person.id
    box.checked = ticked.has(person.id)
    label.append(box, ` ${person.name}`)
    container.append(label)
  }
}

function checkedTravellerIds(): string[] {
  return [...document.querySelectorAll<HTMLInputElement>('input[name="travellerIds"]:checked')].map(
    (box) => box.value,
  )
}

// ---------- Submitting ----------

async function onSubmit(event: SubmitEvent): Promise<void> {
  event.preventDefault()
  const form = event.currentTarget as HTMLFormElement
  clearErrors()

  const data = new FormData(form)
  const notes = String(data.get('notes') ?? '').trim()
  const trip: TripRequest = {
    destination: String(data.get('destination') ?? '').trim(),
    startDate: String(data.get('startDate') ?? ''),
    endDate: String(data.get('endDate') ?? ''),
    travellerIds: checkedTravellerIds(),
    budgetLevel: String(data.get('budgetLevel') ?? '') as BudgetLevel,
  }
  if (notes) trip.notes = notes

  const submit = byId<HTMLButtonElement>('trip-submit')
  const loading = byId('trip-loading')
  submit.disabled = true // stops a double click paying twice
  loading.hidden = false
  byId('itinerary').replaceChildren()
  announce('Planning your trip. This usually takes under a minute.')

  try {
    const result = await requestPlan(trip)
    if (result.ok) {
      renderItinerary(result.itinerary)
      announce('Your plan is ready.')
      byId('itinerary-title').focus()
    } else if (result.errors) {
      showErrors(result.errors)
    } else {
      const message = byId('trip-message')
      message.textContent = result.message ?? "Couldn't create a plan this time, please try again."
      message.hidden = false
      announce(message.textContent)
    }
  } finally {
    submit.disabled = false
    loading.hidden = true
  }
}

// The inputs an error key belongs to. Groups (checkboxes, radios) have several.
function inputsFor(key: string): HTMLInputElement[] {
  if (key === 'travellerIds' || key === 'budgetLevel') {
    return [...document.querySelectorAll<HTMLInputElement>(`input[name="${key}"]`)]
  }
  const input = document.getElementById(`trip-${key}`)
  return input ? [input as HTMLInputElement] : []
}

function showErrors(errors: Record<string, string>): void {
  let first: HTMLInputElement | undefined
  for (const key of FIELD_ORDER) {
    const message = errors[key]
    if (!message) continue
    const error = byId(`trip-${key}-error`)
    error.textContent = message
    error.hidden = false
    for (const input of inputsFor(key)) {
      input.setAttribute('aria-invalid', 'true')
      input.setAttribute('aria-describedby', error.id)
    }
    first ??= inputsFor(key)[0]
  }

  // Anything without a field of its own (such as "form") goes at the top.
  const other = Object.keys(errors).filter((key) => !FIELD_ORDER.includes(key))
  if (other.length > 0) {
    const error = byId('trip-error')
    error.textContent = other.map((key) => errors[key]).join(' ')
    error.hidden = false
  }

  announce('Please fix the highlighted details.')
  first?.focus()
}

function clearErrors(): void {
  for (const element of document.querySelectorAll('#trip-form [aria-invalid]')) {
    element.removeAttribute('aria-invalid')
    element.removeAttribute('aria-describedby')
  }
  for (const element of document.querySelectorAll<HTMLElement>('#trip-form .field-error')) {
    element.hidden = true
  }
  byId('trip-error').hidden = true
  byId('trip-message').hidden = true
}

// ---------- The itinerary ----------

function renderItinerary(itinerary: Itinerary): void {
  const { dayTotals, tripTotal } = sumCosts(itinerary)
  const container = byId('itinerary')

  const title = el('h3', itinerary.title)
  title.id = 'itinerary-title'
  title.tabIndex = -1
  container.append(
    title,
    el('p', itinerary.summary),
    el('p', 'Costs are a rough guide for the whole group, check before booking.', 'hint'),
  )

  itinerary.days.forEach((day, index) => {
    const card = el('article', undefined, 'card day')
    const heading = el('h4', formatDate(day.date))
    heading.append(el('span', ` · ${day.theme}`, 'day-theme'))
    card.append(heading)

    const list = el('ol', undefined, 'activities')
    for (const activity of day.activities) {
      const item = el('li', undefined, 'activity')
      const time = el('time', activity.time, 'activity-time')
      time.dateTime = activity.time
      const header = el('p', undefined, 'activity-header')
      header.append(time, el('strong', activity.title), el('span', formatCost(activity.estimatedCost), 'cost'))
      item.append(header, el('p', activity.description))
      if (activity.familyNotes) {
        const notes = el('p', undefined, 'family-notes')
        // A plain string passed to append() becomes text, never HTML.
        notes.append(el('strong', 'For your family: '), activity.familyNotes)
        item.append(notes)
      }
      list.append(item)
    }
    card.append(list, el('p', `Day total: ${money.format(dayTotals[index] ?? 0)}`, 'day-total'))
    container.append(card)
  })

  container.append(el('p', `Trip total: ${money.format(tripTotal)}`, 'trip-total'))

  if (itinerary.tips.length > 0) {
    container.append(el('h4', 'Tips'))
    const tips = el('ul', undefined, 'tips')
    for (const tip of itinerary.tips) tips.append(el('li', tip))
    container.append(tips)
  }
}

// "Free" in words, so it never relies on colour or a $0.00 to be noticed.
function formatCost(cost: number): string {
  return cost === 0 ? 'Free' : money.format(cost)
}

function formatDate(date: string): string {
  const time = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(time) ? date : longDate.format(time)
}
