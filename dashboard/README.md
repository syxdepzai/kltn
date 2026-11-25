# AI-WATF Dashboard (Frontend)

Dashboard giám sát trực quan thời gian thực cho hệ thống **AI-Assisted Windows Adversarial Testing Framework (AI-WATF)**.

Tech Stack: **React 19 + Vite 8 + TypeScript + Tailwind CSS v4 + Recharts + Zustand + TanStack Table**.

---

## 4 Khu vực chính (Panels)

1. **Panel 1: Reasoning Trace** (Luồng suy luận AI)
   - Hiển thị suy nghĩ từng phase (Planning, Tactic Selection, Evaluation, State Update).
   - Expandable trace cho DeepSeek-R1 `<think>` token stream.
   - Bảng trực quan hóa LLM Tactic Scores và quyết định của thuật toán UCB.

2. **Panel 2: Security Events** (Nhật ký bảo mật Wazuh/Sysmon)
   - Bảng log sự kiện chi tiết: thời gian, nguồn (Wazuh/Sysmon), rule name, Event ID, severity badge.
   - Bộ lọc theo nguồn, mức độ nghiêm trọng (Level 0 - 15) và tìm kiếm tự do.

3. **Panel 3: Score Progression** (Biểu đồ tiến trình điểm số)
   - Biểu đồ đường đa chỉ số (Recharts): Total weighted, Static Evasion (30%), Behavioral Stealth (40%), Callback Stability (30%).
   - Đường mục tiêu tham chiếu (Target Score = 80).
   - Thanh tiến độ chi tiết từng thành phần điểm trong vòng lặp hiện tại.

4. **Panel 4: Pipeline Status** (Chu trình tự động 8 bước)
   - Sơ đồ trực quan 8 bước: Pre-flight → Goal → Planning → Build → Deploy → Execute → Telemetry → Evaluate.
   - Trạng thái từng bước: PENDING, RUNNING (hiệu ứng pulse), SUCCESS, FAILED.
   - Chi tiết cấu hình Tactic được chọn, Delta Score, Best Score, Locked Slots.

---

## Hướng dẫn khởi chạy

### 1. Chạy Frontend Dashboard
```bash
cd dashboard
npm run dev
```
Dashboard sẽ chạy tại: `http://localhost:5173`

*(Nếu Backend API chưa bật, Frontend sẽ tự động hiển thị dữ liệu giả lập Preview Mode để kiểm thử giao diện)*.

### 2. Chạy Backend WebSocket API Server (Tùy chọn cho Live Mode)
```bash
# Tại thư mục gốc kltn:
.\.venv\Scripts\python.exe api_server.py
```
FastAPI Server sẽ lắng nghe tại: `http://localhost:8000` và WebSocket tại: `ws://localhost:8000/ws/live`.
Khi kết nối thành công, badge trên Header Dashboard sẽ tự động chuyển sang **"WS Live"** màu xanh lá.
