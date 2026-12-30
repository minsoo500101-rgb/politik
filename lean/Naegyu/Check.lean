import Naegyu.Policy
/-!
# 검사기와 그 증명
`check` 는 실제로 돌아가는 프로그램이고, `check_iff` 는 그 프로그램이
빠뜨리지도(건전성) 잘못 걸지도(완전성) 않는다는 증명이다.
-/

structure Finding where
  item : String
  article : String
  detail : String
  deriving Repr

/-! ## 연차: 21년까지만 보면 전부 본 것과 같다 -/

theorem Leave.days_mono (p : Leave) {a b : Nat} (h : a ≤ b) : p.days a ≤ p.days b := by
  have hd : (a - p.firstBonusYear) / p.everyYears ≤ (b - p.firstBonusYear) / p.everyYears :=
    Nat.div_le_div_right (by omega)
  unfold Leave.days
  generalize (a - p.firstBonusYear) / p.everyYears = x at hd ⊢
  generalize (b - p.firstBonusYear) / p.everyYears = y at hd ⊢
  simp only [Nat.min_def]
  repeat' split
  all_goals omega

def Leave.bad (p : Leave) : Option Nat :=
  (List.range 21).find? fun i => !decide (Law.leave (i + 1) ≤ p.days (i + 1))

theorem Leave.bad_none (p : Leave) : p.bad = none ↔ p.OK := by
  unfold Leave.bad Leave.OK
  simp only [List.find?_eq_none, List.mem_range, Bool.not_eq_true', decide_eq_false_iff_not,
    Decidable.not_not]
  constructor
  · intro h n hn
    by_cases hs : n ≤ 21
    · have := h (n - 1) (by omega)
      rwa [Nat.sub_add_cancel hn] at this
    · have h21 := h 20 (by omega)
      have e : Law.leave 21 = 25 := by decide
      have := p.days_mono (show 21 ≤ n by omega)
      have := Law.leave_le n
      simp only [Nat.reduceAdd] at h21
      omega
  · intro h i _
    exact h (i + 1) (by omega)

/-! ## 연장근로: 허용되는 가장 긴 한 주를 만들어 본다 -/

/-- 내규가 허용하는 13시간짜리 주가 있으면 위반이다. -/
def Overtime.allows13 (p : Overtime) : Bool :=
  (match p.weekly with | some w => decide (13 ≤ w) | none => true) &&
  (match p.monthly with | some m => decide (13 ≤ m) | none => true)

theorem Overtime.allows13_iff (p : Overtime) : p.allows13 = false ↔ p.OK := by
  have key : p.allows13 = true ↔ p.Allows 13 := by
    unfold Overtime.allows13 Overtime.Allows
    cases p.weekly <;> cases p.monthly <;> simp
  constructor
  · intro h x hx
    by_cases hc : x ≤ 12
    · exact hc
    · have : p.Allows 13 := ⟨fun w hw => by have := hx.1 w hw; omega, fun m hm => by have := hx.2 m hm; omega⟩
      rw [key.mpr this] at h
      contradiction
  · intro h
    cases hb : p.allows13 with
    | false => rfl
    | true => have := h 13 (key.mp hb); simp [Law.weeklyOvertime] at this

/-! ## 청산: 31일인 달의 1일에 퇴직한 사람이 가장 오래 기다린다 -/

def Settlement.good (p : Settlement) : Bool :=
  match p.elapsed 31 1 with
  | some e => decide (e ≤ Law.settlement)
  | none => false

theorem Settlement.good_iff (p : Settlement) : p.good = true ↔ p.OK := by
  constructor
  · intro h len day _ h2 h3 _
    unfold Settlement.good Settlement.elapsed at h
    unfold Settlement.elapsed
    cases hw : p.withinDays <;> cases hn : p.nextMonthDay <;> simp [hw, hn] at h ⊢ <;> omega
  · intro h
    obtain ⟨e, he, hle⟩ := h 31 1 (by omega) (by omega) (by omega) (by omega)
    simp [Settlement.good, he, hle]

/-! ## 휴게: 4시간과 8시간, 두 지점만 보면 된다 -/

theorem restOf_mono (ts : List RestTier) {a b : Nat} (h : a ≤ b) : restOf ts a ≤ restOf ts b := by
  induction ts with
  | nil => simp [restOf]
  | cons t ts ih =>
    simp only [restOf]
    split <;> split <;> omega

def restGood (ts : List RestTier) : Bool :=
  decide (30 ≤ restOf ts 240) && decide (60 ≤ restOf ts 480)

theorem restGood_iff (ts : List RestTier) : restGood ts = true ↔ RestOK ts := by
  simp only [restGood, Bool.and_eq_true, decide_eq_true_eq]
  constructor
  · intro ⟨h4, h8⟩ h
    unfold Law.rest
    split
    · have := restOf_mono ts (show 480 ≤ h by assumption); omega
    · split
      · have := restOf_mono ts (show 240 ≤ h by assumption); omega
      · omega
  · intro h
    exact ⟨by simpa [Law.rest] using h 240, by simpa [Law.rest] using h 480⟩

/-! ## 나머지 -/

def Premium.good (p : Premium) : Bool :=
  decide (50 ≤ p.overtime) && decide (50 ≤ p.night) && decide (50 ≤ p.holiday) && decide (100 ≤ p.holidayOver8)

