import type { AppConfig } from './types'

type EntraConfig = Pick<AppConfig, 'clientId' | 'tenant' | 'defaultClientId' | 'defaultTenant'>

/** The Entra application ID for this user: their own value, or the administrator default. */
export function effectiveClientId(config: EntraConfig): string {
  return config.clientId.trim() || (config.defaultClientId ?? '').trim()
}

/** The Entra tenant for this user: their own value, the administrator default, or "organizations". */
export function effectiveTenant(config: EntraConfig): string {
  return config.tenant.trim() || (config.defaultTenant ?? '').trim() || 'organizations'
}
