import express, { type NextFunction, type Request, type Response } from 'express'
import { resolveRange } from '../domain/date-range'
import { getProducts } from './data/catalog-data'
import { getDashboardData } from './data/dashboard-data'
import { getActiveRoute } from './data/route-data'
import { addStockEntry, createProduct, updateProduct } from './actions/inventory'
import { closeRoute, dispatchRoute } from './actions/routes'
import { registerSale } from './actions/sales'

type Handler = (req: Request, res: Response) => Promise<unknown>

function single(value: unknown) {
  return typeof value === 'string' ? value : Array.isArray(value) && typeof value[0] === 'string' ? value[0] : undefined
}

/** Wraps a handler so unexpected failures return a generic 500 instead of crashing the request. */
function handle(fn: Handler) {
  return (req: Request, res: Response) => {
    fn(req, res).catch((error: unknown) => {
      console.error(`${req.method} ${req.originalUrl} failed`, error)
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'Error interno del servidor.' })
    })
  }
}

/** Sends an action result: 200 when ok, 400 with the validation message otherwise. */
function sendResult(res: Response, result: { ok: boolean }) {
  res.status(result.ok ? 200 : 400).json(result)
}

export function createApiRouter() {
  const api = express.Router()
  api.use(express.json({ limit: '100kb' }))

  api.get('/products', handle(async (_req, res) => res.json(await getProducts())))

  api.get(
    '/dashboard',
    handle(async (req, res) => {
      const range = resolveRange({ range: single(req.query['range']), from: single(req.query['from']), to: single(req.query['to']) })
      res.json({ range, data: await getDashboardData(range) })
    }),
  )

  api.get('/routes/active', handle(async (_req, res) => res.json(await getActiveRoute())))

  api.post('/sales', handle(async (req, res) => sendResult(res, await registerSale(req.body))))
  api.post('/products', handle(async (req, res) => sendResult(res, await createProduct(req.body))))
  api.put('/products/:id', handle(async (req, res) => sendResult(res, await updateProduct(Number(req.params['id']), req.body))))
  api.post('/stock-entries', handle(async (req, res) => sendResult(res, await addStockEntry(req.body))))
  api.post('/routes', handle(async (req, res) => sendResult(res, await dispatchRoute(req.body))))
  api.post('/routes/close', handle(async (req, res) => sendResult(res, await closeRoute(req.body))))

  api.use((_req, res) => res.status(404).json({ ok: false, error: 'Recurso no encontrado.' }))

  // Body-parser and other middleware errors: answer JSON without leaking stack traces.
  api.use((error: { status?: number; type?: string }, req: Request, res: Response, _next: NextFunction) => {
    if (error.type === 'entity.parse.failed') return res.status(400).json({ ok: false, error: 'Solicitud no válida.' })
    if (error.type === 'entity.too.large') return res.status(413).json({ ok: false, error: 'Solicitud demasiado grande.' })
    console.error(`${req.method} ${req.originalUrl} failed`, error)
    return res.status(500).json({ ok: false, error: 'Error interno del servidor.' })
  })
  return api
}
