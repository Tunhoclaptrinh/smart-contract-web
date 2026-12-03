# Báo cáo TV3 – năm màn ký trên web

Ngày cập nhật: 03/12/2026. Repo `btl-frontend`, nhánh `feat/signing-five-screens`. Kết quả kiểm tra trước PR và các điểm cần xử lý được ghi tại `docs/bao-cao/signing-five-screens/PR.md`.

## Kết quả theo yêu cầu

Đã có đủ năm màn, nối gateway/backend ký hiện có. Người dùng đã cho phép bổ sung thành phần nền còn thiếu. Không sửa repo CodeCash hoặc backend trong công việc này.

| Màn         | Đường dẫn                                | Chức năng                                                                                                                                                                |
| ----------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vị trí ký   | `/contracts/:contractId/sign-positions`  | PDF thật; chuyển trang, thu phóng, kéo/vẽ/đổi kích thước vùng ký; chọn người ký; kiểm tra chồng lấn; xem trước; lưu tọa độ chuẩn hóa rồi tạo phiên ký                    |
| Trình tự ký | `/contracts/:contractId/signing`         | Danh sách người ký theo thứ tự backend; trạng thái và thời điểm ký; chỉ bật nút khi tới lượt; tooltip khi chưa tới lượt; tải lại định kỳ                                 |
| Cách ký     | `/contracts/:contractId/signing/:stepNo` | Chọn USB/VNPT/Viettel mô phỏng; xem PDF, vùng ký và SHA-256 trước khi ký; gửi idempotency key; phân biệt ký xong với đang chờ nhà cung cấp                               |
| Thiết bị    | `/device?session=:id&step=:n`            | Tải thử thách đúng phiên/lượt; hiển thị mã và hạn; nhập bốn số; báo sai mã/hết hạn; chờ backend xác nhận chữ ký sau khi mã được duyệt                                    |
| Xác minh    | `/verify/:contractId?`                   | Chọn phiên; yêu cầu xác minh bất đồng bộ; kết quả từng chữ ký, toàn vẹn, chứng thư, thu hồi, dấu thời gian; tải PDF; xuất bằng chứng JSON; kiểm tra PDF cục bộ theo hash |

Thêm `/signing` làm điểm vào, menu Ký hợp đồng/Xác minh chữ ký; nút chuyển sang ký ở trang rà soát hợp đồng khi `AGREED`; `/public/verify` không cần đăng nhập.

## Những tệp thay đổi

- `src/features/signing/pages/*`: năm màn chính, trang danh sách và xác minh công khai; CSS chuyển từ CodeCash.
- `components/*`, `hooks/*`, `lib/*`, `types.ts`: chuyển trình chỉnh vùng ký và thành phần hiển thị từ CodeCash; bổ sung xử lý API và PDF.
- `api.ts`, `transport.ts`, `api/signingConfig.api.ts`: kiểu truyền tải và adapter API. Thứ tự ký, trạng thái, quyền và kết quả xác minh vẫn do server quyết định.
- `src/shared/ui/{ContractSideLayout,ContractPreviewPane,WizardStepper,PdfPageImage,SignaturePlacementPreview,DemoSignatureMarks,WorkflowContext}*`: thành phần nền bổ sung theo yêu cầu người dùng; không sửa các thành phần nền khác.
- `src/router.tsx`, `src/shared/layout/navConfig.ts`: route lazy, menu và quyền.
- `src/features/contracts/pages/ContractReviewPage.tsx`: chỉ thêm nút đi vào luồng ký.
- `src/locales/{vi,en}/signing.json`: chữ giao diện; đồng bộ khóa dịch.
- `package.json`, `pnpm-lock.yaml`: thêm `pdfjs-dist@6.5.438`. Lockfile gồm các gói canvas phụ thuộc của PDF.js và peer dependency tương ứng.
- `api.test.ts`, `pages/signing-pages.test.tsx`: kiểm thử API và tương tác.
- `test/seed-browser.mjs`, `test/browser-signing.mjs`: tạo hợp đồng thử nghiệm và chạy Chrome desktop/mobile qua backend thật.

Hai lỗi đã sửa khi tích hợp: lưu vùng ký phải dùng đúng PDF đang xem; tác vụ refresh khi focus/đổi kích thước không được sinh PDF mới và làm mất vùng đang chỉnh. Có kiểm thử hồi quy cho việc giữ mã PDF.

