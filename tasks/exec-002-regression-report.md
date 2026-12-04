# EXEC-002 — Báo cáo điều tra lỗi pytest nền

Ngày: 2026-12-04  
Dự án: `VN-traffic-law`

## Phạm vi và an toàn dữ liệu

- Báo cáo baseline trong `docs/production/TEST_REPORT.md` ghi nhận **14 failed, 1,444 passed, 1 skipped, 5 xfailed**.
- Chỉ chạy các test thất bại được liệt kê trong baseline và một regression test mới. Không chạy full suite.
- Đã kiểm tra tên test và call path liên quan; không test nào trong nhóm này đọc hoặc truy vấn `data/m7_benchmark/m7_research_locked_test.jsonl`. Không mở file locked-test.
- Không sửa rules, temporal/legal data, benchmark/gold data, ontology data, release artifact hoặc expected legal outcome.

## Sửa nguồn

Thay đổi ở `VN-traffic-law/src/rules/validator.py` chỉ sửa cách mutation suite ghi nhận một mutation đã bị phát hiện. Một phiên bản bị mutation có thể được chọn theo ngày nhưng bị publication/provenance gate chặn đúng quy định; trước đây suite chỉ coi mutation được phát hiện nếu có sanction `MATCHED`. Giờ suite xác nhận phiên bản/ngày mutation đã được chọn, và với mutation số tiền phạt xác nhận `LEGAL_PROVENANCE_NOT_VERIFIED` là phản ứng phát hiện của publication gate. Không thay đổi kết quả runtime hoặc mở gate pháp lý.

Thêm `VN-traffic-law/tests/test_exec_002_mutation_detection.py` để giữ regression này. Test mới đỏ trước khi sửa (`child_initial_effective_date` trả `False`), xanh sau sửa.

## Kết quả sau sửa

Lệnh targeted cuối cùng chạy các test baseline được nêu trong báo cáo cùng regression test mới:

```powershell
python -B -m pytest -q -p no:cacheprovider --tb=short `
  tests/test_exec_002_mutation_detection.py `
  tests/test_child_v1_early_period_publication.py::test_child_publication_at_period_boundaries `
  tests/test_following_distance_remaining_quarantine.py::test_lane_sibling_hold_is_limited_to_its_provision `
  tests/test_rule_temporal.py::test_child_restraint_temporal_switch_nd238 `
  tests/test_rule_temporal.py::test_child_front_seat_temporal_switch `
  tests/test_temporal_resolution_hardening.py::test_on_date_can_be_supplied_via_facts_event_date_or_explicit_current_hcm_date `
  tests/test_temporal_resolution_hardening.py::test_boundary_transitions_t_minus_1_t_t_plus_1_across_decrees_and_laws `
  tests/test_violation_rules.py::test_full_rule_validation_suite_passes `
  tests/test_violation_rules.py::test_mutation_detection_suite_detects_all_mutations `
  tests/test_vitrafficlaw_cases.py::test_full_benchmark_validation_passes `
  tests/test_vitrafficlaw_gold.py::test_source_derived_gold_integrity `
  tests/test_vitrafficlaw_pilot_v0_2_freeze.py::test_current_pilot_freeze_gates_pass
```

Kết quả: **13 failed, 13 passed, 64.67s**. Mutation detection là lỗi baseline duy nhất đã được giải quyết. `test_exec_002_mutation_detection.py` và `test_mutation_detection_suite_detects_all_mutations` đều pass. Mutation report hiện có **12/12 kết quả `True`**.

## Root cause theo failure

### Còn lỗi do quarantine hoặc provenance gate

