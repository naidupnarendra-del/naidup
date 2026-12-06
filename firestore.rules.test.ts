/**
 * Stockify Firestore Rules Dirty-Dozen Verification Suite Specification
 * Documents expected PERMISSION_DENIED outcomes for adversarial payloads.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Identity spoofing on business creation', collection: 'businesses', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Ghost field shadow update on product', collection: 'businesses/{id}/products', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Negative stock injection', collection: 'businesses/{id}/products', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Cross-tenant subcollection write', collection: 'businesses/{otherId}/products', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Unverified email write', collection: 'businesses', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'ID poisoning > 128 chars', collection: 'businesses/{id}/categories', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Terminal cancelled sale mutation', collection: 'businesses/{id}/sales', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Immutable createdAt tampering', collection: 'businesses/{id}/customers', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Client timestamp spoofing', collection: 'businesses/{id}/suppliers', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Cross-user private PII read', collection: 'users/{otherId}/private/info', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Blanket list scraping without ownerId filter', collection: 'businesses', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Immutable stockMovements / auditLogs tampering', collection: 'businesses/{id}/stockMovements', expected: 'PERMISSION_DENIED' },
] as const;
