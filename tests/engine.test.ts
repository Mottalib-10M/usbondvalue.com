/** Savings bond engine: the worked examples of 31 CFR parts 351 and 359, and the rules at their edges. */
import { describe, expect, it } from 'vitest';
import { bondValue, composite, iRateAt, unitValue, value100, eeOriginalMaturity, LAST_ANNOUNCED, frozenValue } from '../src/lib/engine/bonds';
import { ym, cents } from '../src/lib/engine/ym';

describe('31 CFR 359, Series I', () => {
  it('§ 359.14: fixed 2.00 % and inflation 0.28 % give a composite of 2.57 %', () => {
    expect(composite(0.02, 0.0028)).toBe(0.0257);
  });
  it('TreasuryDirect: fixed 0.90 % and inflation 1.67 % give 4.26 % (May to October 2026)', () => {
    expect(composite(0.009, 0.0167)).toBe(0.0426);
    expect(iRateAt(ym('2026-05'), ym('2026-10'))).toBe(0.0426);
  });
  it('§ 359.12: deflation cannot push the composite below zero (May 2015, inflation −0.80 %)', () => {
    expect(composite(0, -0.008)).toBe(0);
    expect(iRateAt(ym('2015-06'), ym('2015-06'))).toBe(0); // fixed 0.00 %, first period uses May 2015
  });
  it('appendix A: $34.59 electronic I bond issued May 2001, redeemed December 2001 is worth $35.27', () => {
    const r = value100('I', ym('2001-05'), ym('2001-12'), 'paper');
    expect(r.v100).toBe(101.96);
    expect(bondValue('I', ym('2001-05'), ym('2001-12'), 'electronic', 34.59).value).toBe(35.27);
  });
  it('§ 359.19: a $25 unit at 2.57 % is worth $25.32 after six months', () => {
    expect(cents(25 * (1 + 0.0257 / 2))).toBe(25.32);
  });
  it('§ 359.7: before five years the last three months are lost, never below the price', () => {
    const issue = ym('2024-01');
    const at18 = unitValue('I', issue, issue + 18);
    expect(at18.penalty).toBe(true);
    expect(unitValue('I', issue, issue + 15).penalty).toBe(true);
    expect(unitValue('I', issue, issue + 60).penalty).toBe(false);
    expect(unitValue('I', issue, issue + 11).cashable).toBe(false);
    expect(unitValue('I', issue, issue + 12).cashable).toBe(true);
  });
  it('interest stops at 30 years: a September 1998 I bond is frozen from September 2028', () => {
    const issue = ym('1998-09');
    expect(unitValue('I', issue, issue + 360).stopped).toBe(true);
  });
});

describe('31 CFR 351, Series EE', () => {
  it('§ 351.16: a $12.50 unit at 3.25 % is worth $12.70 after six months', () => {
    expect(cents(12.5 * (1 + 0.0325 / 2))).toBe(12.7);
  });
  it('original maturity: 17 years to May 2003, 20 years from June 2003', () => {
    expect(eeOriginalMaturity(ym('2003-05'))).toBe(204);
    expect(eeOriginalMaturity(ym('2003-06'))).toBe(240);
    expect(eeOriginalMaturity(ym('2010-01'))).toBe(240);
  });
  it('the doubling: a paper $100 EE bond of May 2005 (3.50 %) is worth at least $100 at 20 years', () => {
    const r = value100('EE', ym('2005-05'), ym('2025-05'), 'paper');
    expect(r.v100).toBeGreaterThanOrEqual(100);
  });
  it('naive test 2026-12-21: a $500 paper EE of May 2005 cost $250 (half of face) and is worth $528.40 on Dec 1, 2026', () => {
    const r = bondValue('EE', ym('2005-05'), ym('2026-12'), 'paper', 500);
    expect([r.price, r.rate, bondValue('EE', ym('2005-05'), ym('2025-05'), 'paper', 500).value, r.value]).toEqual([250, 0.035, 500, 528.4]);
  });
  it('a 0.10 % EE bond of 2015 jumps to twice its price at 20 years (2035), not before', () => {
    const issue = ym('2015-06');
    const before = bondValue('EE', issue, issue + 239, 'electronic', 1000, 0.001);
    const after = bondValue('EE', issue, issue + 240, 'electronic', 1000, 0.001);
    expect(before.value!).toBeLessThan(1100);
    expect(after.value).toBe(2000);
  });
  it('electronic EE bonds are sold at face: $1,000 bought in May 2026 at 2.40 %', () => {
    const r = bondValue('EE', ym('2026-05'), ym('2027-05'), 'electronic', 1000);
    expect(r.price).toBe(1000);
    expect(r.value).toBeGreaterThan(1000);
    expect(r.penalty).toBe(true);
  });
  it('paper EE bonds were sold at half their face value', () => {
    expect(bondValue('EE', ym('2008-01'), ym('2026-10'), 'paper', 100).price).toBe(50);
  });
  it('old paper bonds are frozen at their final value from the last Treasury table', () => {
    expect(frozenValue('E', ym('1975-06'))).toBeGreaterThan(100);
    expect(frozenValue('EE', ym('1985-01'))).toBeGreaterThan(100);
  });
  it('rates are announced through the window that starts in November 2026', () => {
    expect(LAST_ANNOUNCED).toBe(ym('2026-11'));
  });
});

