import { useEffect, useId, useRef, useState } from 'react'
import { apiFetch } from '../lib/http'

const linkedArticleCode = 'ARTICLE_HAS_LINKS'
import './article-picker.css'

export function DeleteRecordButton({
  endpoint,
  name,
  onDeleted,
  offerDeactivation = false,
}: {
  endpoint: string
  name: string
  onDeleted?: () => void
  offerDeactivation?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [deactivate, setDeactivate] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const title = useId()
  useEffect(() => {
    if (!open) return
    const modal = dialog.current
    const opener = trigger.current
    modal?.showModal()
    cancel.current?.focus()
    return () => {
      modal?.close()
      opener?.focus()
    }
  }, [open])
  useEffect(() => {
    if (deactivate && !busy) cancel.current?.focus()
  }, [deactivate, busy])
  async function submit() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const response = deactivate
        ? await apiFetch(endpoint + '/deactivate', { method: 'POST' })
        : await apiFetch(endpoint, {
            method: 'DELETE',
            ...(offerDeactivation ? { handledErrorCode: linkedArticleCode } : {}),
          })
      if (!response.ok) {
        const body = (await response.json()) as { error?: string; code?: string }
        if (
          !deactivate &&
          offerDeactivation &&
          response.status === 409 &&
          body.code === linkedArticleCode
        ) {
          setDeactivate(true)
          return
        }
        throw new Error(
          body.error ??
            (deactivate
              ? 'No se pudo desactivar el artículo.'
              : 'No se pudo eliminar el registro.'),
        )
      }
      setOpen(false)
      onDeleted?.()
      window.dispatchEvent(new Event('alon:refresh'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo conectar con el servidor.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        ref={trigger}
        className="secondary-button"
        type="button"
        onClick={() => {
          setError('')
          setDeactivate(false)
          setOpen(true)
        }}
      >
        Eliminar
      </button>
      {open && (
        <dialog
          ref={dialog}
          className="delete-confirmation"
          aria-labelledby={title}
          onCancel={(event) => {
            event.preventDefault()
            if (!busy) setOpen(false)
          }}
        >
          <h2 id={title}>{deactivate ? '¿Desactivar artículo?' : '¿Estás seguro de eliminar?'}</h2>
          {deactivate ? (
            <p>
              <strong>{name}</strong> tiene movimientos u otros registros vinculados. Si lo
              desactivás, conservará su historial y podrás verlo en artículos desactivados.
            </p>
          ) : (
            <>
              <p>
                Se eliminará definitivamente <strong>{name}</strong>. Esta acción no se puede
                deshacer.
              </p>
              <p>
                Si tiene operaciones vinculadas, se conservará el registro y se mostrará el motivo.
              </p>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="row-actions">
            <button
              ref={cancel}
              className="secondary-button"
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </button>
            <button
              className="primary-button"
              type="button"
              disabled={busy}
              onClick={() => void submit()}
            >
              {deactivate
                ? busy
                  ? 'Desactivando…'
                  : 'Desactivar artículo'
                : busy
                  ? 'Eliminando…'
                  : 'Sí, eliminar definitivamente'}
            </button>
          </div>
        </dialog>
      )}
    </>
  )
}
