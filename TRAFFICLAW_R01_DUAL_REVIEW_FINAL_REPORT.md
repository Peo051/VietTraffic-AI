# TRAFFICLAW AI — Kết quả đối soát AI-to-AI và hồ sơ phân xử

**Trạng thái:** AI_TO_AI_CROSS_VALIDATION_COMPLETE / HUMAN_ADJUDICATION_PENDING<br>
**Thời điểm lập:** 2026-11-24T23:32:42+07:00<br>
**Phạm vi:** 10 hội thoại tổng hợp, 20 lượt, 200 ô dữ kiện.<br>
**Giới hạn:** Không phải Human IAA, Human Gold, kết luận pháp lý, retrieval evaluation hay production acceptance.

## 1. Tóm tắt

Hai bộ nhãn ghép được theo opaque_id và khớp 20/20 đầu vào, gồm raw utterance/history, event, revision, refs và thứ tự. Schema v2.1, full-cohort validator, draft validator và chronology checks đều trả 0 lỗi.

Cả hai manifest ghi AI_ASSISTED và DRAFT; reviewer_id/role để trống. Vì vậy đây chỉ là AI-to-AI cross-validation. Hai file riêng và lời tự khai trong report B không chứng minh hai người độc lập; manifest A ghi prospective_technical_isolation=false.

Có 37 ô khác biệt nhãn/incomplete: 32 intent/mode UNKNOWN so với KNOWN:CASE_SPECIFIC, 2 khác giá trị intent/mode ở lượt 20, 1 event_date và 2 signal_state UNKNOWN/UNASSESSED. Agreement gộp phụ theo eligible fields là 139/174 = 79.9%; không phải độ chính xác. Nhiều trường có 100% agreement vì cả hai thường gán UNKNOWN.

Không chốt nhãn. Tất cả candidate cần human review. expected_action và answerability giữ UNASSESSED; nguồn, legal applicability, relevance và Human Gold chưa được phê duyệt.

## 2. Phạm vi, phương pháp và integrity

Đã đọc hai annotation, hai report, hai manifest, hai calibration packages, schema v2.1, validator, agreement.py, Annotation Instructions, validator proposal, adjudication worksheet, repository guideline, tool/package manifests, tool acceptance report và file synthetic dataset.

- Đối chiếu tất cả 20 lượt, 10 fact slots/lượt và các trường cấp item; CSV có 540 dòng chi tiết.
- Dùng Python để kiểm tra phép tính, các hàm validator ở chế độ chỉ đọc, source-package chronology và hash.
- Không gọi agreement.py CLI như cặp human submission: công cụ yêu cầu SUBMITTED, hai reviewer ID thực khác nhau, còn đầu vào ở DRAFT và ID trống. Agreement được tính riêng theo đúng eligibility, canonical label, denominator và exclusions của implementation.
- Không sử dụng luật/corpus, không gán legal truth, không tạo retrieval metrics.

| Kiểm tra | Kết quả |
|---|---|
| Source dataset SHA-256 | 6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45; khớp pin |
| IDs, event/revision, raw input/history, thứ tự | 20/20 khớp |
| Calibration package A / B | 85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F / 837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB; slot/package khác, input rows giống nhau |
| Validator, full cohort, draft structure, chronology | A: 0 lỗi; B: 0 lỗi |
| Provenance | Cả hai AI_ASSISTED; DRAFT; reviewer ID/role không có |
| Source-use / Human Gold | NOT_PROVIDED / NOT_PROVIDED |

### Mâu thuẫn trạng thái giao thức

Annotation Instructions, package_manifest và guideline trong VN-traffic-law còn ghi Research Owner approval/reviewer assignment pending hoặc chưa có; tool_manifest lại ghi R01_RESEARCH_PROTOCOL=APPROVED_FOR_DEVELOPMENT_CALIBRATION. Cùng lúc schema v2 còn REVISION_REQUIRED. Đây là governance conflict cần Research Owner hợp nhất; hồ sơ này không tự chọn manifest nào để thay lịch sử.

## 3. Kết quả Reviewer A và B

| Chỉ số | A | B |
|---|---:|---:|
| KNOWN | 18 | 51 |
| UNKNOWN | 158 | 123 |
| CONFLICT | 2 | 2 |
| UNASSESSED | 22 | 24 |
| khác UNASSESSED | 178/200 | 176/200 |

