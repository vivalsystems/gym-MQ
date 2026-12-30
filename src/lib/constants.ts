// Giá trị miền (enum) và nhãn tiếng Việt. Nguồn: GYM-TK-03 mục 3.

export const ROLES = ["ADMIN", "RECEPTIONIST", "TRAINER", "ACCOUNTANT", "SALES"] as const;
export type Role = (typeof ROLES)[number];

/** Vai trò ghi trong nhật ký khi hội viên tự thao tác trên cổng (BR-28). Không phải vai trò nhân viên nên không nằm trong ROLES. */
export const MEMBER_ACTOR = "MEMBER";

/** Số dòng mỗi trang ở các danh sách dài (hội viên, phiếu thu, công nợ). Thiết lập giao diện, không phải tham số nghiệp vụ. */
export const PAGE_SIZE = 20;

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Quản lý",
  RECEPTIONIST: "Lễ tân",
  TRAINER: "Huấn luyện viên",
  ACCOUNTANT: "Kế toán",
  SALES: "Nhân viên kinh doanh",
};

export const POSITIONS = ["MANAGER", "RECEPTIONIST", "TRAINER", "SALES", "ACCOUNTANT"] as const;
export const POSITION_LABEL: Record<string, string> = {
  MANAGER: "Quản lý",
  RECEPTIONIST: "Lễ tân",
  TRAINER: "Huấn luyện viên",
  SALES: "Tư vấn bán hàng",
  ACCOUNTANT: "Kế toán",
};

export const PACKAGE_TYPES = ["MEMBERSHIP", "PT"] as const;
export const PACKAGE_TYPE_LABEL: Record<string, string> = {
  MEMBERSHIP: "Gói thời hạn",
  PT: "Gói PT theo buổi",
};

export const SUB_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Đang hiệu lực",
  FROZEN: "Đang bảo lưu",
  EXPIRED: "Hết hạn",
  CANCELLED: "Đã hủy",
};

export const PAYMENT_METHODS = ["CASH", "TRANSFER", "CARD"] as const;
export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  CASH: "Tiền mặt",
  TRANSFER: "Chuyển khoản",
  CARD: "Thẻ",
  ASSUMED: "Giả định đã thu",
};
/** BR-37: phiếu thu do hệ thống giả định khi duyệt đăng ký trực tuyến. Không nằm trong PAYMENT_METHODS nên không form thu tiền nào chọn được. */
export const ASSUMED_METHOD = "ASSUMED";

export const REGISTRATION_STATUS_LABEL: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
};

export const PROSPECT_STATUS_LABEL: Record<string, string> = {
  OPEN: "Đang chăm",
  AGREED: "Đồng ý mua, chờ lập gói",
  WON: "Đã mua",
  LOST: "Không mua",
};

/** BR-41: kết quả một lần gọi khách tiềm năng. */
export const CALL_RESULTS = ["CALL_BACK", "NO_ANSWER", "AGREED", "LOST"] as const;
export type CallResult = (typeof CALL_RESULTS)[number];
export const CALL_RESULT_LABEL: Record<string, string> = {
  CALL_BACK: "Hẹn gọi lại",
  NO_ANSWER: "Không nghe máy",
  AGREED: "Đồng ý mua",
  LOST: "Không mua",
};
/** Chức danh được phụ trách khách tiềm năng: những người vào được trang /khach-tiem-nang. */
export const PROSPECT_OWNER_POSITIONS = ["SALES", "RECEPTIONIST", "MANAGER"];

export const SESSION_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: "Đã lên lịch",
  DONE: "Hoàn thành",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Vắng mặt",
};

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  BOOKED: "Đã đặt",
  ATTENDED: "Có mặt",
  CANCELLED: "Đã hủy",
  NO_SHOW: "Vắng",
};

export const ATTENDANCE_STATUSES = ["PRESENT", "LATE", "ABSENT", "LEAVE"] as const;
export const ATTENDANCE_LABEL: Record<string, string> = {
  PRESENT: "Đúng giờ",
  LATE: "Đi muộn",
  ABSENT: "Vắng",
  LEAVE: "Nghỉ phép",
};

export const COMMISSION_TYPE_LABEL: Record<string, string> = {
  SALE: "Hoa hồng bán gói",
  PT: "Hoa hồng PT",
};

export const GENDER_LABEL: Record<string, string> = { M: "Nam", F: "Nữ" };

export const FREEZE_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Hiệu lực",
  ENDED_EARLY: "Kết thúc sớm",
  CANCELLED: "Đã hủy",
};

export const AUDIT_ACTION_LABEL: Record<string, string> = {
  LOGIN: "Đăng nhập",
  LOGIN_FAIL: "Đăng nhập sai",
  LOGIN_BLOCKED: "Chặn đăng nhập",
  CREATE: "Tạo mới",
  UPDATE: "Cập nhật",
  CANCEL: "Hủy",
  VOID: "Hủy phiếu thu",
  FREEZE: "Bảo lưu",
  UNFREEZE: "Kết thúc bảo lưu",
  APPROVE: "Duyệt",
  COMPUTE: "Tính toán",
  CHECKIN: "Check-in",
  CHECKOUT: "Check-out",
  STATUS: "Đổi trạng thái",
  PRINT: "In chứng từ",
  SUBSTITUTE: "Đổi HLV dạy thay",
  ISSUE_CODE: "Cấp mã kích hoạt",
  ACTIVATE: "Kích hoạt cổng",
  LOCK: "Khóa cổng",
  UNLOCK: "Mở khóa cổng",
  BOOK: "Đặt chỗ lớp",
  SCHEDULE: "Xếp lịch PT",
  NEGOTIATE: "Trao đổi lịch tập",
  REJECT: "Từ chối",
  REPLY: "Trả lời hội viên",
  FEEDBACK: "Đánh giá",
};

export const PT_REQUEST_STATUS_LABEL: Record<string, string> = {
  PENDING: "Chờ phòng gym trả lời",
  OFFERED: "Chờ hội viên trả lời",
  ACCEPTED: "Đã chốt",
  REJECTED: "Phòng gym từ chối",
  WITHDRAWN: "Hội viên đã rút",
  CLOSED: "Đã đóng",
};

/** BR-39: loại việc hội viên chọn khi nhắn phòng gym. */
export const CONTACT_KINDS = ["PACKAGE", "FREEZE", "FEEDBACK", "OTHER"] as const;
export const CONTACT_KIND_LABEL: Record<string, string> = {
  PACKAGE: "Hỏi về gói tập",
  FREEZE: "Xin bảo lưu gói",
  FEEDBACK: "Góp ý phòng tập",
  OTHER: "Việc khác",
};
