export function nameInitials(fullName: string) {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  const chosen = words.length > 1 ? [words[0], words[words.length - 1]] : words
  return chosen.map(word => [...word][0]).join('').toLocaleUpperCase('vi-VN')
}
