/** Bỏ dấu, chữ thường: "Đỗ Thu Uyên" -> "do thu uyen", để tìm được cả khi gõ không dấu. */
export const noAccent = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
