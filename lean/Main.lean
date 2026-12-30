import Naegyu
open Lean

def main (args : List String) : IO UInt32 := do
  let path :: _ := args | IO.eprintln "사용법: lake env lean --run Main.lean <내규.json>"; return 2
  let p ← IO.ofExcept (Json.parse (← IO.FS.readFile path) >>= fromJson? (α := Policy))
  let fs := check p
  for f in fs do IO.println s!"✗ {f.item} — {f.detail} [{f.article}]"
  if fs.isEmpty then IO.println "✓ 적힌 항목은 모든 경우에 법정 기준 이상"
  let m := missing p
  unless m.isEmpty do IO.println s!"? 검토 안 함(내규에 없음): {", ".intercalate m}"
  return if fs.isEmpty then 0 else 1
