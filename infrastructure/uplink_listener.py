"""MSF RPC client for session evidence collection."""

import logging
from datetime import datetime, timedelta
try:
    from snek_sploit import MetasploitClient
except ImportError:
    MetasploitClient = None
from config.settings import Settings

logger = logging.getLogger(__name__)

class MsfRpcListener:
    def __init__(self, settings: Settings):
        if MetasploitClient is None:
            raise RuntimeError("snek_sploit package is not installed. MSF RPC listener unavailable.")
        self.host = settings.MSF_RPC_HOST
        self.port = settings.MSF_RPC_PORT
        self.user = settings.MSF_RPC_USER
        self.password = settings.MSF_RPC_PASSWORD

        if not self.password:
            raise NotImplementedError("Configure MSF_RPC_PASSWORD in .env")

        logger.info(f"Connecting to MSF RPC at {self.host}:{self.port}...")
        try:
            self.client = MetasploitClient(
                username=self.user,
                password=self.password,
                host=self.host,
                port=self.port,
                ssl=False,  # Khớp với msfrpcd -S (NO SSL) của bạn
            )
            logger.info("✅ MSF RPC authenticated successfully.")
        except Exception as e:
            logger.error(f"❌ Failed to connect to MSF RPC: {e}")
            raise

    def get_recent_sessions(self, since_ts: datetime, window_sec: int = 90) -> list[dict]:
        """Lấy danh sách session vừa mở trong khoảng thời gian."""
        try:
            # SỬA ĐỔI QUAN TRỌNG: Dùng .all() thay vì .list()
            sessions = self.client.sessions.all()
        except Exception as e:
            logger.error(f"Error fetching sessions from MSF RPC: {e}")
            return []

        recent = []
        since_epoch = since_ts.timestamp() if isinstance(since_ts, datetime) else float(since_ts)

        for sid, info in sessions.items():
            opened_str = info.get('opened_at', '')
            if not opened_str:
                continue

            # MSF format: "2026-10-30 11:05:00 -0400"
            opened_epoch = None
            try:
                opened_dt_aware = datetime.strptime(opened_str.strip(), "%Y-%m-%d %H:%M:%S %z")
                opened_epoch = opened_dt_aware.timestamp()
                opened_dt = opened_dt_aware.astimezone().replace(tzinfo=None)
            except ValueError:
                try:
                    opened_dt = datetime.strptime(opened_str[:19], "%Y-%m-%d %H:%M:%S")
                    opened_epoch = opened_dt.timestamp()
                except ValueError:
                    logger.warning(f"Could not parse timestamp: {opened_str}")
                    continue

            # Kiểm tra xem session có nằm trong cửa sổ thời gian (theo epoch) không
            if since_epoch <= opened_epoch <= (since_epoch + window_sec):
                recent.append({
                    "session_id": sid,
                    "opened_at": opened_dt,
                    "tunnel_peer": info.get('tunnel_peer', ''),
                    "via_payload": info.get('via_payload', ''),
                    "info": info.get('info', '')
                })

        return recent

    def get_session_lifecycle(self, since_ts: datetime) -> dict:
        """Parse framework.log to get opened/closed events.

        Note: framework.log is on Kali, not RunPod. Skip local file reading
        since get_recent_sessions() via RPC is sufficient.
        """
        # Skip reading local file since MSF runs on Kali
        logger.debug("Skipping framework.log parsing (file is on Kali, not RunPod)")
        return {"events": []}


# ==========================================
# KHỐI TEST TRỰC TIẾP TRÊN RUNPOD
# ==========================================
if __name__ == "__main__":
    # Bật logging để xem quá trình kết nối
    logging.basicConfig(level=logging.INFO, format='%(levelname)s: %(message)s')

    print("⏳ Đang test kết nối MSF RPC...")

    try:
        # Khởi tạo Settings (đọc từ file .env)
        settings = Settings()

        # Khởi tạo Listener
        listener = MsfRpcListener(settings)

        # Thử lấy session trong 24 giờ qua
        test_since = datetime.now() - timedelta(hours=24)
        recent_sessions = listener.get_recent_sessions(test_since, window_sec=86400)

        print("\n" + "="*40)
        print("✅ KẾT NỐI THÀNH CÔNG!")
        print(f"Tìm thấy {len(recent_sessions)} session trong 24h qua.")
        for s in recent_sessions:
            print(f"  -> Session {s['session_id']}: {s['tunnel_peer']} ({s['info']})")
        print("="*40)

    except Exception as e:
        print("\n" + "="*40)
        print("❌ TEST THẤT BẠI!")
        print(f"Lỗi: {e}")
        print("="*40)
