import { useState } from 'react'
import { apiFetch } from '../lib/http'

export function ActivateArticleButton({
  articleId,
  onActivated,
}: {
  articleId: number
  onActivated: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function activate() {
    setBusy(true)
    setError('')
    try {
      const response = await apiFetch(`/api/v1/operations/articles/${articleId}/activate`, {
        method: 'POST',
      })
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? 'No se pudo activar el artículo.')
      }
      onActivated()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo activar el artículo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="secondary-button" type="button" disabled={busy} onClick={activate}>
        {busy ? 'Activando…' : 'Activar'}
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  )
}