describe('Education exclusion, 2027 range (Rev. Proc. 2026-35 sec. 3.19)', () => {
  it('phases out between $157,600 and $187,600 on a joint return', async () => {
    const { eduExclusion } = await import('../src/lib/tool-specs');
    expect(eduExclusion(9000, 3000, 9000, 157600, 'joint', '2027').phase).toBe(0);
    expect(eduExclusion(9000, 3000, 9000, 172600, 'joint', '2027').phase).toBe(0.5);
    expect(eduExclusion(9000, 3000, 9000, 187600, 'joint', '2027').excluded).toBe(0);
    expect(eduExclusion(9000, 3000, 9000, 172600, 'joint', '2026').phase).toBeGreaterThan(0.5);
  });
});

describe('federal brackets 2027 (Rev. Proc. 2026-35)', () => {
  it('matches the base amounts printed in the tables and keeps 2026 unchanged', async () => {
    const { federalTax, federalMarginal } = await import('../src/lib/engine/tax');
    expect(federalTax(52025, 'single', 2027)).toBeCloseTo(5987, 2);
    expect(federalTax(104050, 'joint', 2027)).toBeCloseTo(11974, 2);
    expect(federalTax(69650, 'head', 2027)).toBeCloseTo(7993, 2);
    expect(federalTax(661375, 'single', 2027)).toBeCloseTo(199237.75, 2);
    expect(federalTax(100000, 'single', 2027)).toBeCloseTo(16541.5, 2); // 5,987 + 22% × 47,975
    expect(federalTax(100000, 'single')).toBeCloseTo(16712, 2); // 2026: 1,240 + 4,560 + 22% × 49,600
    expect(federalMarginal(52000, 'single', 2027)).toBe(0.12);
    expect(federalMarginal(52000, 'single')).toBe(0.22);
  });
});

