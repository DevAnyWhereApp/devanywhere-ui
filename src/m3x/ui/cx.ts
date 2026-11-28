// 拼接 class 名（只收窄为真值的那几个）。新壳不用 Tailwind，也就不需要带 twMerge 的 cn。
export const cx = (...classes: Array<string | false | null | undefined>): string => classes.filter(Boolean).join(' ')
