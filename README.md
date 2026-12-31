# Nhịp Sống — Ứng Dụng Quản Lý Cá Nhân Lấy Lịch Làm Trung Tâm

**Nhịp Sống** là ứng dụng web cá nhân cài đặt được lên màn hình chính trên cả máy tính lẫn điện thoại (ứng dụng web tiến bộ — PWA). Dự án dùng **giao diện Lịch theo khung giờ** làm trung tâm điều phối duy nhất cho đời sống hằng ngày, giúp bạn không phải nhập lặp lại cùng một thông tin ở nhiều ứng dụng khác nhau.

> [!NOTE]
> **Hỗ trợ hai chế độ lưu trữ song song:** Khi chưa điền khóa kết nối Supabase trong tệp `.env.local`, ứng dụng tự động chạy ở **chế độ lưu cục bộ trên trình duyệt** kèm dữ liệu mẫu tiếng Việt để bạn trải nghiệm ngay toàn bộ 4 giai đoạn. Khi bạn cấu hình Supabase, ứng dụng tự động chuyển sang đồng bộ đám mây giữa máy tính và điện thoại.

## 1. Tổng quan 4 giai đoạn đã xây dựng

| Giai đoạn | Các trang chính | Mục đích thực tế |
| :--- | :--- | :--- |
| **Giai đoạn 1 — Nền tảng & Hằng ngày** | `/` (Lịch), `/tasks` (Việc cần làm), `/finance` (Chi tiêu), `/login` | Lập lịch 7 loại mục nhập kèm nhật ký khung giờ, theo dõi lượng nước gọn ở đầu mỗi cột ngày, lọc việc theo 5 chế độ xem và tự động đồng bộ hai chiều mọi khoản chi tiêu. |
| **Giai đoạn 2 — Học tập & Tập trung** | `/study` (Học tập), `/planner` (12 tuần), `/pomodoro` | Quản lý môn học theo 3 trạng thái, theo dõi bài tập/kỳ thi, tự động tính phần trăm hoàn thành mục tiêu 12 tuần và lưu phiên Pomodoro thẳng vào khối tự học trên Lịch. |
| **Giai đoạn 3 — Sức khỏe, AI & Thiền** | `/nutrition` (Dinh dưỡng), `/meditation` (Thiền), `/api/ai/*` | Nhận diện ảnh bữa ăn và ảnh chụp màn hình buổi tập bằng Gemini API, tính nhanh calo/đường đồ uống phổ biến theo bảng định mức sẵn, theo dõi chuỗi ngày duy trì và không gian thiền có âm thanh thiên nhiên ngoại tuyến + nhạc YouTube/Spotify. |
| **Giai đoạn 4 — Kết nối hệ sinh thái ngoài** | `/settings`, `/api/integrations/*`, `/api/export/obsidian` | Đồng bộ Google Calendar, kéo buổi tập từ Strava, đẩy nhật ký sang Notion và xuất tệp Markdown chuẩn Nhật ký hằng ngày cho Obsidian. |

## 2. Chạy ứng dụng trên máy tính cá nhân

1. Mở cửa sổ dòng lệnh tại thư mục gốc `C:\Users\Laptop\Desktop\Personal_Dashboard`.
2. Cài đặt các gói phụ thuộc (chỉ cần chạy lần đầu):
   ```bash
   npm install
   ```
3. Khởi động máy chủ phát triển:
   ```bash
   npm run dev
   ```
4. Mở trình duyệt tại địa chỉ `http://localhost:3000`.

> [!TIP]
> Để bật lưu trữ đám mây Supabase, phân tích ảnh bằng Gemini AI, đồng bộ Google Calendar / Strava / Notion hoặc đưa ứng dụng lên mạng qua Vercel, hãy làm theo hướng dẫn từng bước trong tệp [SETUP_MANUAL.md](./SETUP_MANUAL.md).

## 3. Giải thích các mô-đun nghiệp vụ cốt lõi (`src/lib/domain/`)

### 3.1. `src/lib/domain/finance-sync.ts` — Đồng bộ hai chiều Lịch và Chi tiêu

- **Trả lời câu hỏi gì & Mục đích:** Khi người dùng nhập, sửa hoặc xóa giá tiền trên một sự kiện Lịch (hoặc một lần ghi nước uống), sổ chi tiêu cần làm gì để hai bên luôn khớp nhau mà không tạo bản ghi trùng?
- **Đầu vào:**
  - `existingTx: Transaction | undefined` — giao dịch chi tiêu đang liên kết với sự kiện (nếu đã tồn tại).
  - `input: EventExpenseSyncInput` — gồm loại nguồn (`'event' | 'water'`), mã nguồn (`string`), loại sự kiện (`EventType | undefined`), tiêu đề (`string`), ngày phát sinh (`string`, định dạng `YYYY-MM-DD`), số tiền (`number`) và ghi chú (`string | undefined`).
  - `categories: TransactionCategory[]` — danh sách danh mục thu chi hiện có.
