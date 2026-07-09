import { z } from "zod";

/** A money amount arriving from the browser. Parsed as a decimal string, never a float. */
const moneyString = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,4})?$/, "Enter a non-negative amount");

const optionalText = z.string().trim().max(2000).optional().or(z.literal("").transform(() => undefined));

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(160),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(10, "Use at least 10 characters").max(200),
  organizationName: z.string().trim().min(1).max(160),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export const clientSchema = z.object({
  name: z.string().trim().min(1).max(160),
  companyName: optionalText,
  email: z.string().trim().toLowerCase().email().optional().or(z.literal("").transform(() => undefined)),
  phone: optionalText,
  billingAddress: optionalText,
  taxIdentifier: optionalText,
  notes: optionalText,
});

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1).max(300),
  quantity: moneyString,
  unitPrice: moneyString,
  taxRate: moneyString.default("0"),
});

export const invoiceSchema = z.object({
  clientId: z.string().min(1),
  issueDate: z.coerce.date(),
  dueDate: z.coerce.date(),
  discountAmount: moneyString.default("0"),
  notes: optionalText,
  terms: optionalText,
  items: z.array(invoiceItemSchema).min(1, "An invoice needs at least one line item"),
});

export const paymentSchema = z.object({
  invoiceId: z.string().min(1),
  amount: moneyString,
  paidAt: z.coerce.date(),
  method: z.enum(["BANK_TRANSFER", "CASH", "CARD", "CHEQUE", "OTHER"]),
  reference: optionalText,
  notes: optionalText,
});

export const expenseSchema = z.object({
  vendor: z.string().trim().min(1).max(160),
  description: optionalText,
  categoryId: z.string().min(1).optional().or(z.literal("").transform(() => undefined)),
  amount: moneyString,
  taxAmount: moneyString.default("0"),
  expenseDate: z.coerce.date(),
  paymentMethod: z.enum(["BANK_TRANSFER", "CASH", "CARD", "CHEQUE", "OTHER"]),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ClientInput = z.infer<typeof clientSchema>;
export type InvoiceInput = z.infer<typeof invoiceSchema>;
export type PaymentInput = z.infer<typeof paymentSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
