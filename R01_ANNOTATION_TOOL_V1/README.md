# TrafficLaw-QA R01-A — Công cụ gán nhãn dữ kiện hội thoại

## Mục đích và phạm vi

Đây là công cụ Tkinter ngoại tuyến để hiệu chuẩn phát triển trên gói tổng hợp A hoặc B đã được ghim. Mỗi gói gồm 10 hội thoại tổng hợp và 20 lượt. Công cụ chỉ ghi nhận dữ kiện xuất hiện trong lời thoại; không xác minh sự kiện, nguồn luật hoặc thẩm quyền của người đánh giá.

Giao diện tiếng Việt ánh xạ nhãn hiển thị về đúng các enum tiếng Anh trong hợp đồng dữ liệu. Tệp JSON xuất ra giữ nguyên schema v2.1, tên trường, enum, mã mục ẩn danh, lịch sử lượt, sự kiện, revision, SHA-256, giới hạn nguồn và quy tắc tạo tệp độc quyền. Thay đổi giao diện không sửa validator, schema, agreement, gói hiệu chuẩn hoặc dữ liệu.

## Trạng thái và giới hạn

- R01_ANNOTATION_SCHEMA_V2 = REVISION_REQUIRED; giao diện không thay đổi hoặc phê duyệt schema.
- Các bản ghi đều thuộc DRAFT_SYNTHETIC; trạng thái đánh giá ban đầu là UNASSESSED.
- expected_action = UNASSESSED.
- Khả năng trả lời, áp dụng pháp luật, mức độ liên quan và bằng chứng nguồn tiếp tục bị khóa theo hợp đồng.
- source_use_status = NOT_PROVIDED; công cụ không tìm kiếm corpus và không chạy BM25.
- Không tạo Human Gold, locked test, phê duyệt pháp lý, relevance label đã phân xử hoặc kết quả nghiên cứu.
- D2_PUBLIC_ANSWER_GATE = BLOCKED, P1-02 = OPEN, AUTHORIZATION_GATE = PARTIAL, PHASE_0_5 = FAIL / NO-GO, PRODUCTION_RELEASE_AUTHORIZATION = NOT_PROVIDED.
- Danh tính và vai trò do người đánh giá tự khai; công cụ không xác thực người dùng hoặc việc bổ nhiệm.

## Khởi chạy

Môi trường được ghi nhận trong manifest: Python 3.13.9, jsonschema 4.25.1, Ruff 0.15.8 và Tkinter khả dụng. Công cụ không thêm thư viện, dịch vụ mạng hoặc cơ sở dữ liệu.

Trong PowerShell:

~~~powershell
Set-Location 'E:\NCKH\CuocThi2_2026\R01_ANNOTATION_TOOL_V1'
python annotation_app.py
~~~

Nếu thiếu jsonschema, cài phiên bản tương thích đã được quản lý trong môi trường dự án trước khi khởi chạy.

## Quy trình người đánh giá

1. Chọn **Mở gói A/B** và mở đúng calibration_package.json được phân công. Công cụ kiểm tra gói, dataset, báo cáo nguồn, khóa source-use, thứ tự sự kiện/revision, lịch sử và SHA-256 trước khi hiển thị nội dung.
2. Nhập mã người đánh giá và vai trò được phân công. Các ô này luôn để trống khi bắt đầu và không được điền lại từ bản nháp.
3. Chọn **Bắt đầu gán nhãn**. Khung trái chỉ hiển thị lịch sử đến lượt hiện tại và câu nói hiện tại; khung phải chứa biểu mẫu dữ kiện. Mã mục, mã sự kiện và mã hội thoại nội bộ không được đưa lên màn hình.
4. Ghi nhận từng trường dựa trên lời thoại:
   - **Đã xác định (KNOWN)**: nhập/chọn giá trị được nói ra và chọn ít nhất một tham chiếu lời thoại đang hiển thị. Giá trị vẫn được đánh dấu REPORTED_ONLY, chưa được xác minh bên ngoài.
   - **Chưa rõ (UNKNOWN)**: giá trị được lưu là null; không nhập false, số không hoặc một nhận định phủ định để thay thế.
   - **Mâu thuẫn (CONFLICT)**: thêm từng báo cáo dưới dạng hàng riêng; mỗi hàng cần giá trị và tham chiếu lời thoại đang hiển thị. Ít nhất hai báo cáo khác nhau phải được giữ lại.
   - **Không áp dụng (NOT_APPLICABLE)**: giá trị là null và cần có lý do.
   - **Chưa đánh giá (UNASSESSED)**: không ghi giá trị hoặc tham chiếu.
