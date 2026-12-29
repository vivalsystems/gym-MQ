// Giữ nội dung form qua một lần tải lại trang. Lưu trong sessionStorage: chỉ tab này đọc được, đọc xong xóa ngay.

type Draft = [name: string, value: string][];
type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const isTick = (el: Control): el is HTMLInputElement => el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio");

/** Không giữ mật khẩu, ô ẩn, tệp, và ô bắt buộc tích (ô đồng ý: khách phải đọc lại nội dung của bản mới). */
function controls(form: HTMLFormElement): Control[] {
  return ([...form.elements] as Control[]).filter(
    (el) => el.name && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !["password", "hidden", "file", "submit"].includes(el.type) && !(isTick(el) && el.required),
  );
}

export function saveDraft(key: string, form: HTMLFormElement) {
  const draft: Draft = controls(form).filter((el) => !isTick(el) || el.checked).map((el) => [el.name, el.value]);
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Trình duyệt chặn lưu trữ: vẫn tải lại được, chỉ phải điền lại
  }
}

/** Điền lại nội dung đã giữ. Trả về true nếu có. */
export async function restoreDraft(key: string, form: HTMLFormElement): Promise<boolean> {
  let draft: Draft;
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return false;
    sessionStorage.removeItem(key);
    draft = JSON.parse(raw);
  } catch {
    return false;
  }
  for (const el of controls(form)) {
    if (isTick(el)) {
      if (el.checked === draft.some(([n, v]) => n === el.name && v === el.value)) continue;
      el.click();
      // Chờ React vẽ lại: ô tích sau tính theo các ô đã chọn trước đó (PackagePicker)
      await new Promise((r) => setTimeout(r));
      continue;
    }
    const saved = draft.find(([n]) => n === el.name);
    if (!saved || (el instanceof HTMLSelectElement && ![...el.options].some((o) => o.value === saved[1]))) continue;
    // Gán qua prototype để ô do React giữ giá trị cũng nhận thay đổi
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set?.call(el, saved[1]);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  }
  return true;
}