/* Tester cases of 2026-12-20: the last month before five years, and the edges at 12, 60, 240 and 360 months. */
import { bondReport, getTool } from '../src/lib/tool-specs';
describe('edges of a bond life (tester cases of 2026-12-20)', () => {
  const R = (sr: 'I' | 'EE', issue: string, at: string, fm: 'paper' | 'electronic' = 'electronic', amt = 1000) => bondReport(sr, ym(issue), ym(at), fm, amt);
  const add = (m: string, k: number) => { const n = ym(m) + k; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`; };
  it('I bond of January 2022 on December 1, 2026: $1,233.20 for $1,000 with $10.40 already taken off; twice that for $2,000', () => {
    const a = R('I', '2022-01', '2026-12'), b = R('I', '2022-01', '2026-12', 'electronic', 2000);
    expect([a.value, a.penaltyCost, a.penalty]).toEqual([1233.2, 10.4, true]);
    expect([b.value, b.penaltyCost]).toEqual([2466.4, 20.8]);
  });
  it('month 59 to month 60: the penalty ends and the value steps up by more than one month of interest', () => {
    const a = R('I', '2022-01', '2026-12'), b = R('I', '2022-01', '2027-01');
    expect(b.penalty).toBe(false); expect(b.penaltyCost).toBe(0);
    expect(b.value).toBe(1246.8);
    expect(b.value! - a.value!).toBeGreaterThan(a.penaltyCost);
  });
  it('month 11 to month 12: valued but not cashable, then cashable (I and EE, paper and electronic)', () => {
    for (const [sr, issue, fm] of [['I', '2022-01', 'electronic'], ['EE', '2022-01', 'electronic'], ['I', '2010-03', 'paper'], ['EE', '2008-03', 'paper']] as const) {
      expect(R(sr, issue, add(issue, 11), fm).cashable, `${sr} ${issue} m11`).toBe(false);
      expect(R(sr, issue, add(issue, 12), fm).cashable, `${sr} ${issue} m12`).toBe(true);
    }
  });
  it('month 239 to month 240: an EE bond of June 2003 or later is worth at least twice its price (electronic) or its face (paper)', () => {
    expect(R('EE', '2010-05', add('2010-05', 239)).value).toBeLessThan(2000);
    expect(R('EE', '2010-05', add('2010-05', 240)).value).toBeGreaterThanOrEqual(2000);
    expect(R('EE', '2010-05', add('2010-05', 239), 'paper').value).toBeLessThan(1000);
    expect(R('EE', '2010-05', add('2010-05', 240), 'paper').value).toBeGreaterThanOrEqual(1000);
  });
  it('month 359 to month 360: interest stops at 30 years and the value no longer moves (old EE, paper)', () => {
    const a = R('EE', '1996-02', add('1996-02', 359), 'paper'), b = R('EE', '1996-02', add('1996-02', 360), 'paper'), c = R('EE', '1996-02', add('1996-02', 372), 'paper');
    expect([a.stopped, b.stopped]).toEqual([false, true]);
    expect(c.value).toBe(b.value);
  });
  it('no value before the issue month; no paper EE bond after 2012, no paper I bond from January 2025', () => {
    expect(R('I', '2022-01', '2021-12').ok).toBe(false);
    expect(R('EE', '2012-01', '2026-12', 'paper').ok).toBe(true);
    expect(R('EE', '2013-01', '2026-12', 'paper').reason).toMatch(/Paper EE bonds were issued from 1980 to 2012/);
    expect(R('I', '2024-12', '2026-12', 'paper').ok).toBe(true);
    expect(R('I', '2025-01', '2026-12', 'paper').reason).toMatch(/electronic only/);
  });
  it('result card: value before the penalty, the penalty, the next month and the end of the penalty are on separate lines; EE lines go when the series is I again', () => {
    const run = (sr: string) => getTool('bond').run({ sr, fm: 'electronic', im: '1', iy: '2022', amt: 1000, am: '12', ay: '2026', pj: 'no' });
    const i = run('I'), e = run('EE'), back = run('I');
    const row = (o: ReturnType<typeof run>, l: string) => o.rows.find((r) => r[0] === l)?.[1];
    expect(i.value).toBe('$1,233.20');
    expect(row(i, 'Value before the penalty')).toBe('$1,243.60');
    expect(row(i, 'Three-month penalty, already taken off above')).toBe('$10.40');
    expect(row(i, 'Value on January 1, 2027')).toBe('$1,246.80, no penalty');
    expect(row(i, 'Penalty ends')).toBe('January 2027');
    expect(row(i, 'Rate changes next')).toBe('January 2027');
    expect(e.value).toBe('$1,007.20');
    expect(row(e, 'Original maturity (value at least doubled)')).toBe('January 2042');
    expect(row(e, 'Rate changes next')).toBeUndefined();
    expect(back).toEqual(i);
    expect(JSON.stringify(back)).not.toMatch(/doubl|EE/);
    expect(JSON.stringify([i, e])).not.toMatch(/serial/i);
  });
});

import { parseLocaleNumber } from '../src/lib/format';
describe('amount field', () => {
  it('reads an amount typed or pasted with US separators ("5,000" was read as 5)', () => {
    expect(parseLocaleNumber('5,000')).toBe(5000); expect(parseLocaleNumber('1,000,000')).toBe(1e6); expect(parseLocaleNumber('$10,000.50')).toBe(10000.5);
    expect(parseLocaleNumber('1000')).toBe(1000); expect(parseLocaleNumber('25.50')).toBe(25.5); expect(parseLocaleNumber('')).toBe(0);
  });
});
