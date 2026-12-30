/-!
# 법정 기준 (사람이 조문을 읽고 옮긴 것)

Lean 이 보증하는 것은 "여기 적힌 식" 이후의 추론이다. 식이 조문과 맞는지는 사람이 확인해야 한다.
각 정의가 어느 조문·어느 판본(MST)을 옮긴 것인지는 `sources.json` 에 있고,
새 개정이 나오면 `scripts/check-lean-sources.js` 가 다시 읽으라고 알린다.

범위: 상시 5명 이상 사업장, 18세 이상 통상 근로자, 유연근로시간제를 쓰지 않는 경우.
-/
namespace Law

/-- 근로기준법 제60조제1항·제4항. `n` = 계속근로 연수(1 이상), 1년간 80% 이상 출근. -/
def leave (n : Nat) : Nat := min 25 (15 + (n - 1) / 2)

/-- 근로기준법 제53조제1항: 1주 연장근로 한도(시간). -/
def weeklyOvertime : Nat := 12

/-- 근로기준법 제26조: 해고 예고(일). -/
def dismissalNotice : Nat := 30

/-- 근로기준법 제36조, 근로자퇴직급여 보장법 제9조제1항: 퇴직 후 금품 청산(일). -/
def settlement : Nat := 14

/-- 근로기준법 제54조제1항: 근로시간(분) → 휴게시간(분).
조문은 "4시간인 경우", "8시간인 경우"라고만 적었다. 여기서는 "4시간 이상", "8시간 이상"으로 읽었다. -/
def rest (work : Nat) : Nat := if 480 ≤ work then 60 else if 240 ≤ work then 30 else 0

/-- 제54조제1항을 글자 그대로 읽은 것. 정확히 4시간·8시간일 때만 값이 있다. -/
def restLiteral (work : Nat) : Option Nat :=
  if work = 480 then some 60 else if work = 240 then some 30 else none

/-- 글자 그대로 읽으면 5시간 근무에 적용할 휴게 기준이 조문에 없다. -/
theorem rest_literal_gap : restLiteral 300 = none := by decide

/-- 근로기준법 제56조: 가산율(%). -/
def overtimePremium : Nat := 50
def nightPremium : Nat := 50
def holidayPremium (hours : Nat) : Nat := if hours ≤ 8 then 50 else 100

/-- 근로기준법 제95조: 감급 1회 한도(평균임금 1일분의 %), 총액 한도(1임금지급기 임금 총액의 %). -/
def sanctionOnce : Nat := 50
def sanctionTotal : Nat := 10

/-- 연차는 25일이 상한이고 21년부터 상한에 닿는다. -/
theorem leave_le (n : Nat) : leave n ≤ 25 := Nat.min_le_left _ _

end Law
