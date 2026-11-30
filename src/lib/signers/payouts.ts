import type { BonusRule, FeaturedSigner, PayoutEntry } from './types'

/**
 * Record-keeping only. No payment integration. Contractor agreements, 1099s and talent
 * releases are handled with the board treasurer (see README / SIGNER_PROGRAM.md).
 */
export const RATE_MIN = 125
export const RATE_MAX = 150
export const DEFAULT_RATE = RATE_MIN

export const rateInRange = (r: number) => r >= RATE_MIN && r <= RATE_MAX

/** Twice a month: the 1st to the 15th, and the 16th to the end of the month. Returns e.g. "2026-12-A" / "2026-12-B". */
export function payPeriod(date: string): { key: string; label: string; start: string; end: string } {
  const [y, m, d] = date.split('-').map(Number)
  const last = new Date(y, m, 0).getDate()
  const mm = String(m).padStart(2, '0')
  const first = d <= 15
  return {
    key: `${y}-${mm}-${first ? 'A' : 'B'}`,
    label: `${y}-${mm}-${first ? '01' : '16'} to ${y}-${mm}-${first ? '15' : last}`,
    start: `${y}-${mm}-${first ? '01' : '16'}`,
    end: `${y}-${mm}-${first ? '15' : String(last)}`,
  }
}

export function ruleBonus(rule: BonusRule, verifiedClips: number, uses: number): number {
  if (rule.kind === 'per-verified-clip') return rule.amount * verifiedClips
  if (rule.kind === 'per-100-uses') return rule.amount * Math.floor(uses / 100)
  return 0
}

export interface PeriodSummary {
  signerId: string
  signerName: string
  period: string
  periodLabel: string
  hours: number
  base: number
  manualBonus: number
  ruleBonus: number
  total: number
}

/** Activity counts per signer per pay period, used for the bonus rule. */
export type ActivityCounts = Record<string, Record<string, { verifiedClips: number; uses: number }>>

export function summarize(entries: PayoutEntry[], signers: FeaturedSigner[], activity: ActivityCounts = {}): PeriodSummary[] {
  const groups = new Map<string, PeriodSummary>()
  for (const e of entries) {
    const signer = signers.find((s) => s.id === e.signerId)
    const p = payPeriod(e.date)
    const k = `${e.signerId}|${p.key}`
    const g = groups.get(k) ?? { signerId: e.signerId, signerName: signer?.name ?? 'Unknown', period: p.key, periodLabel: p.label, hours: 0, base: 0, manualBonus: 0, ruleBonus: 0, total: 0 }
    g.hours += e.hours
    g.base += e.hours * e.rate
    g.manualBonus += e.bonus ?? 0
    groups.set(k, g)
  }
  for (const g of groups.values()) {
    const signer = signers.find((s) => s.id === g.signerId)
    const a = activity[g.signerId]?.[g.period] ?? { verifiedClips: 0, uses: 0 }
    g.ruleBonus = signer ? ruleBonus(signer.bonusRule, a.verifiedClips, a.uses) : 0
    g.total = round2(g.base + g.manualBonus + g.ruleBonus)
    g.base = round2(g.base)
  }
  return [...groups.values()].sort((a, b) => b.period.localeCompare(a.period) || a.signerName.localeCompare(b.signerName))
}

const round2 = (n: number) => Math.round(n * 100) / 100