- **Đầu ra:** `ExpenseSyncAction` — một trong bốn chỉ thị: `'noop'` (không cần đổi), `'create'` (tạo giao dịch chi mới kèm dữ liệu), `'update'` (cập nhật giao dịch hiện có), hoặc `'delete'` (xóa giao dịch liên kết khi số tiền về 0).
- **Cách vận hành bên trong:** Hàm chuẩn hóa số tiền về số nguyên không âm, ánh xạ loại sự kiện sang danh mục chi mặc định (*Bữa ăn / Nước uống* -> Ăn uống, *Tập thể dục* -> Thể thao, *Tự học / Lịch cố định* -> Học tập & Cà phê), sau đó so sánh với bản ghi cũ để trả về hành động tối thiểu cần thiết.

### 3.2. `src/lib/domain/task-filters.ts` — Lọc 5 chế độ xem việc cần làm

- **Trả lời câu hỏi gì & Mục đích:** Giúp người dùng nhanh chóng nhìn thấy việc nào đang quá hạn, việc nào chưa được lên lịch, và việc nào đã tạo quá lâu nhưng bị bỏ quên.
- **Đầu vào:**
  - `tasks: Task[]` — toàn bộ danh sách việc cần làm.
  - `mode: TaskViewMode` — một trong 5 chế độ `'all' | 'by_category' | 'overdue' | 'unscheduled' | 'stale'`.
  - `options: TaskFilterOptions` — gồm ngày hiện tại (`todayStr: string`), ngưỡng ngày tồn đọng (`staleDays?: number`, mặc định 14 ngày), mã phân loại (`categoryId?: string | null`), mức ưu tiên (`priorityFilter?: TaskPriority | 'all'`), cờ hiện việc đã xong (`showCompleted?: boolean`) và từ khóa tìm kiếm (`searchQuery?: string`).
- **Đầu ra:** `Task[]` — danh sách công việc đã lọc và sắp xếp theo ma trận 4 mức ưu tiên (*Quan trọng và gấp* -> *Gấp* -> *Quan trọng* -> *Để sau*).
- **Cách vận hành bên trong:** Áp dụng bộ lọc theo từng chế độ xem (*Quá hạn* so sánh hạn cuối nhỏ hơn hôm nay; *Chờ lên lịch* kiểm tra đồng thời không có hạn cuối và không có ngày dự định làm; *Việc tồn đọng* tính chênh lệch số ngày từ lần cập nhật cuối), rồi sắp xếp việc chưa xong lên trước và hạn gần hơn lên trước.

### 3.3. `src/lib/domain/planner-progress.ts` — Tính tiến độ Kế hoạch 12 tuần

- **Trả lời câu hỏi gì & Mục đích:** Tự động đo lường mức độ hoàn thành của từng mục tiêu 12 tuần từ chính các việc cần làm thực tế thay vì bắt người dùng tự kéo thanh phần trăm bằng tay.

$$
P_{\text{mục tiêu}} = \begin{cases} 0\% & \text{nếu } N_{\text{tổng}} = 0 \\ \text{làm tròn}\left(\dfrac{N_{\text{hoàn thành}}}{N_{\text{tổng}}} \times 100\right)\% & \text{nếu } N_{\text{tổng}} > 0 \end{cases}
$$

- **Giải thích các biến, ký hiệu:**
  - $P_{\text{mục tiêu}}$: Phần trăm tiến độ hoàn thành hiển thị trên thẻ mục tiêu.
  - $N_{\text{hoàn thành}}$: Số việc cần làm đã đánh dấu hoàn thành thuộc các nhiệm vụ lớn của mục tiêu đó.
  - $N_{\text{tổng}}$: Tổng số việc cần làm đang gắn với các nhiệm vụ lớn của mục tiêu đó.
- **Diễn đạt bằng lời tiếng Việt đời thường:** Lấy số việc nhỏ đã làm xong chia cho tổng số việc nhỏ thuộc mục tiêu rồi nhân 100 để ra phần trăm; nếu mục tiêu chưa có việc nhỏ nào thì hiển thị 0 phần trăm.
- **Đầu vào:** `goalId: string`, `milestones: GoalMilestone[]`, `tasks: Task[]`.
- **Đầu ra:** `ProgressStats` — gồm `completedCount: number`, `totalCount: number`, và `percentage: number`.

### 3.4. `src/lib/domain/nutrition-presets.ts` — Bảng định mức đồ uống & Chuỗi ngày