## Đối chiếu CodeCash và khác biệt do API

Nguồn nằm tại `../codecash/apps/web/src/`. Các CSS được chép và chỉ chuẩn hóa định dạng. Giữ trình chỉnh vùng ký, thanh trang/zoom, danh sách người ký, bản xem trước, bố cục PDF cạnh thao tác và kiểu thẻ chữ ký.

| Nguồn cũ                                                                                                                                                                        | Đích                                                             | Khác biệt và lý do                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `features/signing/pages/SignaturePositionsPage.tsx`                                                                                                                             | cùng đường dẫn trong `src`                                       | API service mới, quyền, trang kế tiếp là trình tự ký vì hợp đồng đã AGREED                                                                                                                                                          |
| `pages/SigningFlowPage.tsx` và CSS                                                                                                                                              | cùng tên                                                         | Đọc session thật; nút chưa tới lượt bị disable; không gọi API hủy chưa tồn tại; tiền dùng Money/VND; trạng thái có hiệu lực đọc từ hợp đồng                                                                                         |
| `pages/SigningMethodPage.tsx` và CSS                                                                                                                                            | cùng tên                                                         | Giữ thẻ chọn phương thức, xem PDF và vị trí; thay quy trình gửi/confirm cũ bằng API sign trả 200/202; thêm lựa chọn mã thiết bị; không hiển thị lịch sử phương thức giả                                                             |
| `pages/DevicePage.tsx`, `device/DevicePanel*`                                                                                                                                   | cùng tên                                                         | Service mới chỉ cung cấp challenge bốn số; không có API PIN sáu số, thiết bị USB, chứng thư, danh sách giao dịch thiết bị như CodeCash. Giữ khung thiết bị và thông tin yêu cầu; thêm chọn phiên/lượt; hiện rõ phần chưa có dữ liệu |
| `pages/SignatureVerificationPage.tsx` và CSS                                                                                                                                    | cùng tên                                                         | API verification tạo job rồi đọc trạng thái; chỉ hiển thị bằng chứng server trả; xuất kết quả JSON thay API signature bundle không tồn tại; kiểm tra file qua hash thay kết luận bằng cách tìm chuỗi trong PDF                      |
| `components/Positions{Alerts,CanvasCard,Sidebar}`, `PageSurface`, `PagerBar`, `SlotListCard`, `LayoutProblems`, `SignatureBlock`, `DraftPageContent`, `SignedPreviewModal`, CSS | cùng tên                                                         | Giữ cấu trúc; thay API, quyền, i18n; WITH_TITLE giữ hiển thị nhưng disable do backend chưa lưu chức danh/kiểu trình bày                                                                                                             |
| `hooks/useSlotEditor.ts`, `hooks/useCanvasView.ts`, `lib/{signature-layout,signer-placement,helpers,methods,tone}.ts`, `signingTokens.css`                                      | cùng tên                                                         | Giữ thao tác kéo, resize, bàn phím, zoom; đổi import và tọa độ service                                                                                                                                                              |
| `shared/ui/{ContractSideLayout,ContractPreviewPane,WizardStepper,SignaturePlacementPreview,DemoSignatureMarks,WorkflowContext}*`                                                | cùng đường dẫn mới                                               | Giữ bố cục/component; preview dùng API tài liệu/session hiện có                                                                                                                                                                     |
| `shared/ui/PdfPageImage.tsx`                                                                                                                                                    | cùng tên                                                         | Backend mới không có endpoint ảnh từng trang; PDF.js dựng canvas từ PDF được tải bằng bearer token                                                                                                                                  |
| `features/signing/api/*`, `types.ts`                                                                                                                                            | `api.ts`, `transport.ts`, `api/signingConfig.api.ts`, `types.ts` | Tách kiểu service và kiểu UI; API cũ không tương thích microservices                                                                                                                                                                |
| `DigitizeReviewPage`, `ExtractionPanel`, `MilestoneEditor`, `ContractRulesPanel`, digitization API                                                                              | không chuyển trong TV3                                           | Thuộc TV2, đã có feature contracts                                                                                                                                                                                                  |
| `SigningSubject`                                                                                                                                                                | khối hash/tài liệu đóng băng trong màn cách ký                   | Endpoint smart-contract cũ không tồn tại; không dựng giả dữ liệu snapshot                                                                                                                                                           |
| `RemoteWaiting`, `device/useSigningDevice`, `SigningDeviceDock`, device API cũ                                                                                                  | trạng thái chờ trong màn cách ký và DevicePanel mới              | Backend không có endpoint device session, stream, resend hoặc hủy giao dịch như CodeCash                                                                                                                                            |

