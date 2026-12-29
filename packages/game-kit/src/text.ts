import { z } from "zod";

/** Removes invisible control and text-direction characters, and tidies whitespace. */
export function cleanText(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu, "")
    .trim();
}

/** One line of text that a player typed, cleaned up and never blank. */
export function playerTextSchema(maxLength: number) {
  return z
    .string()
    .max(maxLength * 4)
    .transform(cleanText)
    .refine((text) => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text), "No visible characters")
    .refine((text) => text.length <= maxLength, "Too long");
}

/** Whether text is one word. It may have hyphens and apostrophes inside. */
export const isSingleWord = (text: string) => /^\p{L}+(?:[-'’]+\p{L}+)*$/u.test(text);