1. `test_child_publication_at_period_boundaries` — bốn trường hợp: hai rule restraint/front-seat tại `2026-07-01` và `2026-08-14`. Runtime trả `rule_blocked` với hold `CHILD_V1_JULY_AUGUST_EXCEPTION_PROOF_REQUIRED`; test cũ đòi `matched`. Resolver có chủ ý giữ sanction V1 cho đến khi chứng minh được ngoại lệ. Không bỏ hold hoặc đổi expected outcome.
2. `test_child_restraint_temporal_switch_nd238` — thất bại tại V1 ngày `2026-08-14`; cùng hold yêu cầu chứng minh ngoại lệ.
3. `test_child_front_seat_temporal_switch` — thất bại tại V1 ngày `2026-08-14`; cùng hold.
4. `test_on_date_can_be_supplied_via_facts_event_date_or_explicit_current_hcm_date` — nhánh `facts["event_date"] = "2026-08-15"` chọn V2 nhưng publication gate trả `LEGAL_PROVENANCE_NOT_VERIFIED`, nên không có `MATCHED`. Assertion dừng trước nhánh opt-in ngày hiện tại.
5. `test_boundary_transitions_t_minus_1_t_t_plus_1_across_decrees_and_laws` — phần chuyển tiếp cho speed trước đó chạy qua; assertion đầu tiên về restraint ngày `2026-01-01` đòi V1 match nhưng resolver giữ bằng `CHILD_V1_EARLY_PERIOD_NEEDS_LEGAL_REVIEW`. Các assertion sau đó trong test không được chạy.
6. `test_lane_sibling_hold_is_limited_to_its_provision[distinct-speed-provision]` — rule/version giả `TECHNICAL_LANE_CHANGE_SIBLING` được tạo bằng cách đổi identity của speed rule. Nó không bị chặn bởi lane-change quarantine; bị chặn riêng bởi `LEGAL_PROVENANCE_NOT_VERIFIED` vì identity giả không có citation binding được đóng gói (`The penalty version has no matching packaged citation binding.`). Nới verifier để cho phép identity không có binding sẽ phá fail-closed provenance. Không sửa.

### Còn lỗi do dữ liệu đóng băng không nhất quán

7. `test_full_rule_validation_suite_passes` — sau khi sửa mutation detector, `RuleValidator` còn **2 lỗi**:
   - `publishable_condition_contract`: 12 literal của điều kiện rule không thuộc `allowed_values` trong ontology, ví dụ `travel_direction != 'forward'`, `time_period == 'night'`, `location_type == 'urban'`, `maneuver_type == 'turn'`.
   - `gold_benchmark_consistency`: expected gold yêu cầu `MATCHED` nhưng resolver hiện giữ/chặn hoặc thiếu facts/provenance. Bao gồm child V1/V2, alcohol, helmet, seatbelt; một số case wrong-way/covered-plate đi vào `invalid_input`.

   Sửa để validator bỏ qua các bất đồng này sẽ che inconsistency giữa rule, ontology và gold; sửa hợp lệ cần thay đổi dữ liệu/expected outcome đang bị khóa.
8. `test_full_benchmark_validation_passes` — validator trả **1,404 lỗi trên 950 case**. Các nhóm lớn nhất: actor scope mismatch (262), vehicle scope mismatch (249), point-rule mismatch (99), ngoài ra thiếu normative basis và required facts. Ví dụ: gold của xe máy khai actor `driver` trong khi rule scope là `motorcycle_rider`; case speed xe hơi Tier 4 dùng citation `ND_168_2024_ART_6_CL_9_PT_A` nhưng point rule được gán không khai báo target đó. Đây là mâu thuẫn case/rule/ontology, không thể giải quyết bằng sửa logic kiểm tra mà vẫn giữ nguyên gold.
9. `test_source_derived_gold_integrity` — 74 source-derived gold case có **137 lỗi**. Ví dụ case speed thiếu normative legal basis và thiếu ontology facts `measured_speed`, `speed_limit`. Cần sửa gold/citation/facts để làm sạch; không thay dữ liệu đóng băng.
10. `test_current_pilot_freeze_gates_pass` — integrity gate nêu rõ `frozen pilot artifact changed: guideline` và protected-artifact hash changes tại `benchmark/vitrafficlaw/splits/test_source_gold.jsonl`, `ontology/violation_concepts.jsonl`, `rules/penalty_rule_versions.jsonl`. Không bỏ qua hash hoặc cập nhật manifest.

### Đã giải quyết

11. `test_mutation_detection_suite_detects_all_mutations` — trước sửa, ba mutation trả false vì runtime chặn phiên bản mutation trước khi sanction được xuất. Sau sửa, suite phát hiện đúng version/date bị mutation hoặc provenance gate từ chối sanction bị mutation. Test hiện pass; 12/12 mutation được phát hiện.

## Hạng mục chưa làm

- Full pytest suite: **NOT RUN** theo giới hạn task.
- Không chạy lint/build hoặc kiểm tra ngoài các test/diagnostic mục tiêu.
- Không thay đổi data, expected outcomes, test baseline hay artifact freeze.


## Final integration verification

The mutation-detection issue remains the only baseline failure resolved. The final focused API/runtime/regression set passed **43 tests**; it does not include a full-suite collection. The same 13 baseline failures remain tied to unresolved legal quarantine/provenance and frozen benchmark/gold/pilot integrity. No legal outcomes, protected hashes, locked tests, or frozen data were rewritten.