Chưa chạy bản CodeCash để chụp đối chiếu cạnh nhau; đối chiếu dựa trên mã nguồn. Ảnh bản mới được chụp tự động ở 1280 và 390 px. Đây chưa phải bằng chứng rằng toàn bộ pixel và tất cả chức năng backend cũ giống hệt nhau.

## Kiểm thử đã thực hiện

- Kiểm thử riêng TV3: API và tương tác cho đủ năm màn, mỗi màn ít nhất năm ca. PDF.js được thay bằng mock trong Vitest; JSON nghiệp vụ vẫn đi qua MSW.
- Toàn bộ frontend: 53 tệp test, 356 ca đạt. Riêng TV3: 39 ca (12 API + 27 giao diện/hàm thuần). Coverage theo cấu hình repo: statements 79,73%, branches 69,40%, functions 81,63%, lines 81,10%; không đại diện cho riêng toàn bộ mã TV3.
- Typecheck, ESLint và production build đã đạt.
- Chrome thật + gateway local, hợp đồng kiểm tra cuối `B010-2026-0006`: tạo hợp đồng GOODS_SUPPLY, hai bên thống nhất; chủ hợp đồng mở PDF và đặt hai vùng; lưu/tạo session; bên mua ký; nhà cung cấp ký; chạy verification tới VERIFIED. Không dùng MSW trong kịch bản này.
- Kiểm tra cả 1280 px và 390 px cho năm màn và trang công khai: không có lỗi JavaScript hoặc tràn ngang toàn trang.
- Màn thiết bị được kiểm thử MSW cả mã đúng và sai. Backend local hiện không có simulator, nên chưa xác nhận thành công mã thiết bị trong kịch bản Chrome tích hợp.
- `pnpm check` chưa xanh toàn bộ: dừng ở `format:check`, báo hơn 300 tệp cũ ngoài phạm vi thay đổi. Không chạy formatter lên toàn repo. Các tệp mới/sửa được format và kiểm tra riêng.

## Cách mở và test thủ công

Nếu backend và frontend đang chạy, mở `http://127.0.0.1:5175/signing`.

Nếu cần bật lại backend, trong PowerShell:

```powershell
Set-Location D:\btl\btl-backend
$env:GATEWAY_PUBLISH_PORT = "3400"
$env:WEB_ORIGIN = "http://127.0.0.1:5175"
docker compose -f compose.yaml up -d --build --wait
```

Mở terminal khác cho frontend:

```powershell
Set-Location D:\btl\btl-frontend
corepack pnpm install --frozen-lockfile
$env:VITE_API_PROXY = "http://127.0.0.1:3400"
corepack pnpm exec vite --host 127.0.0.1 --port 5175 --strictPort
```