theorem Premium.good_iff (p : Premium) : p.good = true ↔ p.OK := by
  simp only [Premium.good, Bool.and_eq_true, decide_eq_true_eq, Premium.OK, Law.overtimePremium, Law.nightPremium]
  constructor
  · intro ⟨⟨⟨a, b⟩, c⟩, d⟩
    refine ⟨a, b, fun h => ?_⟩
    unfold Law.holidayPremium Premium.holidayAt
    split <;> omega
  · intro ⟨a, b, h⟩
    exact ⟨⟨⟨a, b⟩, by simpa [Law.holidayPremium, Premium.holidayAt] using h 8⟩,
      by simpa [Law.holidayPremium, Premium.holidayAt] using h 9⟩

instance (d : Nat) : Decidable (NoticeOK d) := inferInstanceAs (Decidable (_ ≤ _))
instance (p : Sanction) : Decidable p.OK := inferInstanceAs (Decidable (_ ∧ _))

/-! ## 합치기 -/

/-- 적힌 항목만 검사한다. 빈 목록 = 문제 없음. -/
def one {α : Type} (v : Option α) (f : α → Option Finding) : List Finding :=
  match v with
  | some a => (f a).toList
  | none => []

theorem one_nil {α : Type} (v : Option α) (f : α → Option Finding) :
    one v f = [] ↔ ∀ a, v = some a → f a = none := by
  cases v <;> simp [one]

def fLeave (p : Leave) : Option Finding := p.bad.map fun i =>
  ⟨"연차", "근로기준법 제60조제1항·제4항",
   s!"근속 {i + 1}년이면 내규는 {p.days (i + 1)}일, 법정 기준은 {Law.leave (i + 1)}일"⟩
def fOvertime (p : Overtime) : Option Finding := if p.allows13 then some
  ⟨"연장근로", "근로기준법 제53조제1항", "한 주에 13시간을 몰아서 시켜도 내규에 걸리지 않음(법정 한도는 1주 12시간)"⟩ else none
def fNotice (d : Nat) : Option Finding := if NoticeOK d then none else some
  ⟨"해고 예고", "근로기준법 제26조", s!"내규는 {d}일 전, 법정 기준은 {Law.dismissalNotice}일 전"⟩
def fSettlement (p : Settlement) : Option Finding := if p.good then none else some
  ⟨"퇴직 시 금품 청산", "근로기준법 제36조, 근로자퇴직급여 보장법 제9조제1항",
   match p.elapsed 31 1 with
   | some e => s!"31일까지 있는 달의 1일에 퇴직하면 지급까지 {e}일, 법정 기한은 {Law.settlement}일(당사자 합의로 연장한 경우 제외)"
   | none => "기한이 적혀 있지 않음"⟩
def fRest (ts : List RestTier) : Option Finding := if restGood ts then none else some
  ⟨"휴게", "근로기준법 제54조제1항",
   s!"4시간 근무에 {restOf ts 240}분, 8시간 근무에 {restOf ts 480}분(법정 기준 30분, 60분)"⟩
def fPremium (p : Premium) : Option Finding := if p.good then none else some
  ⟨"가산임금", "근로기준법 제56조",
   s!"연장 {p.overtime}%, 야간 {p.night}%, 휴일 8시간 이내 {p.holiday}%, 휴일 8시간 초과 {p.holidayOver8}%(법정 기준 50, 50, 50, 100%)"⟩
def fSanction (p : Sanction) : Option Finding := if p.OK then none else some
  ⟨"감급", "근로기준법 제95조",
   s!"1회 1일분의 {p.oncePercentOfDay}%, 총액 {p.totalPercentOfPeriod}%(법정 한도 50%, 10%)"⟩

def check (p : Policy) : List Finding :=
  one p.leave fLeave ++ one p.overtime fOvertime ++ one p.dismissalNoticeDays fNotice ++
  one p.settlement fSettlement ++ one p.rest fRest ++ one p.premium fPremium ++ one p.sanction fSanction

/-- **검사기의 정확성.** 지적이 하나도 없는 것과, 적힌 항목이 모든 경우에 법정 기준 이상인 것은 같다. -/
theorem check_iff (p : Policy) : check p = [] ↔ p.OK := by
  have h1 : ∀ v, fLeave v = none ↔ v.OK := fun v => by simp [fLeave, ← Leave.bad_none]
  have h2 : ∀ v, fOvertime v = none ↔ v.OK := fun v => by simp [fOvertime, ← Overtime.allows13_iff]
  have h3 : ∀ v, fNotice v = none ↔ NoticeOK v := fun v => by simp [fNotice]
  have h4 : ∀ v, fSettlement v = none ↔ v.OK := fun v => by simp [fSettlement, ← Settlement.good_iff]
  have h5 : ∀ v, fRest v = none ↔ RestOK v := fun v => by simp [fRest, ← restGood_iff]
  have h6 : ∀ v, fPremium v = none ↔ v.OK := fun v => by simp [fPremium, ← Premium.good_iff]
  have h7 : ∀ v, fSanction v = none ↔ v.OK := fun v => by simp [fSanction]
  simp only [check, List.append_eq_nil_iff, one_nil, Policy.OK, h1, h2, h3, h4, h5, h6, h7, and_assoc]

/-- 적히지 않아 검토하지 못한 항목. -/
def missing (p : Policy) : List String :=
  [("연차", p.leave.isNone), ("연장근로", p.overtime.isNone), ("해고 예고", p.dismissalNoticeDays.isNone),
   ("퇴직 시 금품 청산", p.settlement.isNone), ("휴게", p.rest.isNone), ("가산임금", p.premium.isNone),
   ("감급", p.sanction.isNone)].filterMap fun (s, b) => if b then some s else none