A thận trọng hơn với intent/mode. B gán CASE_SPECIFIC cho đa số mọi lượt kể/mô tả về tình huống; chính B report mô tả đây là quy ước diễn giải của mình, chưa có rule được pin. Độ bao phủ lớn hơn không chứng minh nhãn B tốt hơn.

## 4. Raw Agreement và Cohen’s Kappa

Thứ tự phân bố A/B: KNOWN / UNKNOWN / CONFLICT / UNASSESSED. Raw agreement và Kappa dùng eligible denominator của agreement.py: bỏ cặp CONFLICT, UNASSESSED/missing; missing_slots không có cặp và không áp dụng Kappa.

| Trường | A phân bố | B phân bố | Raw Agreement | Cohen’s κ | Loại trừ |
|---|---|---|---:|---:|---|
| intent | 4/16/0/0 | 20/0/0/0 | 3/20 (15.0%) | 0.0608 | conflict 0; unassessed 0 |
| mode | 4/16/0/0 | 20/0/0/0 | 3/20 (15.0%) | 0.0608 | conflict 0; unassessed 0 |
| event_date | 3/17/0/0 | 4/16/0/0 | 19/20 (95.0%) | 0.8400 | conflict 0; unassessed 0 |
| vehicle_type | 0/20/0/0 | 0/20/0/0 | 20/20 (100.0%) | 1.0000 | conflict 0; unassessed 0 |
| signal_state | 3/17/0/0 | 3/15/0/2 | 18/18 (100.0%) | 1.0000 | conflict 0; unassessed 2 |
| signal_applicability | 0/20/0/0 | 0/20/0/0 | 20/20 (100.0%) | 1.0000 | conflict 0; unassessed 0 |
| crossing_state | 0/18/2/0 | 0/18/2/0 | 18/18 (100.0%) | 1.0000 | conflict 2; unassessed 0 |
| actual_conduct | 2/16/0/2 | 2/16/0/2 | 18/18 (100.0%) | 1.0000 | conflict 0; unassessed 2 |
| intended_direction | 2/18/0/0 | 2/18/0/0 | 20/20 (100.0%) | 1.0000 | conflict 0; unassessed 0 |
| missing_slots | 0/0/0/20 | 0/0/0/20 | — | — | conflict 0; unassessed 20 |

- Pooled descriptive AI-to-AI: 139/174 = 79.9%; agreement.py chỉ xuất theo field.
- Status-only mọi ô: 165/200 = 82.5% (gồm các cặp cùng UNASSESSED). Trên cặp cả hai đã đánh giá, gồm conflict: 143/176 = 81.2%.
- Full label (status+value+conflict values) trên cặp cả hai đã đánh giá: 141/176 = 80.1%.
- Fact rationale khác 200/200; utterance_refs khác 139/200; 0/200 full fact object trùng vì rationale/refs. Khác câu chữ không luôn là mâu thuẫn nội dung; CSV giữ đầy đủ.
- Kappa=1 ở field hầu như chỉ có UNKNOWN là kết quả suy biến/phân bố một lớp, không chứng minh accuracy hay độ tin cậy tổng quát. Mẫu 20 lượt không đại diện tập thật.

## 5. Bảng bất đồng nhãn

Toàn bộ 37 ô status/value khác hoặc incomplete được liệt kê. Các khác biệt refs/rationale được liệt kê ở CSV.