1. Đăng nhập chủ hợp đồng. Chọn hợp đồng đã được hai bên thống nhất (`AGREED`), bấm **Đặt vị trí và bắt đầu ký**. Có thể nhập mã hợp đồng từ menu Ký hợp đồng.
2. Đọc PDF. Chọn người thứ nhất, bấm hoặc kéo trên giấy để tạo ô. Chọn người thứ hai rồi tạo ô khác, tránh chồng nhau và tránh che nội dung. Dùng Vừa trang nếu vùng cuối trang chưa nhìn thấy.
3. Bấm **Xem trước và xác nhận**, rồi **Lưu vị trí ký và tiếp tục**. PDF và vị trí được đóng băng khi tạo session.
4. Bấm **Ký ngay** ở lượt bên mua. Chọn USB mô phỏng; giữ lựa chọn xác nhận thiết bị ở trạng thái tắt nếu backend chưa có simulator. Bấm **Ký hợp đồng**.
5. Đăng xuất, đăng nhập nhà cung cấp được chỉ định. Vào cùng hợp đồng, bấm ký ở lượt tiếp theo. Trước khi bên mua ký xong, nút này phải disable và có tooltip.
6. Vào Xác minh chữ ký, chọn hợp đồng, bấm **Xác minh chữ ký**. Chờ kết quả của server. Đọc nhãn mô phỏng và các chỉ báo thu hồi/dấu thời gian; không suy diễn VERIFIED thành chứng thư thương mại hợp lệ.
7. Tải PDF, thử chọn tệp tại khu kiểm tra file. Hệ thống tính SHA-256 trong trình duyệt rồi gọi tra cứu công khai. Tệp khác hoặc bị sửa không được coi là hợp lệ.
8. Nếu backend đã cấu hình simulator, bật lựa chọn xác nhận thiết bị trước khi ký. Theo liên kết Mở thiết bị ký, đối chiếu và nhập mã bốn chữ số. APPROVED chỉ là duyệt mã; chữ ký phải được server ghi nhận SIGNED sau đó.

Các hợp đồng mà kịch bản tự động đã ký đủ chỉ dùng xem lại; muốn thử ký từ đầu cần hợp đồng AGREED mới.

## Lặp lại kiểm thử và tạo dữ liệu

Từ `btl-frontend`:

```powershell
corepack pnpm exec vitest run src/features/signing
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm build
```

Test độc lập dùng MSW theo API: không cần Docker, có các ca chưa tới lượt, tài liệu thay đổi, sai mã, thiếu simulator, hash không hợp lệ. Đây là cách fake data dành cho phát triển giao diện, không bật mock khi demo tích hợp.

Tạo hợp đồng mới và chạy Chrome qua backend thật (cần backend/frontend đang bật, Chrome, collection Newman và dependency newman trong repo backend-signing):

```powershell
node src/features/signing/test/seed-browser.mjs
node src/features/signing/test/browser-signing.mjs
```

Kịch bản tạo một hợp đồng thử nghiệm thật trong database local, không reset dữ liệu cũ. Có thể cấu hình `TV3_API_URL`, `TV3_WEB_URL`, `SEED_PASSWORD`, `CHROME_BIN`, `TV3_BROWSER_DATA_DIR` qua môi trường. Không ghi token/mật khẩu vào báo cáo.

Ảnh và kết quả được lưu trong `../.local-backups/signing-browser/signing-ui-evidence/`. Không commit thư mục này, file log, Chrome profile hoặc token. Các lần kiểm tra trước có ảnh trong `D:\btl\.local-backups\signing-ui-evidence`.

## Giới hạn và bàn giao

- Đáp ứng năm màn TV3 và demo ký trực tiếp bằng hai bên trên backend hiện tại.
- Thiết bị là mô phỏng challenge bốn số theo API mới. PIN/USB thật, chứng thư nhà cung cấp và thao tác hủy/resend giao dịch cần backend bổ sung; không giả thành công ở frontend.
- Backend chưa cung cấp vùng văn bản/khối tên cho kiểm tra vị trí tự động. Người dùng phải kiểm tra nội dung PDF; service vẫn kiểm tra tọa độ, số trang và chồng lấn.
- Nút hủy phiên và kiểu có chức danh vẫn hiện nhưng bị disable với lý do, vì API tương ứng chưa có.
- Chữ ký/con dấu vẽ trên preview có nhãn mẫu; không thay đổi PDF tải về. Bằng chứng ký được backend lưu và xác minh riêng theo hash/proof.
- Các thành phần shared vừa bổ sung cần được tách sang PR phần nền nếu nhóm tiếp tục áp dụng cổng `check:base` chỉ cho phép sửa phần nền trên nhánh `core/*`. Không chỉnh script kiểm tra để né quy tắc.

## Cập nhật thông báo dễ hiểu

