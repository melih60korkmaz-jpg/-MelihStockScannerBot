import { describe, expect, it } from 'vitest';
import { dispatch } from '../src/core/commands';
import { newGameState } from '../src/core/state';
import { TL } from '../src/core/money';
import { advanceDays } from '../src/sim/engine';
import { checkInvariant } from '../src/sim/ledger';
import { BOOST_DAYS, remainingDays, remainingDaysEta } from '../src/sim/construction';
import { pack, unpack } from '../src/save/serialize';
import type { GameState, Parcel } from '../src/core/types';

function setup() {
  const s = newGameState(3); dispatch(s, 'CreateCompany', { name: 'İnşaat Yapı', founderBackground: 'emlakci', startCity: 'ankara' });
  s.staff.length = 0; for (const t of ['usta', 'isci', 'isci', 'isci', 'santiye_sefi']) dispatch(s, 'HireStaff', { type: t });
  const cash = TL(8_000_000); s.company!.cash = cash; s.ledgerBase = cash - s.ledger.reduce((a, e) => a + e.amount, 0);
  const parcel: Parcel = { id: s.nextId++, city: 'ankara', district: 'kecioren', hood: 'Test', area: 200, zoning: 'konut', taks: 0.5, kaks: 1.0, maxFloors: 3, soil: 'saglam', roads: 2, corner: false, infra: 80, growth: 0.04, growthKnown: false, unitBase: TL(2500), askMult: 1.05, reserveMult: 1.0, negoLockUntil: 0, owner: 'player', costBasis: TL(500_000) } as Parcel;
  s.parcels.push(parcel);
  expect(dispatch(s, 'CreateProject', { parcelId: parcel.id, type: 'mustakil', quality: 'standart' }).ok).toBe(true);
  const p = s.projects[0]!; expect(dispatch(s, 'StartConstruction', { projectId: p.id }).ok).toBe(true);
  return { s, p };
}
const give = (s: GameState, n: number, tx = 'tx-' + Math.random().toString(36).slice(2, 8)) => expect(dispatch(s, 'GrantBoost', { txId: tx, cards: n }).ok).toBe(true);

describe('hızlandırma kartları', () => {
  it('satın alma kimliği bir kez işlenir; çift sayım yok', () => {
    const s = newGameState(1);
    expect(dispatch(s, 'GrantBoost', { txId: 'tx-1000', cards: 5 }).ok).toBe(true);
    expect(dispatch(s, 'GrantBoost', { txId: 'tx-1000', cards: 5 }).ok).toBe(false);
    expect(s.boost!.cards).toBe(5);
  });
  it('geçersiz kart sayısı ve kimlik reddedilir', () => {
    const s = newGameState(1);
    for (const p of [{ txId: 'x', cards: 5 }, { txId: 'tx-ok1', cards: 0 }, { txId: 'tx-ok2', cards: 500 }, { txId: 'tx-ok3', cards: 1.5 }]) expect(dispatch(s, 'GrantBoost', p).ok).toBe(false);
  });
  it('günlük hediye günde bir kez', () => {
    const s = newGameState(1);
    expect(dispatch(s, 'ClaimDailyBoost', { date: '2026-12-02' }).ok).toBe(true);
    expect(dispatch(s, 'ClaimDailyBoost', { date: '2026-12-02' }).ok).toBe(false);
    expect(dispatch(s, 'ClaimDailyBoost', { date: '2026-12-03' }).ok).toBe(true);
    expect(s.boost!.cards).toBe(2); expect(dispatch(s, 'ClaimDailyBoost', { date: 'dün' }).ok).toBe(false);
  });
  it('kart yokken inşaat hızlandırılamaz', () => {
    const { s, p } = setup(); expect(dispatch(s, 'SpeedBuild', { projectId: p.id }).ok).toBe(false);
  });
  it('inşaat hızlandırma: kart harcanır, ilerleme hızlanır, kasa=defter korunur', () => {
    const a = setup(), b = setup(); give(b.s, 1);
    expect(dispatch(b.s, 'SpeedBuild', { projectId: b.p.id }).ok).toBe(true); expect(b.s.boost!.cards).toBe(0);
    expect(dispatch(b.s, 'SpeedBuild', { projectId: b.p.id }).ok).toBe(false); // zaten hızlanıyor
    advanceDays(a.s, BOOST_DAYS); advanceDays(b.s, BOOST_DAYS);
    expect(remainingDays(b.p)).toBeLessThan(remainingDays(a.p) - 3);          // yaklaşık yedi günün yarısı kadar öne geçti
    expect(checkInvariant(b.s)).toBe(true);
    advanceDays(a.s, 5); advanceDays(b.s, 5); expect(b.s.boost!.speedUntil[b.p.id]).toBeLessThanOrEqual(b.s.clock.day);
  });
  it('ekrandaki tahmini kalan süre hızlandırma anında düşer', () => {
    const { s, p } = setup(); give(s, 1); const before = remainingDaysEta(s, p);
    expect(dispatch(s, 'SpeedBuild', { projectId: p.id }).ok).toBe(true);
    const after = remainingDaysEta(s, p); expect(after).toBeLessThanOrEqual(before - BOOST_DAYS + 0.01);
    advanceDays(s, 3); const mid = remainingDaysEta(s, p); expect(mid).toBeLessThan(after - 2);   // gerçek ilerleme tahminle uyumlu
  });
  it('şantiye duruyorsa (nakit/malzeme) kart harcanmaz', () => {
    const { s, p } = setup(); give(s, 1); p.build!.stalled = 'malzeme';
    const r = dispatch(s, 'SpeedBuild', { projectId: p.id }); expect(r.ok).toBe(false); expect(s.boost!.cards).toBe(1);
  });
  it('sipariş hemen getir: kart harcanır, malzeme ertesi gün stokta', () => {
    const { s } = setup(); give(s, 2);
    expect(dispatch(s, 'PlaceOrder', { material: 'cimento', qty: 50, supplier: 'premium' }).ok).toBe(true);
    const o = s.orders[s.orders.length - 1]!; expect(o.arriveDay).toBeGreaterThan(s.clock.day);
    expect(dispatch(s, 'RushOrder', { orderId: o.id }).ok).toBe(true); expect(s.boost!.cards).toBe(1);
    expect(dispatch(s, 'RushOrder', { orderId: o.id }).ok).toBe(false);   // artık "zaten geldi" sayılır
    advanceDays(s, 1); expect(s.orders.some((x) => x.id === o.id)).toBe(false);
    expect(checkInvariant(s)).toBe(true);
  });
  it('kayıt/yükleme: kartlar korunur', () => {
    const s = newGameState(1); give(s, 7, 'tx-save1');
    const r = unpack(pack(s)); expect(r.ok).toBe(true); if (r.ok) expect(r.state.boost!.cards).toBe(7);
  });
});
