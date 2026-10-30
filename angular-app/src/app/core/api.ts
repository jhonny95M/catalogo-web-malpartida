import { httpResource } from '@angular/common/http'
import type { Product } from '../../domain/products'

/**
 * Catalog products from the Express API. Relative URLs also work during SSR: Angular resolves
 * them against the incoming request origin, and the response is reused on hydration.
 * Must be called in an injection context (component field initializer).
 */
export function productsResource() {
  return httpResource<Product[]>(() => '/api/products', { defaultValue: [] })
}