- Dịch trạng thái chứng thư: NOT_CHECKED thành “Chưa kiểm tra chứng thư số”; VALID/REVOKED/EXPIRED có thông báo riêng, không nhầm “chưa kiểm tra” thành “không hợp lệ”.
- Bổ sung thông báo tiếng Việt kèm hướng xử lý cho các mã lỗi ký, tài liệu, chứng thư, thiết bị và xác minh của service; giữ cùng bộ khóa tiếng Anh.
- Lý do xác minh và trạng thái mới chưa được hỗ trợ có thông báo dự phòng bằng ngôn ngữ giao diện, không hiển thị mã kỹ thuật thô. Không thay mã hoặc trạng thái trong API và bằng chứng JSON xuất ra.
- Kiểm tra cập nhật: 44 ca thuộc TV3 và kiểm tra khóa dịch đạt; typecheck, ESLint và format phần sửa đạt. Chrome với backend thật xác nhận NOT_CHECKED và SIGNING_NOT_FOUND không còn hiện trực tiếp ở chiều rộng 1280/390 px, không có lỗi JavaScript hoặc tràn ngang.
- Ảnh kiểm chứng: `../.local-backups/signing-browser/signing-messages-evidence/`.

## Cập nhật tạo phiên ký và sửa lỗi trình tự ký

- Thêm trang `/signing/new` và nút **Tạo phiên ký** trên `/signing`. Trang mới liệt kê hợp đồng `AGREED` bằng bộ lọc và phân trang của server; có đường vào trình đặt vị trí ký. Phiên chỉ được tạo sau bước xem trước/xác nhận, không tạo ngay khi mở trang chọn hợp đồng.
- Khi chưa có session, trang trình tự có nút đi tới tạo phiên, kèm mã hợp đồng đang mở. Trang vị trí ký có đường quay về chọn hợp đồng, và có nút mở trình tự nếu tài liệu đã đóng băng.
- Xác định bốn session `FAKE-C-001` đến `FAKE-C-004` còn lưu trong signing-service nhưng thiếu hợp đồng tương ứng trong contract-service hiện tại. Không xóa hoặc tự tạo lại dữ liệu này.
- Tách API đọc trình tự khỏi việc tải/đọc PDF. Session cũ được hiển thị lịch sử từ snapshot đã lưu và khóa ký tiếp nếu nguồn hợp đồng trả 404; lỗi 403/5xx vẫn được xử lý như lỗi thật, không thay bằng dữ liệu mẫu. PDF bị thiếu không chặn toàn bộ trình tự.
- Kiểm tra: 53 ca liên quan TV3/khóa dịch đạt; typecheck, lint và build đạt. Chrome chạy từ nút Tạo phiên ký tới ký đủ hai bên và xác minh thành công với hợp đồng `B010-2026-0007`, ở 1280/390 px.
- Kiểm chứng riêng Chrome: `FAKE-C-002` xem được trình tự và không thể ký tiếp; hợp đồng chưa có session có nút tạo; trang tạo phiên mở được. Không lỗi JavaScript hoặc tràn ngang. Ảnh nằm tại `../.local-backups/signing-browser/signing-recovery-evidence/`.

## Đợt đối chiếu lại năm màn với CodeCash

Mục này cập nhật và thay thế các ghi chú cũ về việc chưa chuyển RemoteWaiting, SigningSubject, Dock và việc nút gợi ý chỉ xóa vị trí.

| Màn         | Đã giữ/bổ sung theo mã nguồn CodeCash                                                                                                                                                                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vị trí ký   | Giữ toàn bộ workspace PDF, thanh trang/zoom, chọn người ký, kéo/resize/bàn phím, cảnh báo và hộp xem trước. Khôi phục “Điền vị trí ký mẫu” bằng `documentSlots`, `signerAnchors`, `assertSlots` từ `apps/api/src/domain/signing-layout.ts`; dùng đúng hình học PDF đang xem, không sinh PDF khác khi gợi ý.                                                        |
| Trình tự ký | Giữ khung PDF cạnh nội dung, thanh bước, thông tin hợp đồng, từng người và trạng thái/thời điểm/phương thức, các nút điều hướng. Giữ cách xử lý phiên mẫu cũ chỉ xem và nút chờ tới lượt bị vô hiệu hóa.                                                                                                                                                           |
| Cách ký     | Khôi phục `SigningSubject` với mã băm PDF và bộ luật trong snapshot; `RemoteWaiting` với biểu tượng phương thức, mã đối chiếu, thời gian còn lại, dữ liệu giao dịch, hướng dẫn và hành động. Chép nguyên CSS RemoteWaiting. Nút điện thoại mờ khi chưa có yêu cầu, sáng khi chờ; mở panel thiết bị và QR như CodeCash.                                             |
| Thiết bị    | Khung điện thoại toàn màn hình bên ngoài AppLayout, thanh thiết bị, trạng thái chờ, chứng thư và lịch sử; tự tìm challenge đang chờ của đúng người dùng; hiển thị yêu cầu/tên tài liệu/mã/hash/hạn/countdown, nút xác nhận/từ chối và màn hoàn tất. Giữ form chọn phiên thủ công ở dưới làm đường vào bổ sung.                                                     |
| Xác minh    | Khôi phục banner hiệu lực từ trạng thái/thời điểm hợp đồng thật, nút tới thực hiện hợp đồng, thẻ chữ ký có huy hiệu và cảnh báo, tooltip độ tin cậy, panel TechnicalDetails với fingerprint/basis/chứng thư; xuất cả proof công khai thay vì chỉ tóm tắt trạng thái. Giữ trạng thái job xác minh riêng để không nhầm hiệu lực hợp đồng với tính hợp lệ của chữ ký. |

