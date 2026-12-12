/** Chuẩn hóa họ tên tiếng Việt (bỏ dấu, đ->d, gom khoảng trắng, viết hoa) để đối soát chủ TK với CCCD. */
export function normalizePersonName(name: string | null | undefined): string {
  if (name === null || name === undefined) {
    return ''
  }
  return name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/\s+/g, ' ')
    .toUpperCase()
}
