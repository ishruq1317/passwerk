import { describe, expect, it } from 'vitest'
import { computeCompliance, type ComplianceInput } from './compliance.ts'

const today = '2026-12-06'
const required = [
  { id: 'ind', name: 'Site safety induction' },
  { id: 'fa', name: 'First aid' },
]
const base = (over: Partial<ComplianceInput> = {}): ComplianceInput => ({
  today,
  card: { status: 'active', valid_until: '2027-12-31' },
  required,
  credentials: [
    { credential_type_id: 'ind', status: 'approved', expires_on: '2027-06-01' },
    { credential_type_id: 'fa', status: 'approved', expires_on: '2028-01-01' },
  ],
  ...over,
})

describe('computeCompliance', () => {
  it('all valid → clear, no reasons', () => {
    expect(computeCompliance(base())).toEqual({ status: 'clear', reasons: [] })
  })

  it('one expiring in exactly 30 days → expiring with date and days', () => {
    const r = computeCompliance(base({
      credentials: [
        { credential_type_id: 'ind', status: 'approved', expires_on: '2027-06-01' },
        { credential_type_id: 'fa', status: 'approved', expires_on: '2027-01-05' },
      ],
    }))
    expect(r.status).toBe('expiring')
    expect(r.reasons).toEqual([{ code: 'expiring', credential: 'First aid', date: '2027-01-05', days: 30 }])
  })

  it('31 days away is still clear', () => {
    const r = computeCompliance(base({
      credentials: [
        { credential_type_id: 'ind', status: 'approved', expires_on: '2027-06-01' },
        { credential_type_id: 'fa', status: 'approved', expires_on: '2027-01-06' },
      ],
    }))
    expect(r.status).toBe('clear')
  })

  it('expires today is still valid (expiring, 0 days)', () => {
    const r = computeCompliance(base({
      credentials: [
        { credential_type_id: 'ind', status: 'approved', expires_on: '2027-06-01' },
        { credential_type_id: 'fa', status: 'approved', expires_on: today },
      ],
    }))
    expect(r).toEqual({ status: 'expiring', reasons: [{ code: 'expiring', credential: 'First aid', date: today, days: 0 }] })
  })

  it('one expired yesterday → blocked with the expiry date', () => {
    const r = computeCompliance(base({
      credentials: [
        { credential_type_id: 'ind', status: 'approved', expires_on: '2027-06-01' },
        { credential_type_id: 'fa', status: 'approved', expires_on: '2026-12-05' },
      ],
    }))
    expect(r).toEqual({ status: 'blocked', reasons: [{ code: 'expired', credential: 'First aid', date: '2026-12-05' }] })
  })

  it('one missing → blocked, missing', () => {
    const r = computeCompliance(base({
      credentials: [{ credential_type_id: 'ind', status: 'approved', expires_on: null }],
    }))
    expect(r).toEqual({ status: 'blocked', reasons: [{ code: 'missing', credential: 'First aid' }] })
  })

  it('card suspended → suspended, even when credentials are fine', () => {
    const r = computeCompliance(base({ card: { status: 'suspended', valid_until: '2027-12-31' } }))
    expect(r).toEqual({ status: 'suspended', reasons: [{ code: 'card_suspended' }] })
  })

  it('pending and rejected credentials do not count', () => {
    const r = computeCompliance(base({
      credentials: [
        { credential_type_id: 'ind', status: 'pending', expires_on: '2027-06-01' },
        { credential_type_id: 'fa', status: 'rejected', expires_on: '2028-01-01' },
      ],
    }))
    expect(r.status).toBe('blocked')
    expect(r.reasons).toEqual([
      { code: 'pending', credential: 'Site safety induction' },
      { code: 'rejected', credential: 'First aid' },
    ])
  })

  it('a renewed credential wins over the expired one', () => {
    const r = computeCompliance(base({
      credentials: [
        { credential_type_id: 'ind', status: 'approved', expires_on: '2027-06-01' },
        { credential_type_id: 'fa', status: 'approved', expires_on: '2025-01-01' },
        { credential_type_id: 'fa', status: 'approved', expires_on: '2029-01-01' },
      ],
    }))
    expect(r.status).toBe('clear')
  })

  it('expired card and no card are blocked', () => {
    expect(computeCompliance(base({ card: { status: 'active', valid_until: '2026-12-01' } })).reasons)
      .toEqual([{ code: 'card_expired', date: '2026-12-01' }])
    expect(computeCompliance(base({ card: null })).status).toBe('blocked')
  })
})
