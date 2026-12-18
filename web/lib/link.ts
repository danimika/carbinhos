/** Link de produto (onde comprar): só endereços http(s). */
export const ehLink = (u?: string | null): u is string => !!u && /^https?:\/\/\S+$/i.test(u.trim());