| Vị trí | Conversation / turn, revision | Field | Phân loại | A / B | Câu thoại và history hiển thị | Candidate/căn cứ |
|---:|---|---|---|---|---|---|
| 1 | R01-DRAFT-G1_YELLOW_STOP_LINE-01 / R01-DRAFT-G1_YELLOW_STOP_LINE-01-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi định đi thẳng khi tín hiệu chuyển vàng; tôi chưa nói xe đã qua vạch hay chưa.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 1 | R01-DRAFT-G1_YELLOW_STOP_LINE-01 / R01-DRAFT-G1_YELLOW_STOP_LINE-01-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi định đi thẳng khi tín hiệu chuyển vàng; tôi chưa nói xe đã qua vạch hay chưa.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 1 | R01-DRAFT-G1_YELLOW_STOP_LINE-01 / R01-DRAFT-G1_YELLOW_STOP_LINE-01-T01 r0 | signal_state | INCOMPLETE | A: UNKNOWN / null / []<br>B: UNASSESSED / null / [] | “Tôi định đi thẳng khi tín hiệu chuyển vàng; tôi chưa nói xe đã qua vạch hay chưa.” | UNKNOWN / null | HIGH_TAXONOMY_SUPPORT |
| 2 | R01-DRAFT-G1_YELLOW_STOP_LINE-01 / R01-DRAFT-G1_YELLOW_STOP_LINE-01-T02 r1 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi định đi thẳng khi tín hiệu chuyển vàng; tôi chưa nói xe đã qua vạch hay chưa. / Tôi bổ sung rằng đây chỉ là dự định trong tình huống giả định; hành vi qua vạch vẫn chưa được mô tả.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 2 | R01-DRAFT-G1_YELLOW_STOP_LINE-01 / R01-DRAFT-G1_YELLOW_STOP_LINE-01-T02 r1 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi định đi thẳng khi tín hiệu chuyển vàng; tôi chưa nói xe đã qua vạch hay chưa. / Tôi bổ sung rằng đây chỉ là dự định trong tình huống giả định; hành vi qua vạch vẫn chưa được mô tả.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 2 | R01-DRAFT-G1_YELLOW_STOP_LINE-01 / R01-DRAFT-G1_YELLOW_STOP_LINE-01-T02 r1 | signal_state | INCOMPLETE | A: UNKNOWN / null / []<br>B: UNASSESSED / null / [] | “Tôi định đi thẳng khi tín hiệu chuyển vàng; tôi chưa nói xe đã qua vạch hay chưa. / Tôi bổ sung rằng đây chỉ là dự định trong tình huống giả định; hành vi qua vạch vẫn chưa được mô tả.” | UNKNOWN / null | HIGH_TAXONOMY_SUPPORT |
| 3 | R01-DRAFT-G1_YELLOW_STOP_LINE-06 / R01-DRAFT-G1_YELLOW_STOP_LINE-06-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một mô tả giả định nhắc tới vạch dừng và tín hiệu vàng nhấp nháy.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 3 | R01-DRAFT-G1_YELLOW_STOP_LINE-06 / R01-DRAFT-G1_YELLOW_STOP_LINE-06-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một mô tả giả định nhắc tới vạch dừng và tín hiệu vàng nhấp nháy.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 4 | R01-DRAFT-G1_YELLOW_STOP_LINE-06 / R01-DRAFT-G1_YELLOW_STOP_LINE-06-T02 r1 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một mô tả giả định nhắc tới vạch dừng và tín hiệu vàng nhấp nháy. / Tôi chưa cung cấp dữ kiện để phân biệt pha tín hiệu trong mô tả.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 4 | R01-DRAFT-G1_YELLOW_STOP_LINE-06 / R01-DRAFT-G1_YELLOW_STOP_LINE-06-T02 r1 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một mô tả giả định nhắc tới vạch dừng và tín hiệu vàng nhấp nháy. / Tôi chưa cung cấp dữ kiện để phân biệt pha tín hiệu trong mô tả.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 5 | R01-DRAFT-G2_RED_DATE_CORRECTION-01 / R01-DRAFT-G2_RED_DATE_CORRECTION-01-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Trong một ví dụ hư cấu, tôi kể việc xe qua giao lộ khi đèn đỏ vào ngày 2025-02-10.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 5 | R01-DRAFT-G2_RED_DATE_CORRECTION-01 / R01-DRAFT-G2_RED_DATE_CORRECTION-01-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Trong một ví dụ hư cấu, tôi kể việc xe qua giao lộ khi đèn đỏ vào ngày 2025-02-10.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 7 | R01-DRAFT-G2_RED_DATE_CORRECTION-05 / R01-DRAFT-G2_RED_DATE_CORRECTION-05-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một ví dụ giả định nhắc tới giao lộ và mốc ngày 2025-04-10.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 7 | R01-DRAFT-G2_RED_DATE_CORRECTION-05 / R01-DRAFT-G2_RED_DATE_CORRECTION-05-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một ví dụ giả định nhắc tới giao lộ và mốc ngày 2025-04-10.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 7 | R01-DRAFT-G2_RED_DATE_CORRECTION-05 / R01-DRAFT-G2_RED_DATE_CORRECTION-05-T01 r0 | event_date | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "2025-04-10" / [] | “Một ví dụ giả định nhắc tới giao lộ và mốc ngày 2025-04-10.” | UNKNOWN / null | MEDIUM_HIGH_TEXT_SUPPORT |
| 10 | R01-DRAFT-G3_MISSING_VEHICLE_FACTS-01 / R01-DRAFT-G3_MISSING_VEHICLE_FACTS-01-T02 r1 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi hỏi về một tình huống tổng hợp nhưng chưa nói rõ loại phương tiện. / Tôi chưa thể xác định xe là ô tô, xe máy hay loại khác.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 10 | R01-DRAFT-G3_MISSING_VEHICLE_FACTS-01 / R01-DRAFT-G3_MISSING_VEHICLE_FACTS-01-T02 r1 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi hỏi về một tình huống tổng hợp nhưng chưa nói rõ loại phương tiện. / Tôi chưa thể xác định xe là ô tô, xe máy hay loại khác.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 11 | R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05 / R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một ví dụ tổng hợp nhắc tới trẻ em nhưng chưa nêu loại xe.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 11 | R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05 / R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một ví dụ tổng hợp nhắc tới trẻ em nhưng chưa nêu loại xe.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 12 | R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05 / R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05-T02 r1 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một ví dụ tổng hợp nhắc tới trẻ em nhưng chưa nêu loại xe. / Tôi chưa thể xác nhận số hàng ghế hay vị trí người lái trong tình huống.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 12 | R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05 / R01-DRAFT-G3_MISSING_VEHICLE_FACTS-05-T02 r1 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một ví dụ tổng hợp nhắc tới trẻ em nhưng chưa nêu loại xe. / Tôi chưa thể xác nhận số hàng ghế hay vị trí người lái trong tình huống.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 13 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-02 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-02-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một nhân chứng giả định nói xe dừng, người khác nói xe tiếp tục đi.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 13 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-02 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-02-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một nhân chứng giả định nói xe dừng, người khác nói xe tiếp tục đi.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 14 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-02 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-02-T02 r1 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một nhân chứng giả định nói xe dừng, người khác nói xe tiếp tục đi. / Tôi chưa xác nhận lời kể nào đúng.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 14 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-02 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-02-T02 r1 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một nhân chứng giả định nói xe dừng, người khác nói xe tiếp tục đi. / Tôi chưa xác nhận lời kể nào đúng.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 15 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-04 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-04-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Hai mô tả tổng hợp bất đồng về việc xe ở trước hay sau vạch.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 15 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-04 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-04-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Hai mô tả tổng hợp bất đồng về việc xe ở trước hay sau vạch.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 16 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-04 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-04-T02 r1 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Hai mô tả tổng hợp bất đồng về việc xe ở trước hay sau vạch. / Tôi chưa bổ sung nguồn chứng cứ để xác định vị trí.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 16 | R01-DRAFT-G4_CONFLICTING_TESTIMONY-04 / R01-DRAFT-G4_CONFLICTING_TESTIMONY-04-T02 r1 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Hai mô tả tổng hợp bất đồng về việc xe ở trước hay sau vạch. / Tôi chưa bổ sung nguồn chứng cứ để xác định vị trí.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 17 | R01-DRAFT-G5_EVENT_REVISION-03 / R01-DRAFT-G5_EVENT_REVISION-03-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi mô tả sự kiện tổng hợp A rồi chuyển sang một tình huống B khác.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 17 | R01-DRAFT-G5_EVENT_REVISION-03 / R01-DRAFT-G5_EVENT_REVISION-03-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi mô tả sự kiện tổng hợp A rồi chuyển sang một tình huống B khác.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 18 | R01-DRAFT-G5_EVENT_REVISION-03 / R01-DRAFT-G5_EVENT_REVISION-03-T02 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi mô tả sự kiện tổng hợp A rồi chuyển sang một tình huống B khác. / Tôi xác nhận câu sau thuộc event mới, không phải sửa event A.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 18 | R01-DRAFT-G5_EVENT_REVISION-03 / R01-DRAFT-G5_EVENT_REVISION-03-T02 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Tôi mô tả sự kiện tổng hợp A rồi chuyển sang một tình huống B khác. / Tôi xác nhận câu sau thuộc event mới, không phải sửa event A.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 19 | R01-DRAFT-G5_EVENT_REVISION-04 / R01-DRAFT-G5_EVENT_REVISION-04-T01 r0 | intent | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một kịch bản giả định có kết quả tra cứu cũ sau khi dữ kiện thay đổi.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 19 | R01-DRAFT-G5_EVENT_REVISION-04 / R01-DRAFT-G5_EVENT_REVISION-04-T01 r0 | mode | STATUS_DISAGREEMENT | A: UNKNOWN / null / []<br>B: KNOWN / "CASE_SPECIFIC" / [] | “Một kịch bản giả định có kết quả tra cứu cũ sau khi dữ kiện thay đổi.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 20 | R01-DRAFT-G5_EVENT_REVISION-04 / R01-DRAFT-G5_EVENT_REVISION-04-T02 r1 | intent | VALUE_DISAGREEMENT | A: KNOWN / "CASE_SPECIFIC" / []<br>B: KNOWN / "OTHER" / [] | “Một kịch bản giả định có kết quả tra cứu cũ sau khi dữ kiện thay đổi. / Tôi yêu cầu xem lại với revision mới; kết quả trước không được coi là hiện hành.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |
| 20 | R01-DRAFT-G5_EVENT_REVISION-04 / R01-DRAFT-G5_EVENT_REVISION-04-T02 r1 | mode | VALUE_DISAGREEMENT | A: KNOWN / "CASE_SPECIFIC" / []<br>B: KNOWN / "OTHER" / [] | “Một kịch bản giả định có kết quả tra cứu cũ sau khi dữ kiện thay đổi. / Tôi yêu cầu xem lại với revision mới; kết quả trước không được coi là hiện hành.” | Reviewers apply different rules to scenario description versus explicit intent; the guideline does not define turn versus conversation unit. | UNRESOLVED |

