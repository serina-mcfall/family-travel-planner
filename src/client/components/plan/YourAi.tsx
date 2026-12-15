import { useEffect, useState, type FormEvent } from 'react'
import { PROVIDER_INFO } from '../../../shared/providers'
import { PROVIDERS, type AiChoice, type Provider } from '../../../shared/types'
import { aiChoiceErrors, forgetAi, saveAi, type AiField } from '../../aiSettings'
import notes from '../notes.module.css'
import { Separator } from '../Separator'
import styles from './Plan.module.css'

const FIELD_ORDER: AiField[] = ['provider', 'model', 'apiKey']
const FIELD_IDS: Record<AiField, string> = {
  provider: 'ai-provider',
  model: 'ai-model',
  apiKey: 'ai-key',
}

// The "Your AI" note above the trip form: says whose AI will write the plan,
// and opens a small form to choose your own. The key is kept only in this
// browser (see aiSettings.ts) and is never shown except inside its box.
export function YourAi({
  canUseFamilyKey,
  ai,
  onChange,
  announce,
  problem,
}: {
  canUseFamilyKey: boolean | null // null while still checking
  ai: AiChoice | null
  onChange: (ai: AiChoice | null) => void
  announce: (message: string) => void
  problem: string // e.g. "Add your AI to start planning." after a refused plan
}) {
  const [open, setOpen] = useState(false)
  const [provider, setProvider] = useState<Provider>(ai?.provider ?? 'openai')
  const [model, setModel] = useState(ai?.model ?? PROVIDER_INFO[ai?.provider ?? 'openai'].defaultModel)
  // Once someone types their own model name, changing provider leaves it alone.
  const [modelEdited, setModelEdited] = useState(false)
  const [apiKey, setApiKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<AiField, string>>>({})
  // Focus moves after React has drawn the target (see FamilyPage for why it's state).
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const focusOn = (id: string) => setFocusRequest({ id })

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  useEffect(() => {
    const first = FIELD_ORDER.find((field) => errors[field])
    if (first) document.getElementById(FIELD_IDS[first])?.focus()
  }, [errors])

  function openForm() {
    // Start from what's saved, but never put the saved key back on screen.
    setProvider(ai?.provider ?? 'openai')
    setModel(ai?.model ?? PROVIDER_INFO[ai?.provider ?? 'openai'].defaultModel)
    setModelEdited(Boolean(ai))
    setApiKey('')
    setShowKey(false)
    setErrors({})
    setOpen(true)
    focusOn('ai-provider')
  }

  function close() {
    setOpen(false)
    setApiKey('')
    focusOn('your-ai-button')
  }

  function chooseProvider(next: Provider) {
    setProvider(next)
    if (!modelEdited) setModel(PROVIDER_INFO[next].defaultModel)
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // A blank key box keeps the key already saved, so changing only the
    // model doesn't mean pasting the key again.
    const key = apiKey === '' && ai ? ai.apiKey : apiKey
    const found = aiChoiceErrors(provider, model, key)
    setErrors(found)
    if (Object.keys(found).length > 0) return // the effect above moves focus
    const choice: AiChoice = { provider, model: model.trim(), apiKey: key }
    saveAi(choice)
    onChange(choice)
    announce('Saved your AI.')
    close()
  }

  function handleForget() {
    forgetAi()
    onChange(null)
    announce('Forgot your AI.')
    close()
  }

  if (canUseFamilyKey === null && !ai) return null // still checking

  const summary = ai ? (
    <>
      Planning with: {PROVIDER_INFO[ai.provider].name}
      <Separator />
      {ai.model}
    </>
  ) : canUseFamilyKey
      ? 'Planning with: the family Claude key'
      : 'No AI added yet.'
  const buttonLabel = ai || canUseFamilyKey ? 'Change' : 'Add your AI'

  function errorProps(field: AiField) {
    return errors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `${FIELD_IDS[field]}-error` }
      : {}
  }

  function errorText(field: AiField) {
    return errors[field] ? (
      <p id={`${FIELD_IDS[field]}-error`} className="field-error">
        {errors[field]}
      </p>
    ) : null
  }

  return (
    <section
      className={`${notes.note} ${styles.yourAi} no-print`}
      aria-labelledby="your-ai-heading"
    >
      <h3 id="your-ai-heading" className={notes.handHeading}>
        Your AI
      </h3>

      {!open && (
        <div className={styles.yourAiRow}>
          <p className={styles.yourAiSummary}>{summary}</p>
          <button type="button" id="your-ai-button" onClick={openForm}>
            {buttonLabel}
          </button>
        </div>
      )}
      {!open && problem && <p className="field-error">{problem}</p>}

      {open && (
        <form className={styles.aiForm} onSubmit={handleSave} noValidate>
          <div className={styles.field}>
            <label htmlFor="ai-provider">Provider</label>
            <select
              id="ai-provider"
              className={styles.select}
              value={provider}
              onChange={(event) => chooseProvider(event.target.value as Provider)}
              {...errorProps('provider')}
            >
              {PROVIDERS.map((name) => (
                <option key={name} value={name}>
                  {PROVIDER_INFO[name].name}
                </option>
              ))}
            </select>
            {errorText('provider')}
          </div>

          <div className={styles.field}>
            <label htmlFor="ai-model">Model</label>
            <input
              id="ai-model"
              value={model}
              onChange={(event) => {
                setModel(event.target.value)
                setModelEdited(true)
              }}
              autoComplete="off"
              spellCheck={false}
              {...errorProps('model')}
            />
            {errorText('model')}
          </div>

          <div className={styles.field}>
            <label htmlFor="ai-key">API key</label>
            <div className={styles.keyRow}>
              <input
                id="ai-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                {...errorProps('apiKey')}
              />
              <button
                type="button"
                aria-pressed={showKey}
                aria-controls="ai-key"
                onClick={() => setShowKey((shown) => !shown)}
              >
                Show key
              </button>
            </div>
            {errorText('apiKey')}
            <p className={styles.keyHint}>
              {ai && 'Leave this blank to keep your saved key. '}
              Your key stays in this browser on this device. The app never stores it.
            </p>
          </div>

          <div className={styles.aiButtons}>
            <button type="submit" className="button-primary">
              Save in this browser
            </button>
            <button type="button" onClick={close}>
              Cancel
            </button>
            {ai && (
              <button type="button" className="button-quiet-danger" onClick={handleForget}>
                Forget my AI
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  )
}
