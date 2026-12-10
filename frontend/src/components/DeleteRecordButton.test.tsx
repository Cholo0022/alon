import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DeleteRecordButton } from './DeleteRecordButton'
import { apiFetch } from '../lib/http'
vi.mock('../lib/http', () => ({ apiFetch: vi.fn() }))
beforeEach(() => {
  vi.mocked(apiFetch).mockReset()
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute('open', '')
    },
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute('open')
    },
  })
})
afterEach(() => vi.restoreAllMocks())
it('defaults to Cancel and Enter never deletes the record', async () => {
  const user = userEvent.setup()
  render(<DeleteRecordButton endpoint="/api/v1/operations/customers/3" name="Cliente de prueba" />)
  await user.click(screen.getByRole('button', { name: 'Eliminar' }))
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  await user.keyboard('{Enter}')
  expect(apiFetch).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Eliminar' }))
})
it('only deletes after explicit confirmation', async () => {
  vi.mocked(apiFetch).mockResolvedValue(Response.json({ eliminado: true }))
  const user = userEvent.setup()
  const saved = vi.fn()
  render(
    <DeleteRecordButton
      endpoint="/api/v1/operations/articles/4"
      name="Artículo"
      onDeleted={saved}
    />,
  )
  await user.click(screen.getByRole('button', { name: 'Eliminar' }))
  expect(apiFetch).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Sí, eliminar definitivamente' }))
  expect(apiFetch).toHaveBeenCalledWith('/api/v1/operations/articles/4', { method: 'DELETE' })
  expect(saved).toHaveBeenCalledOnce()
})
it('explains linked records and keeps the dialog when deletion is rejected', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({ error: 'El registro tiene operaciones vinculadas.' }, { status: 409 }),
  )
  const user = userEvent.setup()
  render(<DeleteRecordButton endpoint="/api/v1/operations/suppliers/5" name="Proveedor" />)
  await user.click(screen.getByRole('button', { name: 'Eliminar' }))
  await user.click(screen.getByRole('button', { name: 'Sí, eliminar definitivamente' }))
  expect((await screen.findByRole('alert')).textContent).toBe(
    'El registro tiene operaciones vinculadas.',
  )
  expect(screen.getByRole('dialog')).toBeTruthy()
})

it('offers to deactivate a linked article and waits for a separate confirmation', async () => {
  const request = vi.mocked(apiFetch)
  request
    .mockResolvedValueOnce(Response.json({ code: 'ARTICLE_HAS_LINKS' }, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ estado: 'INACTIVO' }))
  const user = userEvent.setup()
  const saved = vi.fn()
  const endpoint = '/api/v1/operations/articles/4'
  render(
    <DeleteRecordButton endpoint={endpoint} name="Artículo" offerDeactivation onDeleted={saved} />,
  )
  await user.click(screen.getByRole('button', { name: 'Eliminar' }))
  await user.click(screen.getByRole('button', { name: 'Sí, eliminar definitivamente' }))
  const deactivate = await screen.findByRole('button', { name: 'Desactivar artículo' })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }))
  expect(request).toHaveBeenCalledTimes(1)
  await user.click(deactivate)
  expect(request).toHaveBeenLastCalledWith(endpoint + '/deactivate', { method: 'POST' })
  expect(saved).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the delete action for unrelated conflicts', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({ error: 'Volvé a intentar.' }, { status: 409 }),
  )
  const user = userEvent.setup()
  render(
    <DeleteRecordButton
      endpoint="/api/v1/operations/articles/4"
      name="Artículo"
      offerDeactivation
    />,
  )
  await user.click(screen.getByRole('button', { name: 'Eliminar' }))
  await user.click(screen.getByRole('button', { name: 'Sí, eliminar definitivamente' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Volvé a intentar.')
  expect(screen.queryByRole('button', { name: 'Desactivar artículo' })).toBeNull()
})