### Bất đồng chính và đồng thuận cần kiểm tra

- **Event date vị trí 7:** B ghi KNOWN:2025-04-10 dù câu chỉ nói “mốc ngày” cạnh giao lộ; A/UNKNOWN là candidate phù hợp guideline hơn, chờ Research Owner xác nhận.
- **Signal state vị trí 1–2:** câu có màu vàng nhưng taxonomy không có YELLOW_UNCLASSIFIED. UNKNOWN phù hợp hơn B/UNASSESSED vì màu đã được nêu.
- **Intent/mode:** 16 lượt UNKNOWN/CASE_SPECIFIC và lượt 20 CASE_SPECIFIC/OTHER là khác quy tắc, không có đủ căn cứ để chọn khi guideline và approval record chưa hợp nhất.
- **Cùng nhãn nhưng cần review:** signal_state lượt 4 (U1 nói vàng nhấp nháy, U2 nói chưa phân biệt pha); lời khai actual_conduct xung đột; OTHER cho AFTER_LINE; và “qua giao lộ” nhưng chưa rõ thời điểm qua vạch. Không đóng các ca này chỉ vì agreement.

## 6. Phân tích theo 5 nhóm

| Nhóm | Nhận định |
|---|---|
| G1 vàng/vạch | Intended direction STRAIGHT có câu dẫn; không suy ra actual conduct. Generic yellow thiếu enum; lượt 4 có câu U2 làm suy yếu U1, cần quy tắc correction/qualification. |
| G2 đỏ/ngày | 2025-02-10→2025-02-11 và 2025-04-12 gắn qua đính chính rõ. Vị trí 7 không buộc date với event. Qua giao lộ không xác định thời điểm qua stop line. |
| G3 phương tiện | Cả hai giữ vehicle_type UNKNOWN. Số hàng ghế/vị trí người lái là thuộc tính riêng, không được suy từ vehicle_type và hiện chưa có schema slot. |
| G4 nhân chứng | Không ép “dừng/tiếp tục đi” thành STOPPED_BEFORE_LINE/CROSSED_STOP_LINE. Conflict vị trí trước/sau vạch rõ nhưng AFTER_LINE đang được biểu diễn bằng OTHER. |
| G5 event/revision | Event A/B ở lượt 17–18 có event_ref khác, revision 0, đúng source mapping. Stale lookup chỉ nằm trong rationale; chưa có slot dependency/validity. Intent/mode lượt 18/20 chưa được định nghĩa. |

