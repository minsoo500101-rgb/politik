import Lean.Data.Json
import Naegyu.Law
/-!
# 내규를 숫자로 옮긴 모양과 "법정 기준 이상"의 뜻
적지 않은 항목은 `none` 이다. `none` 은 통과가 아니라 "검토 안 함"으로 따로 보고한다.
-/
open Lean

/-- 연차: 기본 일수, 첫 가산이 붙는 근속 연수, 이후 몇 년마다 1일, 상한. -/
structure Leave where
  base : Nat
  firstBonusYear : Nat
  everyYears : Nat
  cap : Nat
  deriving FromJson, Repr

def Leave.days (p : Leave) (n : Nat) : Nat :=
  min p.cap (if n < p.firstBonusYear then p.base else p.base + 1 + (n - p.firstBonusYear) / p.everyYears)

/-- 연장근로 한도. 주 한도와 월 한도 중 적은 것만 있다. -/
structure Overtime where
  weekly : Option Nat := none
  monthly : Option Nat := none
  deriving FromJson, Repr

/-- 어떤 한 주에 `x`시간 연장근로를 시켜도 내규에 어긋나지 않는다(그 달의 다른 주는 0시간). -/
def Overtime.Allows (p : Overtime) (x : Nat) : Prop :=
  (∀ w, p.weekly = some w → x ≤ w) ∧ (∀ m, p.monthly = some m → x ≤ m)

/-- 퇴직금·임금 청산 기한: 퇴직 후 며칠 이내, 또는 다음 달 며칠. -/
structure Settlement where
  withinDays : Option Nat := none
  nextMonthDay : Option Nat := none
  deriving FromJson, Repr

/-- 한 달이 `len`일인 달의 `day`일에 퇴직했을 때, 내규상 마지막 지급일까지 걸리는 날수. -/
def Settlement.elapsed (p : Settlement) (len day : Nat) : Option Nat :=
  match p.withinDays, p.nextMonthDay with
  | some d, _ => some d
  | none, some k => some (len - day + k)
  | none, none => none

structure RestTier where
  fromMinutes : Nat
  restMinutes : Nat
  deriving FromJson, Repr

def restOf : List RestTier → Nat → Nat
  | [], _ => 0
  | t :: ts, h => max (if t.fromMinutes ≤ h then t.restMinutes else 0) (restOf ts h)

structure Premium where
  overtime : Nat
  night : Nat
  holiday : Nat
  holidayOver8 : Nat
  deriving FromJson, Repr

def Premium.holidayAt (p : Premium) (h : Nat) : Nat := if h ≤ 8 then p.holiday else p.holidayOver8

structure Sanction where
  oncePercentOfDay : Nat
  totalPercentOfPeriod : Nat
  deriving FromJson, Repr

structure Policy where
  leave : Option Leave := none
  overtime : Option Overtime := none
  dismissalNoticeDays : Option Nat := none
  settlement : Option Settlement := none
  rest : Option (List RestTier) := none
  premium : Option Premium := none
  sanction : Option Sanction := none
  deriving FromJson, Repr

/-! 항목별 "모든 경우에 법정 기준 이상" -/

def Leave.OK (p : Leave) : Prop := ∀ n, 1 ≤ n → Law.leave n ≤ p.days n
def Overtime.OK (p : Overtime) : Prop := ∀ x, p.Allows x → x ≤ Law.weeklyOvertime
def NoticeOK (d : Nat) : Prop := Law.dismissalNotice ≤ d
def Settlement.OK (p : Settlement) : Prop :=
  ∀ len day, 28 ≤ len → len ≤ 31 → 1 ≤ day → day ≤ len →
    ∃ e, p.elapsed len day = some e ∧ e ≤ Law.settlement
def RestOK (ts : List RestTier) : Prop := ∀ h, Law.rest h ≤ restOf ts h
def Premium.OK (p : Premium) : Prop :=
  Law.overtimePremium ≤ p.overtime ∧ Law.nightPremium ≤ p.night ∧
    ∀ h, Law.holidayPremium h ≤ p.holidayAt h
def Sanction.OK (p : Sanction) : Prop :=
  p.oncePercentOfDay ≤ Law.sanctionOnce ∧ p.totalPercentOfPeriod ≤ Law.sanctionTotal

/-- 적힌 항목이 전부 법정 기준 이상이다. -/
def Policy.OK (p : Policy) : Prop :=
  (∀ v, p.leave = some v → v.OK) ∧ (∀ v, p.overtime = some v → v.OK) ∧
  (∀ v, p.dismissalNoticeDays = some v → NoticeOK v) ∧ (∀ v, p.settlement = some v → v.OK) ∧
  (∀ v, p.rest = some v → RestOK v) ∧ (∀ v, p.premium = some v → v.OK) ∧
  (∀ v, p.sanction = some v → v.OK)