5. Với **Thông tin còn thiếu**, có thể chọn nhiều trường. Các danh sách chọn giá trị chỉ chứa enum của hợp đồng; giao diện dùng nhãn tiếng Việt và xuất lại enum gốc.
6. Dùng **Lượt trước** / **Lượt tiếp** để di chuyển. Có thể kiểm tra lượt hiện tại hoặc lưu bản nháp. Lưu và nộp đều tạo tệp JSON mới theo chế độ không ghi đè.
7. Để tiếp tục bản nháp, chọn **Tiếp tục bản nháp**, sau đó chọn lại đúng gói A/B đã ghim. Nhập lại mã và vai trò thực tế trước khi tiếp tục.
8. Chỉ nộp khi đủ 20 lượt và tất cả kiểm tra cấu trúc/ngữ nghĩa đạt. Giữ riêng hai bản nộp độc lập cho đến khi cả hai người đánh giá hoàn tất.

Tham chiếu dùng dạng U1, U2, … và chỉ được chọn từ phần hội thoại đang thấy ở lượt đó. Ngày trong lời thoại vẫn là dữ kiện được báo cáo, không phải ngày đã được xác minh độc lập.

## Hướng dẫn và bảo vệ dữ liệu

Nút **Trợ giúp** trong ứng dụng giải thích năm trạng thái, cách xử lý lời khai mâu thuẫn, tham chiếu hội thoại, lưu bản nháp và các giới hạn của công cụ.

Gói đầu vào chỉ được đọc. Bản nháp/bản nộp được ghi vào đường dẫn người dùng chọn và write_json_exclusive từ chối ghi đè tệp có sẵn. Không mở gói dữ liệu gốc bằng trình soạn thảo tổng quát trong quá trình đánh giá. Cần dùng tài khoản, thư mục và ACL riêng cho từng người đánh giá; riêng Tkinter không thực thi cách ly hệ điều hành.

Mã mục ẩn danh là bí danh xác định được tạo từ SHA-256, không phải ẩn danh mật mã. Người có gói đầu vào có thể khôi phục đối chiếu. Chỉ Research Owner được giữ quyền truy cập bảng đối chiếu vận hành.

## Chế độ dòng lệnh

Các lệnh này phục vụ kiểm tra tệp ngoại tuyến; --preview chỉ hiển thị lượt đầu và lịch sử của lượt đó:

~~~powershell
python annotation_app.py --check-package '..\R01_ANNOTATION_CALIBRATION\reviewer_a\calibration_package.json'
python annotation_app.py --preview '..\R01_ANNOTATION_CALIBRATION\reviewer_a\calibration_package.json'
python annotation_app.py --validate-export 'C:\path\to\reviewer-export.json' --source-package 'C:\assigned\calibration_package.json'
~~~

--check-package in kết quả máy đọc cùng thông tin gói và SHA-256. --validate-export chỉ kiểm tra hợp đồng dữ liệu; kết quả hợp lệ không phải Human Gold, phê duyệt pháp lý, xác minh corpus hay nghiệm thu E2E.

## Agreement và kiểm thử

Sau khi có hai bản nộp thực tế, Research Owner có thể tạo báo cáo agreement trên máy được kiểm soát:

~~~powershell
python agreement.py 'C:\reviewer-a\submitted.json' 'C:\reviewer-b\submitted.json' --output 'C:\owner-only\agreement-report.json'
~~~

Lệnh chỉ chấp nhận bản A và B hoàn chỉnh gắn với đúng gói đầu vào cùng hai ID người đánh giá khác nhau. Báo cáo thống kê raw agreement và Cohen's Kappa theo từng trường; missing_slots chỉ có raw agreement do đây là trường đa nhãn. Kappa trên tập hiệu chuẩn nhỏ chỉ có tính mô tả, không xác lập chân lý, tính đúng pháp lý hoặc Human Gold. Các fixture đồ chơi chỉ chạy trong unit tests.

Chạy bộ kiểm thử hiện hữu và Ruff:

~~~powershell
python -m pytest -p no:cacheprovider test_annotation_validator.py test_agreement.py
python -m ruff check .
~~~

Các kiểm tra này xác minh validator, quy tắc dữ liệu và công thức agreement. Chúng không thay thế kiểm thử giao diện thủ công, hai lượt đánh giá thực tế hoặc phê duyệt riêng.

## Dữ liệu ghim

- Readiness report SHA-256: D1E705CA370FE79D218FEBAD69E4E97373B8F52008F02A55AE4CD63497886F00
- Calibration package manifest SHA-256: 994BE5571EB4C8BE5CF14AB0FBAA8E171BD6EFC9FD62EEBFB0C03653282AA949
- Dataset SHA-256: 6AE943A9395F36D911270A5B291666AD608D58F562E9AA27DA378D536CDF2F45
- Reviewer A package SHA-256: 85A64AB44B7D54B127963079673553B65782E06BAB19E8940D5C556DA729671F
- Reviewer B package SHA-256: 837DC348FEDC3C1E5064F8B08031247E523B897A05030EF77157CE40FF012CFB
- Source evidence report SHA-256: FE1472A3E1A535F39BAF95FF7607926E321C194978A7CE51252F03FB05FB110C