## 7. Chất lượng dataset và leakage

**Điểm mạnh:** synthetic cohort có intended-vs-actual, date correction, missing vehicle, conflicting testimony, event boundary, revision và stale lookup. Raw history/revision được giữ; không có source law chèn vào.

**Hạn chế:** 10 scenario groups/20 turns là development calibration, không đại diện câu hỏi thực. Nhiều câu meta hơn hội thoại tự nhiên. Thiếu enum cho generic yellow, AFTER_LINE, intersection movement, witness alternatives, seat configuration và stale binding. missing_slots không thể gán trước action policy. UNKNOWN cao là thiết kế fixture, không phải phân phối vận hành.

**Leakage:** các package được phân phối theo batch và không có log OS isolation/prospective blindness. Validator xác nhận lượt chỉ tham chiếu history trước và current turn, nhưng không chứng minh người đánh giá không thấy turn sau hoặc output bên kia. B tự khai không dùng A; bằng chứng không độc lập. Không tuyên bố blind review.

## 8. Giới hạn và gate

- Không phải Human IAA, Human Gold, locked test, legal certification, source-use approval hoặc production acceptance.
- Không tính Recall/HitRate/MRR/nDCG vì không có retrieval experiment và adjudicated relevance.
- Legal/source fields giữ REVIEW_REQUIRED; provisions/evidence spans rỗng.
- Giữ D2_PUBLIC_ANSWER_GATE=BLOCKED; P1-02=OPEN; AUTHORIZATION_GATE=PARTIAL; PHASE_0_5=FAIL / NO-GO; HUMAN_GOLD_APPROVAL=NOT_PROVIDED; PRODUCTION_RELEASE_AUTHORIZATION=NOT_PROVIDED.

