# Hướng Dẫn Thiết Lập Thủ Công (Từng Bước Một)

Mã nguồn của cả 4 giai đoạn đã được xây dựng hoàn chỉnh và tự chạy được ngay ở **chế độ lưu cục bộ trên trình duyệt**. Khi bạn muốn bật đồng bộ đám mây giữa máy tính và điện thoại, bật trí tuệ nhân tạo phân tích ảnh, kết nối các ứng dụng bên ngoài hoặc đưa web lên mạng, hãy thực hiện lần lượt các bước thủ công dưới đây.

> [!IMPORTANT]
> **Nguyên tắc an toàn:** Mọi khóa bí mật chỉ dán vào tệp `.env.local` trên máy tính của bạn (hoặc mục biến môi trường trên Vercel). Không dán khóa bí mật vào khung chat công khai và không đẩy tệp `.env.local` lên GitHub.

---

## Bước 1 — Tạo tệp `.env.local` từ tệp mẫu

1. Trong thư mục gốc `C:\Users\Laptop\Desktop\Personal_Dashboard`, sao chép tệp `.env.example` thành một tệp mới tên đúng là **`.env.local`**.
2. Bạn sẽ điền dần các giá trị vào tệp này theo từng bước bên dưới.

---

## Bước 2 — Kích hoạt lưu trữ đám mây & đăng nhập (Supabase — Giai đoạn 1)

- **Mục đích:** Đồng bộ toàn bộ lịch, việc cần làm, môn học, dinh dưỡng và chi tiêu giữa máy tính và điện thoại.
- **Các thao tác cần làm:**
  1. Truy cập https://supabase.com và đăng ký tài khoản miễn phí (khuyên dùng nút đăng nhập bằng GitHub).
  2. Bấm **New project**, đặt tên (ví dụ `personal-dashboard`), chọn khu vực **Singapore (`ap-southeast-1`)** cho tốc độ nhanh tại Việt Nam, đặt mật khẩu cơ sở dữ liệu và chờ khoảng 1–2 phút.
  3. Vào mục **SQL Editor** ở thanh bên trái → bấm **New query** → mở tệp [`supabase/migrations/0000_all_phases.sql`](./supabase/migrations/0000_all_phases.sql) → sao chép toàn bộ nội dung dán vào → bấm **Run** (lệnh này tạo sẵn toàn bộ bảng dữ liệu, chính sách bảo mật theo tài khoản và kho lưu ảnh riêng tư `media`).
  4. Vào **Project Settings → API** (hoặc Data API / API Keys), lấy 2 giá trị dán vào tệp `.env.local`:
     ```env
     NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
     NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
     NEXT_PUBLIC_APP_URL=http://localhost:3000
     ```
  5. Vào **Authentication → Sign In / Providers** → mục Email để bật hoặc tắt xác nhận email theo nhu cầu dùng cá nhân.
  6. Khởi động lại `npm run dev` (nếu đang chạy) để ứng dụng nhận cấu hình mới.

---

## Bước 3 — Kích hoạt trí tuệ nhân tạo phân tích bữa ăn, đồ uống & buổi tập (Gemini API — Giai đoạn 3)

- **Mục đích:** Phân tích ảnh bữa ăn (tinh bột, đạm, chất béo, đường, calo), ước tính đồ uống lạ và đọc nhanh chỉ số từ ảnh chụp màn hình Lyfta / Google Fit / đồng hồ thông minh.
- **Các thao tác cần làm:**
  1. Truy cập https://aistudio.google.com/app/apikey bằng tài khoản Google.
  2. Bấm **Create API key** và sao chép khóa vừa tạo.
  3. Dán vào tệp `.env.local`:
     ```env
     GEMINI_API_KEY=AIza...
     GEMINI_MODEL=gemini-2.5-flash
     ```
  4. Khởi động lại máy chủ để trang **Lịch** và **Bữa ăn & Nước** kích hoạt nút phân tích AI.

> [!TIP]
> Bạn không cần lo hết lượt gọi cho các thức uống quen thuộc (nước lọc, sữa, sữa đậu nành, trà, cà phê, nước ngọt, nước điện giải) vì ứng dụng đã có bảng định mức sẵn tính ngay trên máy mà không gọi Gemini API.