- **Trả lời câu hỏi gì & Mục đích:** Tính ngay lượng năng lượng và lượng đường cho 10 loại đồ uống quen thuộc mà không cần chờ gọi trí tuệ nhân tạo, đồng thời tính chuỗi ngày liên tiếp đạt mục tiêu uống nước.

$$
V_{\text{chất}} = \dfrac{M_{\text{uống}}}{100} \times C_{100\text{ml}}
$$

- **Giải thích các biến, ký hiệu:**
  - $V_{\text{chất}}$: Lượng năng lượng (kilocalo) hoặc lượng đường (gam) của ly đồ uống vừa ghi nhận.
  - $M_{\text{uống}}$: Dung tích thực tế người dùng chọn tính bằng mililít (từ 250 ml đến 1.000 ml).
  - $C_{100\text{ml}}$: Hàm lượng chuẩn trong mỗi 100 mililít lấy từ bảng định mức cài sẵn.
- **Diễn đạt bằng lời tiếng Việt đời thường:** Lấy thể tích ly nước bạn uống chia cho 100 rồi nhân với mức năng lượng hoặc đường chuẩn trên 100 mililít của loại nước đó.
- **Đầu vào / Đầu ra:** Hàm `calculateDrinkNutrition(drinkType: string, volumeMl: number)` trả về `DrinkNutritionResult` (`calories_kcal: number`, `sugar_g: number`, `matchedPreset: boolean`). Hàm `calculateNutritionStreak(summaries: DailyNutritionSummary[], goals: NutritionGoals, todayStr: string)` trả về `StreakResult` gồm chuỗi hiện tại, kỷ lục cao nhất và mảng 30 ngày gần nhất cho bản đồ nhiệt.

### 3.5. `src/lib/domain/sleep-classifier.ts` — Phân loại 4 trạng thái giấc ngủ

- **Trả lời câu hỏi gì & Mục đích:** Tự động gợi ý chất lượng giấc ngủ hợp lý cho cả những giấc ngủ vắt qua ranh giới 00:00 nửa đêm (ví dụ đi ngủ 23:20 và thức dậy 07:00 hôm sau).
- **Đầu vào:** `startAtIso: string`, `endAtIso: string`, `targetBedtimeHHMM: string` (mặc định `'23:30'`), `targetSleepHours: number` (mặc định `7.5`), `toleranceMinutes: number` (dung sai mặc định `15` phút).
- **Đầu ra:** `SleepQuality` — một trong 4 trạng thái: ngủ đủ giấc đúng giờ, ngủ đủ giấc không đúng giờ, ngủ đúng giờ chưa đủ giấc, hoặc ngủ không đúng giờ không đủ giấc.
- **Cách vận hành bên trong:** Mọi giờ đi ngủ trước 12:00 trưa được quy đổi cộng thêm 1.440 phút để so sánh liền mạch với giờ đi ngủ buổi tối (ví dụ 00:30 luôn được hiểu là muộn hơn 23:30).

### 3.6. `src/lib/domain/obsidian-markdown.ts` & `src/lib/domain/media-embeds.ts`

- **`buildObsidianDailyMarkdown(snapshot: ObsidianDailySnapshot): string`:** Tổng hợp toàn bộ sự kiện, bữa ăn, đồ uống, thu chi, phiên Pomodoro và việc hoàn thành trong ngày thành chuỗi văn bản Markdown có phần đầu mục thuộc tính YAML chuẩn Obsidian.
- **`parseMeditationEmbedUrl(rawUrl: string): ParsedEmbed`:** Nhận đường dẫn YouTube, YouTube Music hoặc Spotify bất kỳ và chuyển thành địa chỉ khung nhúng an toàn (`youtube-nocookie.com/embed/...` hoặc `open.spotify.com/embed/...`).

## 4. Lệnh kiểm tra chất lượng mã nguồn

```bash
npm run typecheck   # Kiểm tra lỗi kiểu TypeScript
npm run lint        # Kiểm tra quy chuẩn mã nguồn
npm run test        # Chạy toàn bộ kiểm thử đơn vị bằng Vitest
npm run build       # Đóng gói bản dựng sẵn sàng đưa lên Vercel
```

> [!WARNING]
> **Lưu ý bảo mật:** Tuyệt đối không đưa tệp `.env.local` chứa các khóa bí mật (`GEMINI_API_KEY`, `GOOGLE_CLIENT_SECRET`, `STRAVA_CLIENT_SECRET`, `NOTION_API_KEY`) lên kho lưu trữ GitHub. Tệp `.gitignore` của dự án đã được cấu hình sẵn để tự động chặn mọi tệp `.env*.local`.