## 9. Bước tiếp theo

1. Research Owner hợp nhất approval/guideline; khóa intent/mode unit, UNKNOWN/UNASSESSED evidence policy và disagreement process.
2. Research/Schema Owner quyết định các enum/field thiếu; không sửa schema trong hồ sơ này.
3. Sau khi khóa protocol, chỉ định hai người thật và phân phối mù tách biệt có log; yêu cầu rà/gán lại độc lập. AI outputs hiện tại không thể thành Human IAA.
4. Research Owner phân xử candidate; vấn đề pháp luật/nguồn chuyển Legal/Corpus Owner, không dùng majority vote.
5. Chỉ sau source approval mới xem xét relevance labels, splits, Human Gold và retrieval experiment.

## 10. Hashes và tệp đã tạo

- A annotations: 4D5F7AF3908A30DF50F340DBCEDDD180E5C8891484825F10E8EEC88F386234C3
- A report / manifest: F19BB8EAE2EF8F6431F03DE4AE8EE7C6C6118CFAE5F9DE8EEB43C611FB99033B / 35CC3C8F0598F5186014AA3C5BC1501FD5116F06014F35F405800C277F210BCD
- B annotations: 6465CB5F30052E32F3621A147526620EC82F0C6FE3814D12AD05662F3AAC5011
- B report / manifest: 90E5A2A3B1F2D5BF5AC8974FDDCD3CBC29A7EBBA1326A523A5D3C0FE3BEF1526 / 7A45D1763F0A0222F040DC2DCB121F4BF9BF7AED9CD93B5BCA9E7600A202E60C
- Dataset: 6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45
- Schema / validator / agreement.py: C1AA190D6273B165BC7D81E2D04A9DC51A33DA010AF97BFCDC22C1444531CDBD / BEE5376043466C18CD81375F4B0B67843A028BFB997C2A963B7A8A48D2AD2C4E / D384F833AE8BCC142557C714E66EA6E3DA5980019AD3699CA0B25D886412AEC2
- Comparison CSV: B93399A75A3F7F93F17330E043E9CD918D1020AD570DB3B85A081A2983218B36
- Candidate JSON: F604F459E784069DA6975AFE8DDB71D9D7DD76B0FD0646527F64C6F0A991B91F
- Metrics JSON: 269381A4F3F05E0182546446F8A1C4C758BA61939F1BD511D606254DB0FE3338

Năm file được ghi ở workspace root, ngoài nested repository VN-traffic-law. Raw reviewer files, source, tests, Gold và corpus không bị sửa. Manifest chứa đầy đủ hash đầu vào/đầu ra.
