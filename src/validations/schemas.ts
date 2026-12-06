import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(180),
  password: z.string().min(1, 'Password is required').max(128),
});

export const emailSignUpSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Enter a valid email address').max(180),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters')
      .max(128, 'Password is too long'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const resetPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(180),
});

export const onboardingSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  businessName: z.string().trim().min(2, 'Business name is required').max(140),
  phone: z.string().trim().min(7, 'Enter a valid phone number').max(32).optional().or(z.literal('')),
});

export const productSchema = z.object({
  product_code: z.string().trim().min(2, 'Product ID is required').max(32),
  name: z.string().trim().min(2, 'Product name is required').max(160),
  sku: z.string().trim().min(2, 'SKU is required').max(64),
  barcode: z.string().trim().max(64).optional().or(z.literal('')),
  category_id: z.string().trim().max(128).optional().or(z.literal('')),
  brand: z.string().trim().max(80).optional().or(z.literal('')),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  purchase_price: z.coerce.number().min(0, 'Purchase price cannot be negative'),
  selling_price: z.coerce.number().min(0, 'Selling price cannot be negative'),
  opening_stock: z.coerce.number().min(0, 'Opening stock cannot be negative'),
  min_stock_level: z.coerce.number().min(0, 'Minimum stock level cannot be negative'),
  supplier_id: z.string().trim().max(128).optional().or(z.literal('')),
  status: z.enum(['active', 'inactive']),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2, 'Category name is required').max(80),
  description: z.string().trim().max(300).optional().or(z.literal('')),
});

export const customerSchema = z.object({
  customer_code: z.string().trim().min(2, 'Customer ID is required').max(32),
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  phone: z.string().trim().min(4, 'Phone number is required').max(32),
  email: z.string().trim().email('Invalid email format').max(180).optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  state: z.string().trim().max(80).optional().or(z.literal('')),
  postal_code: z.string().trim().max(20).optional().or(z.literal('')),
  registration_date: z.string().length(10, 'Registration date is required'),
});

export const supplierSchema = z.object({
  supplier_code: z.string().trim().min(2, 'Supplier ID is required').max(32),
  name: z.string().trim().min(2, 'Supplier name is required').max(120),
  company_name: z.string().trim().max(140).optional().or(z.literal('')),
  contact_person: z.string().trim().max(120).optional().or(z.literal('')),
  phone: z.string().trim().min(4, 'Phone number is required').max(32),
  email: z.string().trim().email('Invalid email format').max(180).optional().or(z.literal('')),
  address: z.string().trim().max(300).optional().or(z.literal('')),
  city: z.string().trim().max(80).optional().or(z.literal('')),
  state: z.string().trim().max(80).optional().or(z.literal('')),
  postal_code: z.string().trim().max(20).optional().or(z.literal('')),
});

export const stockAdjustmentSchema = z.object({
  product_id: z.string().trim().min(1, 'Select a product'),
  adjustment_type: z.enum(['Stock In', 'Stock Out', 'Correction']),
  quantity: z.coerce.number().min(0, 'Quantity must be zero or positive'),
  reason: z.string().trim().min(2, 'Reason is required').max(200),
  movement_date: z.string().length(10, 'Date is required'),
  notes: z.string().trim().max(300).optional().or(z.literal('')),
});
