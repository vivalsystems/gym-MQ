"use server";

import { z } from "zod";
import { formObject, run, zId, zOptText, type ActionState } from "@/lib/action";
import { clientIp } from "@/lib/client-ip";
import { patternFromForm } from "@/lib/pt-pattern";
import { hit } from "@/lib/rate-limit";
import { audit } from "@/lib/services/audit";
import { assertBiz } from "@/lib/services/errors";
import { submitRegistration } from "@/lib/services/registration";

const schema = z.object({ fullName: z.string().max(200), phone: z.string().max(30), packageId: zId("gói tập"), note: zOptText });

/** BR-36: khách gửi đăng ký hội viên. Không cần đăng nhập; giới hạn 10 lần mỗi 15 phút trên một IP. */
export async function registerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const ip = await clientIp();
    assertBiz(hit(`dang-ky:${ip}`, 10, 15 * 60_000), "Đã gửi quá nhiều lần. Vui lòng thử lại sau 15 phút hoặc gọi hotline.");
    const d = schema.parse(formObject(fd));
    const { weekdays, startTime } = patternFromForm(fd);
    const saved = await submitRegistration({ ...d, weekdays, startTime, consent: fd.get("consent") === "1" });
    // Nhật ký không ghi tên, số điện thoại: nhật ký không xóa được
    if (saved) await audit({ userId: null, username: "khách", role: null }, "CREATE", "OnlineRegistration", null, "Khách gửi đăng ký hội viên trực tuyến", undefined, ip);
    // Cùng một câu dù số mới, đang chờ hay đã là hội viên (xem submitRegistration)
    return "Phòng gym đã nhận thông tin của anh/chị.\nLễ tân sẽ gọi vào số điện thoại vừa nhập để xác nhận gói và giờ tập, sau đó gửi mã kích hoạt cổng hội viên.\nNếu số này đã đăng ký trước đó, lễ tân sẽ hỗ trợ theo thông tin đã có.";
  });
}
