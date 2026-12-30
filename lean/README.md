# 내규 검증 시범 (Lean 4)

회사 내규를 숫자로 옮긴 JSON 을 받아, 적힌 항목이 **모든 경우에** 법정 기준 이상인지 검사하고 어긋나면 반례를 보여 준다.

    lake build
    lake env lean --run Main.lean samples/bad.json

- `Naegyu/Law.lean` 법정 기준. 사람이 조문을 읽고 옮긴 식이라 Lean 이 맞다고 보증하지 못하는 유일한 부분이다.
- `Naegyu/Check.lean` 검사기와 증명. `check_iff`: 지적이 없는 것과 모든 경우에 기준 이상인 것이 같다.
- `sources.json` 옮긴 조문과 확인한 판본. 새 개정이 오면 `scripts/check-lean-sources.js` 가 실패한다.

다루는 것: 연차, 1주 연장근로, 해고 예고, 퇴직 시 청산, 휴게, 가산임금, 감급.
다루지 않는 것: 5명 미만 사업장, 18세 미만, 유연근로시간제, 단시간근로자, 특별연장근로, 각 조의 예외 사유, 단체협약.
숫자를 대조하는 도구이며 법률 자문이 아니다.

법령끼리의 인용 번호 어긋남은 Lean 이 아니라 `scripts/check-citation-drift.mjs` 가 찾는다.