### Tệp chuyển hoặc thêm trong đợt này

- `components/{SigningSubject,RemoteWaiting,SignatureCard}.tsx`, `RemoteWaiting.module.css`: các khu vực của CodeCash được nối với session/verification API hiện tại.
- `device/{IdleDevicePanel,SigningDeviceDock,useSigningDevice}.tsx/ts` và `SigningDeviceDock.module.css`: idle/certificate/history, tự tìm yêu cầu, dock và QR. `DevicePanel.tsx` giữ các vùng và lớp CSS gốc; mã bốn số thay cho PIN sáu số vì đó là API mới.
- `lib/default-slots.ts`: chuyển nguyên thuật toán gợi ý trên trang PDF và kiểm tra hình học từ CodeCash; bỏ phụ thuộc Nest ở frontend. Service vẫn kiểm tra lại khi lưu/tạo phiên.
- `pages/DevicePage.tsx`, router: mở như ứng dụng thiết bị riêng theo bản gốc, vẫn qua RequireAuth và quyền signing:sign.
- `pages/SignatureVerificationPage.tsx`: dùng SignatureCard và khôi phục hành động/khối thông tin còn thiếu; `SigningMethodPage.tsx`: nối trạng thái chờ và dock.
- Kiểu dữ liệu bổ sung chỉ mô tả các trường thật đã có ở API: snapshot ruleSet, proof công khai, trạng thái người ký ở session summary. Không tạo chứng thư hoặc kết quả ký giả trong ứng dụng.

### Những khác biệt cần giữ vì API mới

- Gợi ý vị trí không phải OCR. Backend chưa cung cấp vùng chữ/khối tên thì vẫn hiện cảnh báo kiểm tra thủ công; người dùng phải đọc PDF và xác nhận. Thuật toán chỉ tránh các vùng đã biết, không tuyên bố chắc chắn không che chữ khi thiếu dữ liệu.
- Không có API USB thật, PIN sáu số, chứng thư thiết bị, hủy/resend giao dịch. Giữ vùng chứng thư và các nút tương ứng nhưng hiện “Chưa có dữ liệu”/vô hiệu hóa có giải thích; xác nhận thật của API demo dùng bốn số.
- Chỉ báo “đã xác nhận mã” không đồng nghĩa SIGNED. Màn hoàn tất chỉ xuất hiện sau khi session do backend trả về đã SIGNED.
- Chứng thư EXPIRED/REVOKED không được mang huy hiệu chữ ký hợp lệ dù byte chữ ký khớp. NOT_CHECKED vẫn là “Chưa kiểm tra chứng thư số”, không được coi là chứng thư thương mại đã xác thực.
- Giao dịch gần đây của backend mới là session summary, không có danh sách transaction độc lập; giao diện ghi đúng “Các phiên ký gần đây”.
- QR chỉ chứa URL thiết bị/session/step, không chứa token hoặc mật khẩu. Máy chủ vẫn xác thực tài khoản khi mở liên kết.

### Bằng chứng và kiểm tra

