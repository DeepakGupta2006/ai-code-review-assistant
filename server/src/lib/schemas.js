import { z } from 'zod'

export const MAX_LINES = 1000
export const MAX_CHARS = 100000

export const reviewInput = z.object({
  projectName: z.string().trim().max(80).optional(),
  language: z.enum(['javascript', 'python'], { message: 'Choose JavaScript or Python' }),
  code: z
    .string({ message: 'Please paste some code' })
    .refine((c) => c.trim().length > 0, 'Please paste some code')
    .refine((c) => c.length <= MAX_CHARS, `Code is too long (max ${MAX_CHARS} characters)`)
    .refine((c) => c.split('\n').length <= MAX_LINES, `Code is too long (max ${MAX_LINES} lines)`),
})
