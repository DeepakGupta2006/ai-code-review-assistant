import { z } from 'zod'
import { LANGUAGE_IDS } from './languages.js'

export const MAX_LINES = 1000
export const MAX_CHARS = 100000

export const reviewInput = z.object({
  projectName: z.string().trim().max(80).optional(),
  language: z.enum(LANGUAGE_IDS, { message: 'Choose a language from the list' }),
  code: z
    .string({ message: 'Please paste some code' })
    .refine((c) => c.trim().length > 0, 'Please paste some code')
    .refine((c) => c.length <= MAX_CHARS, `Code is too long (max ${MAX_CHARS} characters)`)
    .refine((c) => c.split('\n').length <= MAX_LINES, `Code is too long (max ${MAX_LINES} lines)`),
})