---

## Bước 4 — Kết nối ứng dụng ngoài (Giai đoạn 4 — Tùy chọn)

Bạn chỉ cần làm phần nào mình thực sự muốn dùng. **Riêng xuất tệp Markdown cho Obsidian hoạt động ngay lập tức, không cần đăng ký hay điền khóa nào.**

### 4.1. Google Calendar
1. Truy cập https://console.cloud.google.com/, tạo một dự án mới.
2. Bật **Google Calendar API** trong mục *APIs & Services → Library*.
3. Cấu hình *OAuth consent screen* (chế độ External, thêm email của bạn vào danh sách *Test users*).
4. Vào *Credentials → Create Credentials → OAuth client ID* (loại Web application), thêm đường dẫn chuyển hướng được phép:
   - Khi chạy trên máy: `http://localhost:3000/api/integrations/google/callback`
   - Khi chạy trên Vercel: `https://<ten-mien-cua-ban>.vercel.app/api/integrations/google/callback`
5. Dán `GOOGLE_CLIENT_ID` và `GOOGLE_CLIENT_SECRET` vào `.env.local`.

### 4.2. Strava
1. Truy cập https://www.strava.com/settings/api và tạo ứng dụng mới.
2. Đặt mục *Authorization Callback Domain* là `localhost` (khi thử nghiệm trên máy) hoặc `<ten-mien-cua-ban>.vercel.app` (khi đưa lên mạng).
3. Dán `STRAVA_CLIENT_ID` và `STRAVA_CLIENT_SECRET` vào `.env.local`.

### 4.3. Notion
1. Truy cập https://www.notion.so/my-integrations → tạo một kết nối mới (Internal Integration) và sao chép mã khóa (`NOTION_API_KEY`).
2. Mở trang cơ sở dữ liệu (Database) muốn nhận nhật ký trên Notion → bấm dấu ba chấm góc phải → **Connections** → cấp quyền cho kết nối vừa tạo.
3. Lấy mã định danh 32 ký tự trên thanh địa chỉ của cơ sở dữ liệu đó dán vào `NOTION_DATABASE_ID` trong `.env.local`.

> [!NOTE]
> Đối với **Lyfta** và **Google Fit**, do hai dịch vụ này không mở giao diện lập trình công khai cho ứng dụng cá nhân đọc trực tiếp, ứng dụng đã tích hợp sẵn cách làm thực tế nhất: dán đường dẫn buổi tập kết hợp nút **Đọc chỉ số từ ảnh chụp màn hình bằng AI**.

---

## Bước 5 — Đẩy mã nguồn lên GitHub & Đưa lên mạng bằng Vercel (để cài lên điện thoại)

1. Tạo một kho lưu trữ trống tên `Personal_Dashboard` trên https://github.com (không cần tick tạo sẵn README hay `.gitignore`).
2. Chạy các lệnh sau trong thư mục gốc dự án:
   ```bash
   git add .
   git commit -m "Khoi tao tron bo 4 giai doan Personal Dashboard"
   git branch -M main
   git remote add origin https://github.com/<ten-tai-khoan-cua-ban>/Personal_Dashboard.git
   git push -u origin main
   ```
3. Truy cập https://vercel.com → đăng nhập bằng GitHub → bấm **Add New Project** → chọn kho `Personal_Dashboard`.
4. Trong mục **Environment Variables**, dán các biến môi trường tương ứng từ `.env.local` (đổi `NEXT_PUBLIC_APP_URL` thành đường dẫn `https://...vercel.app` thật của bạn).
5. Bấm **Deploy**. Sau khi hoàn tất, mở đường dẫn Vercel trên điện thoại:
   - **Trên Android (Chrome):** bấm menu `⋮` → **Cài đặt ứng dụng / Thêm vào màn hình chính**.
   - **Trên iPhone (Safari):** bấm nút **Chia sẻ** → **Thêm vào Màn hình chính** (cần thao tác này để nhận thông báo nhắc việc trên iOS).
