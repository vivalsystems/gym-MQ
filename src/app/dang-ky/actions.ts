"use server";

import { z } from "zod";
import { formObject, run, zId, zOptText, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { patternFromForm } from "@/lib/pt-pattern";
import { hit } from "@/lib/rate-limit";
import { audit } from "@/lib/services/audit";
import { assertBiz } from "@/lib/services/errors";
import { assertNoErrors, registrationErrors, submitRegistration } from "@/lib/services/registration";

const schema = z.object({
  fullName: z.string().max(200, "Họ tên quá dài"),
  phone: z.string().max(30, "Số điện thoại gồm 10 chữ số, bắt đầu bằng 0"),
  note: zOptText,
  password: z.string().max(200, "Mật khẩu quá dài"),
  confirm: z.string().max(200, "Mật khẩu nhập lại quá dài"),
});

/** BR-36: khách gửi đăng ký hội viên. Không cần đăng nhập; giới hạn 10 lần mỗi 15 phút trên một IP, không tính lần nhập sai. */
export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const d = schema.parse(formObject(fd));
    const { weekdays, startTime } = patternFromForm(fd);
    const input = { ...d, packageIds: z.array(zId("gói tập")).max(20).parse(fd.getAll("packageIds")), weekdays, startTime, consent: fd.get("consent") === "1" };
    assertNoErrors(await registrationErrors(input));
    const ip = await clientIp();
    assertBiz(hit(`dang-ky:${ip}`, 10, 15 * 60_000), "Đã gửi quá nhiều lần. Vui lòng thử lại sau 15 phút hoặc gọi hotline.");
    const saved = await submitRegistration(input);
    // Nhật ký không ghi tên, số điện thoại: nhật ký không xóa được
    if (saved) await audit({ userId: null, username: "khách", role: null }, "CREATE", "OnlineRegistration", null, "Khách gửi đăng ký hội viên trực tuyến", undefined, ip);
    // Cùng một câu dù số mới, đang chờ hay đã là hội viên (xem submitRegistration)
    return "Phòng gym đã nhận thông tin của anh/chị.\nLễ tân sẽ gọi vào số điện thoại vừa nhập để xác nhận gói và giờ tập.\nSau khi được duyệt, anh/chị đăng nhập cổng hội viên bằng số điện thoại và mật khẩu vừa đặt.\nNếu số này đã có tài khoản hội viên, anh/chị dùng mật khẩu cũ. Không đăng nhập được thì lễ tân cấp mã để đặt lại mật khẩu.";
  });
}
