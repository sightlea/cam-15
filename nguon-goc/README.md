# Cảm.

Website sưu tập thẻ thể thao. Giữ nguyên ID dự án, xác thực ChatGPT và binding D1 DB.

Migration 0006 bổ sung các bảng cam_*. Lần truy cập đầu tiên lấy toàn bộ số dư từ game_wallets dưới dạng số nguyên phần trăm bánh bao. Một transaction so khớp từng tài khoản, ghi biên nhận cam_release rồi đóng sổ đầu kỳ. Mọi phát sinh sau đó được ghi riêng trong cam_entries. Các bảng cũ được bảo toàn để đối chiếu. Bảng xếp hạng chỉ đọc hoạt động trong hệ thống mới.

Lịch thi đấu dùng công cụ refresh_football đã có. Thẻ được biên tập theo mùa 2023/24. Danh mục, nguồn, câu hỏi và khóa đáp án nằm trong lib/catalog.ts và lib/quiz-keys.ts. Mã sự kiện, điều kiện nhận và quà tặng nằm trong lib/account.ts.

Migration 0007 lưu logo hai đội cùng từng trận và ghi số ngày tích lũy đã dùng cho từng thẻ. Các thẻ đã sở hữu có chi phí mặc định bằng 0. Ngày tích lũy tính từ các lần điểm danh trên Cảm. và được giữ qua tháng mới. Mỗi lần mở thẻ đều kiểm tra điều kiện và ghi nhận trong một lệnh SQL. Quy tắc mở thẻ nằm trong lib/collection-rules.ts. Trả lời câu hỏi chỉ cập nhật tiến độ và nhiệm vụ kiến thức.

Trang lịch lưu lựa chọn khi chạm vào đội hoặc ô Hòa. Máy chủ kiểm tra giờ thi đấu và mỗi trận chỉ cho phép một lựa chọn.

Ảnh minh họa tĩnh của từng thẻ dùng đúng ID trong public/art/players. Liên kết ảnh tham khảo nằm trong lib/portraits.ts. Các huy hiệu trong public/crests được chuẩn bị theo ID đội của FotMob và mã đội NBA của ESPN. Đội mới dùng logo của nguồn lịch khi chưa có bản lưu sẵn.

## Cảm. bóng và quầy đấu giá

Sau migration 0011, lần khởi tạo đầu tiên sao chép cả pack đã mở và chưa mở vào cam_album_packs, giữ biên nhận cũ. cam_ticket_exchange lưu từng khoản đổi 100 bánh bao cho mỗi phiếu thưởng dư sau 5 lượt miễn phí mỗi ngày. cam_release và bút toán ticket-exchange/v1 ngăn ghi trùng. Dữ liệu trước chuyển đổi giữ nguyên để đối chiếu.

Cảm. bóng miễn phí. Trận EPL, C1 và NBA chưa chốt khi chuyển đổi hoặc được chọn sau đó có mã mùa tương ứng. Máy chủ cấp pack khi đồng bộ kết quả hoặc đọc lại tài khoản, mỗi người một lần cho mỗi trận đúng. Thẻ và bánh bao chỉ có giá trị trong bộ sưu tập.

Quầy đổi phiên lúc 00h, 06h, 12h, 18h Việt Nam. cam_spendable trả số dư khả dụng đã loại phần giữ cho các thẻ đang dẫn giá. Máy chủ xác nhận giá tiếp theo và thời hạn mỗi thẻ trong cùng câu lệnh cập nhật. Giờ chốt là thời điểm muộn hơn giữa mốc trước reset 30 phút và lần trả giá cuối cộng 3 phút, tối đa đến giờ reset. Mọi lần đọc quầy hoặc tài khoản đều ghi nhận các kết quả đến hạn, kể cả sau khi người nhận đã thoát. Chạy node scripts/test-card-shop.cjs với D1 tạm để kiểm tra chuyển đổi, dự đoán, cấp pack và đấu giá.

## Fan Room 1.5

Trang `/fan-room` dùng cùng mô hình cho phòng, phòng thay đồ và phần xem trước. Mô hình được tải khi cần. Thiết bị thiếu WebGL2 có thể dựng cùng lưới 3D bằng CPU. Các mẫu trong `lib/fan.ts` dùng mã đội cố định từ `lib/fan-teams.json`. Màu và họa tiết cách điệu dựa trên các nguồn trong `lib/fan-sources.txt`. Giữ ổn định mã và thứ tự vật phẩm đã phát khi bổ sung mẫu mới.

Migration 0012 thêm cam_studios, cam_chests, cam_decor_stock, cam_decor_bids và view cam_funds. Mua đồ và giữ giá ở cả hai quầy đều dùng số dư khả dụng trong cam_funds. Quà ra mắt ghi một lần theo tài khoản và loại rương. Cửa hàng chỉ còn đấu giá. Đồ đã sở hữu và đơn mua cũ được giữ nguyên. Các dự đoán đúng gửi từ lúc chuyển sang miễn phí nhận một rương cho từng cặp tài khoản và trận, độc lập với pack mùa thẻ.

Rương miễn phí mới có trường item rỗng cho đến khi mở. Máy chủ chọn vật phẩm, ghi biên nhận mở và cộng bản sao trong cùng giao dịch có điều kiện. Với rương cũ đã có vật phẩm, máy chủ bảo toàn đúng vật phẩm đó. Chỉ các đơn cũ đã biết món mới hiện nội dung trước khi mở. Tỷ lệ các cấp ở chestRates trong `lib/fan.ts`.

Dùng `node scripts/test-fan-room.cjs` để thử trên dữ liệu tạm. Bộ thử bao gồm tài khoản mới và cũ, số bản trùng, cập nhật đồng thời, quyền xem phòng, thẻ trưng bày và quầy vật phẩm.