- 10 tệp CSS của TV3 tương đương nội dung CodeCash khi bỏ khoảng trắng, gồm CSS trang, positions, shared, tokens, RemoteWaiting, DevicePanel và SigningDeviceDock. Kết quả kiểm tra: `D:\btl\.local-backups\signing-css-comparison.json`.
- Thống kê đối chiếu toàn thư mục đã lưu tại `D:\btl\.local-backups\signing-codecash-diff-stat.txt`. Phần xóa DigitizeReview/ExtractionPanel/MilestoneEditor/ContractRulesPanel là phạm vi TV2; khác biệt API/types/test đã nêu trong bảng đối chiếu.
- Đã đọc hướng dẫn khởi chạy CodeCash. Không chạy hệ thống cũ cần ghi MongoDB/cache trong workspace chỉ đọc; đối chiếu dựa trên mã và CSS. Chưa có ảnh cũ và mới cạnh nhau, không tuyên bố khớp từng pixel.
- Bộ test toàn frontend: 53 tệp, 373 ca đạt, với `--maxWorkers=2` sau lần chạy song song mặc định bị benchmark timeout khi Docker vừa khởi động. Không sửa benchmark/ngưỡng. Coverage cấu hình của repo: statements 80,40%, branches 69,40%, functions 82,44%, lines 81,87%.
- Sau bổ sung gợi ý vị trí: bộ kiểm thử TV3 + khóa dịch có 60 ca đạt; typecheck, lint và production build đạt. Format phần sửa đạt; lỗi format cũ ở ngoài TV3 vẫn chưa xử lý.
- Chrome desktop/mobile: luồng ký thật đã chạy với `B010-2026-0008` và `B010-2026-0010`; ảnh ở `../.local-backups/signing-browser/signing-ui-evidence/`.
- Các ảnh có tiền tố `mock-device-` dùng phản hồi 202/challenge/APPROVED giả chỉ trong Chrome để kiểm tra khung chờ, dock, QR, màn nhập mã và trạng thái chờ sau duyệt. Sau đó đã tắt interception, tải lại và ký đủ hai bên bằng backend thật. Không coi ảnh này là bằng chứng simulator/chứng thư thật đã hoạt động. Báo cáo lần đó: `result-mock-device-B010-2026-0010.json` (`mockDeviceScreens: true`).
- Để chụp lại các trạng thái giả phục vụ kiểm tra giao diện: tạo fixture bằng `node src/features/signing/test/seed-browser.mjs`, đặt `$env:TV3_VISUAL_DEVICE_MOCK="1"`, chạy `node src/features/signing/test/browser-signing.mjs`. Mặc định không bật giả lập thiết bị.

Kiểm chứng cuối: hợp đồng `B010-2026-0011` đã chạy qua cả đặt ô thủ công và Điền vị trí ký mẫu, tạo phiên, ký hai bên và xác minh bằng backend thật. Báo cáo `result.json` có `mockDeviceScreens: false`; mọi màn ở 1280/390 px đều không tràn ngang và không lỗi JavaScript.

## Đổi tên hiển thị dữ liệu kiểm thử

- Các tên cũ đúng mẫu `Newman TV3 <UUID>` được hiển thị thành tên hợp đồng tiếng Việt theo mã hợp đồng: cung cấp thiết bị văn phòng, máy tính/phụ kiện, thiết bị mạng, máy chủ, lưu trữ, máy in/vật tư, thiết bị hội nghị, linh kiện công nghệ, thiết bị an ninh, thiết bị điện.
- Áp dụng cho danh sách hợp đồng, tiêu đề trang rà soát, danh sách và trình tự ký, danh sách xác minh, trang chọn hợp đồng tạo phiên và màn thiết bị. Không đổi các tên do người dùng tự nhập.
- Đây là nhãn hiển thị cho bản ghi đã ký; tên trong snapshot/PDF cũ và bằng chứng được giữ nguyên để không làm thay đổi tài liệu đã được ký. Bộ kiểm thử tạo mới dùng tên hợp đồng thật ở trường title ngay từ API, không thêm tiền tố Newman hoặc UUID vào tên.
- Kiểm tra: 87 ca liên quan đạt; typecheck/lint/format phần sửa đạt. Chrome xác nhận dropdown xác minh, danh sách ký và danh sách hợp đồng không còn hiện tên Newman ở 1280/390 px. Newman kiểm tra phiên bản collection mới có 58 assertion đạt.
