import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { Business, BusinessSettings, Profile } from '@/src/types/database';

function docId() {
  return crypto.randomUUID().replace(/-/g, '');
}

function isoDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split('T')[0];
}

export async function updateBusinessProfile(
  businessId: string,
  payload: Partial<Omit<Business, 'id' | 'owner_id' | 'created_at' | 'updated_at'>>
): Promise<Business> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const path = `businesses/${businessId}`;

  try {
    const ref = doc(db, path);
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (payload.name !== undefined) updates.name = payload.name.trim().slice(0, 140);
    if (payload.email !== undefined) updates.email = payload.email?.trim().slice(0, 180) || null;
    if (payload.phone !== undefined) updates.phone = payload.phone?.trim().slice(0, 32) || null;
    if (payload.address !== undefined) updates.address = payload.address?.trim().slice(0, 300) || null;
    if (payload.city !== undefined) updates.city = payload.city?.trim().slice(0, 80) || null;
    if (payload.state !== undefined) updates.state = payload.state?.trim().slice(0, 80) || null;
    if (payload.postal_code !== undefined) updates.postalCode = payload.postal_code?.trim().slice(0, 20) || null;
    if (payload.gstin !== undefined) updates.gstin = payload.gstin?.trim().slice(0, 32) || null;
    if (payload.logo_url !== undefined) updates.logoUrl = payload.logo_url?.slice(0, 500) || null;
    if (payload.currency !== undefined) updates.currency = payload.currency.trim().slice(0, 8) || 'INR';

    await updateDoc(ref, updates);
    const snap = await getDoc(ref);
    const b = snap.data()!;
    return {
      id: snap.id,
      owner_id: b.ownerId as string,
      name: b.name as string,
      email: (b.email as string) ?? null,
      phone: (b.phone as string) ?? null,
      address: (b.address as string) ?? null,
      city: (b.city as string) ?? null,
      state: (b.state as string) ?? null,
      postal_code: (b.postalCode as string) ?? null,
      gstin: (b.gstin as string) ?? null,
      logo_url: (b.logoUrl as string) ?? null,
      currency: (b.currency as string) || 'INR',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateBusinessSettings(
  businessId: string,
  payload: Partial<Omit<BusinessSettings, 'id' | 'business_id'>>
): Promise<BusinessSettings> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');
  const path = `businesses/${businessId}/settings/default`;

  try {
    const ref = doc(db, path);
    const updates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (payload.invoice_prefix !== undefined) {
      updates.invoicePrefix = payload.invoice_prefix.trim().slice(0, 16) || 'INV';
    }
    if (payload.po_prefix !== undefined) {
      updates.poPrefix = payload.po_prefix.trim().slice(0, 16) || 'PO';
    }
    if (payload.invoice_footer !== undefined) {
      updates.invoiceFooter = payload.invoice_footer?.trim().slice(0, 300) || null;
    }
    if (payload.default_tax_rate !== undefined) {
      updates.defaultTaxRate = Math.min(100, Math.max(0, Number(payload.default_tax_rate)));
    }
    if (payload.default_min_stock !== undefined) {
      updates.defaultMinStock = Math.max(0, Number(payload.default_min_stock));
    }
    if (payload.enable_low_stock_alerts !== undefined) {
      updates.enableLowStockAlerts = Boolean(payload.enable_low_stock_alerts);
    }
    if (payload.default_currency !== undefined) {
      updates.defaultCurrency = payload.default_currency.trim().slice(0, 8) || 'INR';
    }
    if (payload.compact_product_table !== undefined) {
      updates.compactProductTable = Boolean(payload.compact_product_table);
    }

    await updateDoc(ref, updates);
    const snap = await getDoc(ref);
    const s = snap.data()!;
    return {
      id: 'default',
      business_id: businessId,
      invoice_prefix: s.invoicePrefix as string,
      po_prefix: s.poPrefix as string,
      invoice_footer: (s.invoiceFooter as string) || '',
      default_tax_rate: Number(s.defaultTaxRate),
      default_min_stock: Number(s.defaultMinStock),
      enable_low_stock_alerts: Boolean(s.enableLowStockAlerts),
      default_currency: s.defaultCurrency as string,
      compact_product_table: Boolean(s.compactProductTable),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserProfile(
  userId: string,
  payload: Partial<Pick<Profile, 'full_name' | 'phone' | 'avatar_url'>>
): Promise<Profile> {
  const uid = auth.currentUser?.uid;
  if (!uid || uid !== userId) throw new Error('Authentication required');

  const pubRef = doc(db, 'users', userId);
  const privRef = doc(db, 'users', userId, 'private', 'info');

  try {
    const batch = writeBatch(db);
    if (payload.full_name !== undefined) {
      batch.update(pubRef, {
        displayName: payload.full_name.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }

    const privUpdates: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (payload.full_name !== undefined) {
      privUpdates.fullName = payload.full_name.trim().slice(0, 120);
    }
    if (payload.phone !== undefined) {
      privUpdates.phone = payload.phone?.trim().slice(0, 32) || null;
    }
    if (payload.avatar_url !== undefined) {
      privUpdates.avatarUrl = payload.avatar_url?.slice(0, 500) || null;
    }

    batch.update(privRef, privUpdates);
    await batch.commit();

    const snap = await getDoc(privRef);
    const p = snap.data()!;
    return {
      id: userId,
      full_name: p.fullName as string,
      email: p.email as string,
      phone: (p.phone as string) ?? null,
      avatar_url: (p.avatarUrl as string) ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}/private/info`);
  }
}

export async function loadDemoDataForBusiness(businessId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const existingDemo = await getDocs(
    query(
      collection(db, `businesses/${businessId}/products`),
      where('ownerId', '==', uid),
      where('isDemo', '==', true),
      limit(1)
    )
  );
  if (!existingDemo.empty) {
    throw new Error('Sample demo data has already been loaded for this business.');
  }

  try {
    const batch = writeBatch(db);

    // 1. Categories (5)
    const cats = [
      { id: docId(), name: 'Electronics & Computing', description: 'Laptops, monitors, tablets, and smart hardware' },
      { id: docId(), name: 'Computer Peripherals', description: 'Keyboards, mice, webcams, docks, and cables' },
      { id: docId(), name: 'Networking & Wi-Fi', description: 'Routers, switches, and mesh access points' },
      { id: docId(), name: 'Office Stationery', description: 'A4 paper, thermal rolls, toners, and binders' },
      { id: docId(), name: 'Packaging & Supplies', description: 'Corrugated boxes, shipping labels, and stretch film' },
    ];
    for (const c of cats) {
      batch.set(doc(db, `businesses/${businessId}/categories`, c.id), {
        businessId,
        ownerId: uid,
        name: c.name,
        description: c.description,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 2. Suppliers (4)
    const sups = [
      {
        id: docId(),
        code: 'SUP-D01',
        name: 'Apex Digital Distributors',
        company: 'Apex Digital India Pvt Ltd',
        contact: 'Rajesh Sharma',
        phone: '+91 98201 44510',
        email: 'orders@apexdigital.in',
        city: 'Mumbai',
        state: 'Maharashtra',
      },
      {
        id: docId(),
        code: 'SUP-D02',
        name: 'Kaveri Peripherals Co.',
        company: 'Kaveri Tech Imports LLP',
        contact: 'Suresh Iyer',
        phone: '+91 98450 22190',
        email: 'supply@kaveritech.in',
        city: 'Bengaluru',
        state: 'Karnataka',
      },
      {
        id: docId(),
        code: 'SUP-D03',
        name: 'Navratna Paper & Print',
        company: 'Navratna Stationery Mills',
        contact: 'Ananya Verma',
        phone: '+91 98112 77834',
        email: 'sales@navratnapaper.in',
        city: 'New Delhi',
        state: 'Delhi',
      },
      {
        id: docId(),
        code: 'SUP-D04',
        name: 'Shree Ganesh Packaging',
        company: 'Shree Ganesh Polypack',
        contact: 'Mahesh Patel',
        phone: '+91 98250 61209',
        email: 'dispatch@ganeshpack.in',
        city: 'Ahmedabad',
        state: 'Gujarat',
      },
    ];
    for (const s of sups) {
      batch.set(doc(db, `businesses/${businessId}/suppliers`, s.id), {
        businessId,
        ownerId: uid,
        supplierCode: s.code,
        name: s.name,
        companyName: s.company,
        contactPerson: s.contact,
        phone: s.phone,
        email: s.email,
        address: null,
        city: s.city,
        state: s.state,
        postalCode: null,
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Customers (5)
    const custs = [
      { id: docId(), code: 'CUST-D01', name: 'Aarav Retail Enterprises', phone: '+91 98765 11223', city: 'Pune', state: 'Maharashtra' },
      { id: docId(), code: 'CUST-D02', name: 'Priya Nair', phone: '+91 98470 55432', city: 'Kochi', state: 'Kerala' },
      { id: docId(), code: 'CUST-D03', name: 'Vikram Tech Solutions', phone: '+91 98104 88321', city: 'Gurugram', state: 'Haryana' },
      { id: docId(), code: 'CUST-D04', name: 'Meera Stationery Mart', phone: '+91 97901 66712', city: 'Chennai', state: 'Tamil Nadu' },
      { id: docId(), code: 'CUST-D05', name: 'Rohan Hardware & Office', phone: '+91 98260 33901', city: 'Indore', state: 'Madhya Pradesh' },
    ];
    for (const c of custs) {
      batch.set(doc(db, `businesses/${businessId}/customers`, c.id), {
        businessId,
        ownerId: uid,
        customerCode: c.code,
        fullName: c.name,
        phone: c.phone,
        email: null,
        address: null,
        city: c.city,
        state: c.state,
        postalCode: null,
        registrationDate: isoDateDaysAgo(60),
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 4. 15 Sample Products
    const products = [
      { id: docId(), code: 'PRD-D01', name: 'ProBook 14 Business Laptop', sku: 'SKU-LAP-101', cat: cats[0], sup: sups[0], brand: 'HP', buy: 42500, sell: 54990, stock: 14, min: 5 },
      { id: docId(), code: 'PRD-D02', name: 'UltraSharp 24" IPS Monitor', sku: 'SKU-MON-102', cat: cats[0], sup: sups[0], brand: 'Dell', buy: 12200, sell: 16490, stock: 18, min: 6 },
      { id: docId(), code: 'PRD-D03', name: 'TabPro 11" Wi-Fi 128GB', sku: 'SKU-TAB-103', cat: cats[0], sup: sups[0], brand: 'Lenovo', buy: 18500, sell: 23990, stock: 4, min: 5 },
      { id: docId(), code: 'PRD-D04', name: 'Mechanical Wireless Keyboard', sku: 'SKU-KEY-201', cat: cats[1], sup: sups[1], brand: 'Logitech', buy: 2800, sell: 3990, stock: 32, min: 10 },
      { id: docId(), code: 'PRD-D05', name: 'Ergonomic Silent Mouse', sku: 'SKU-MOU-202', cat: cats[1], sup: sups[1], brand: 'Logitech', buy: 950, sell: 1490, stock: 45, min: 12 },
      { id: docId(), code: 'PRD-D06', name: 'USB-C 8-in-1 Hub Adapter', sku: 'SKU-HUB-203', cat: cats[1], sup: sups[1], brand: 'Anker', buy: 1450, sell: 2290, stock: 3, min: 8 },
      { id: docId(), code: 'PRD-D07', name: 'Full HD 1080p Office Webcam', sku: 'SKU-CAM-204', cat: cats[1], sup: sups[1], brand: 'Logitech', buy: 2400, sell: 3490, stock: 0, min: 5 },
      { id: docId(), code: 'PRD-D08', name: 'AX3000 Dual-Band Wi-Fi 6 Router', sku: 'SKU-RTR-301', cat: cats[2], sup: sups[0], brand: 'TP-Link', buy: 3600, sell: 4990, stock: 16, min: 5 },
      { id: docId(), code: 'PRD-D09', name: '8-Port Gigabit Desktop Switch', sku: 'SKU-SWT-302', cat: cats[2], sup: sups[0], brand: 'D-Link', buy: 1250, sell: 1890, stock: 22, min: 6 },
      { id: docId(), code: 'PRD-D10', name: 'Cat6 Shielded LAN Patch Cable 10m', sku: 'SKU-CBL-303', cat: cats[2], sup: sups[1], brand: 'Belkin', buy: 320, sell: 590, stock: 60, min: 15 },
      { id: docId(), code: 'PRD-D11', name: 'A4 Copier Paper 75 GSM (500 Sheets)', sku: 'SKU-PPR-401', cat: cats[3], sup: sups[2], brand: 'JK Copier', buy: 215, sell: 310, stock: 120, min: 25 },
      { id: docId(), code: 'PRD-D12', name: 'Thermal Billing Rolls 80mm (Pack of 10)', sku: 'SKU-THM-402', cat: cats[3], sup: sups[2], brand: 'Navratna', buy: 380, sell: 550, stock: 6, min: 10 },
      { id: docId(), code: 'PRD-D13', name: 'LaserJet Black Toner Cartridge 12A', sku: 'SKU-TON-403', cat: cats[3], sup: sups[2], brand: 'HP', buy: 1650, sell: 2450, stock: 0, min: 4 },
      { id: docId(), code: 'PRD-D14', name: '3-Ply Corrugated Shipping Box (Pack 25)', sku: 'SKU-BOX-501', cat: cats[4], sup: sups[3], brand: 'GaneshPack', buy: 620, sell: 920, stock: 38, min: 10 },
      { id: docId(), code: 'PRD-D15', name: '4x6 Direct Thermal Shipping Labels (1000)', sku: 'SKU-LBL-502', cat: cats[4], sup: sups[3], brand: 'GaneshPack', buy: 290, sell: 460, stock: 28, min: 8 },
    ];

    for (const p of products) {
      batch.set(doc(db, `businesses/${businessId}/products`, p.id), {
        businessId,
        ownerId: uid,
        productCode: p.code,
        name: p.name,
        sku: p.sku,
        barcode: null,
        imageUrl: null,
        categoryId: p.cat.id,
        categoryName: p.cat.name,
        brand: p.brand,
        description: `Sample demo product in ${p.cat.name}`,
        purchasePrice: p.buy,
        sellingPrice: p.sell,
        openingStock: p.stock,
        currentStock: p.stock,
        minStockLevel: p.min,
        supplierId: p.sup.id,
        supplierName: p.sup.name,
        status: 'active',
        isDemo: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 5. Sample Sales (3 confirmed + 1 draft)
    const sale1Id = docId();
    const sale1Sub = 2 * 54990 + 2 * 16490; // 1,42,960
    const sale1Tax = Number((sale1Sub * 0.18).toFixed(2)); // 25,732.80
    const sale1Grand = sale1Sub + sale1Tax; // 1,68,692.80
    batch.set(doc(db, `businesses/${businessId}/sales`, sale1Id), {
      businessId,
      ownerId: uid,
      invoiceNumber: 'INV-DEMO-001',
      customerId: custs[0].id,
      customerName: custs[0].name,
      customerPhone: custs[0].phone,
      saleDate: isoDateDaysAgo(35),
      status: 'confirmed',
      subtotal: sale1Sub,
      discount: 0,
      tax: sale1Tax,
      grandTotal: sale1Grand,
      amountPaid: sale1Grand,
      dueAmount: 0,
      paymentMethod: 'Bank Transfer',
      paymentStatus: 'paid',
      notes: 'Demo corporate workstation order',
      itemCount: 2,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale1Id,
      productId: products[0].id,
      productName: products[0].name,
      sku: products[0].sku,
      quantity: 2,
      unitPrice: 54990,
      unitCost: 42500,
      lineTotal: 109980,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale1Id,
      productId: products[1].id,
      productName: products[1].name,
      sku: products[1].sku,
      quantity: 2,
      unitPrice: 16490,
      unitCost: 12200,
      lineTotal: 32980,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const sale2Id = docId();
    const sale2Sub = 3 * 3990 + 5 * 1490 + 2 * 4990; // 29,400
    const sale2Tax = Number((sale2Sub * 0.18).toFixed(2)); // 5,292
    const sale2Grand = sale2Sub + sale2Tax; // 34,692
    const sale2Paid = 20000;
    batch.set(doc(db, `businesses/${businessId}/sales`, sale2Id), {
      businessId,
      ownerId: uid,
      invoiceNumber: 'INV-DEMO-002',
      customerId: custs[2].id,
      customerName: custs[2].name,
      customerPhone: custs[2].phone,
      saleDate: isoDateDaysAgo(12),
      status: 'confirmed',
      subtotal: sale2Sub,
      discount: 0,
      tax: sale2Tax,
      grandTotal: sale2Grand,
      amountPaid: sale2Paid,
      dueAmount: sale2Grand - sale2Paid,
      paymentMethod: 'UPI',
      paymentStatus: 'partially_paid',
      notes: 'Balance due within 15 days',
      itemCount: 3,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale2Id,
      productId: products[3].id,
      productName: products[3].name,
      sku: products[3].sku,
      quantity: 3,
      unitPrice: 3990,
      unitCost: 2800,
      lineTotal: 11970,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale2Id,
      productId: products[4].id,
      productName: products[4].name,
      sku: products[4].sku,
      quantity: 5,
      unitPrice: 1490,
      unitCost: 950,
      lineTotal: 7450,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale2Id,
      productId: products[7].id,
      productName: products[7].name,
      sku: products[7].sku,
      quantity: 2,
      unitPrice: 4990,
      unitCost: 3600,
      lineTotal: 9980,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const sale3Id = docId();
    const sale3Sub = 20 * 310 + 4 * 920; // 9,880
    const sale3Tax = Number((sale3Sub * 0.12).toFixed(2)); // 1,185.60
    const sale3Grand = sale3Sub + sale3Tax; // 11,065.60
    batch.set(doc(db, `businesses/${businessId}/sales`, sale3Id), {
      businessId,
      ownerId: uid,
      invoiceNumber: 'INV-DEMO-003',
      customerId: custs[3].id,
      customerName: custs[3].name,
      customerPhone: custs[3].phone,
      saleDate: isoDateDaysAgo(3),
      status: 'confirmed',
      subtotal: sale3Sub,
      discount: 0,
      tax: sale3Tax,
      grandTotal: sale3Grand,
      amountPaid: sale3Grand,
      dueAmount: 0,
      paymentMethod: 'Cash',
      paymentStatus: 'paid',
      notes: 'Counter pickup delivery',
      itemCount: 2,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale3Id,
      productId: products[10].id,
      productName: products[10].name,
      sku: products[10].sku,
      quantity: 20,
      unitPrice: 310,
      unitCost: 215,
      lineTotal: 6200,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/saleItems`, docId()), {
      businessId,
      ownerId: uid,
      saleId: sale3Id,
      productId: products[13].id,
      productName: products[13].name,
      sku: products[13].sku,
      quantity: 4,
      unitPrice: 920,
      unitCost: 620,
      lineTotal: 3680,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 6. Sample Purchases (2 received, 1 ordered)
    const po1Id = docId();
    const po1Total = 5 * 42500 + 6 * 12200; // 2,85,700
    batch.set(doc(db, `businesses/${businessId}/purchases`, po1Id), {
      businessId,
      ownerId: uid,
      poNumber: 'PO-DEMO-001',
      supplierId: sups[0].id,
      supplierName: sups[0].name,
      purchaseDate: isoDateDaysAgo(40),
      status: 'received',
      subtotal: po1Total,
      discount: 0,
      tax: 0,
      totalAmount: po1Total,
      amountPaid: po1Total,
      dueAmount: 0,
      paymentMethod: 'Bank Transfer',
      paymentStatus: 'paid',
      notes: 'Initial quarterly hardware restock',
      itemCount: 2,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/purchaseItems`, docId()), {
      businessId,
      ownerId: uid,
      purchaseId: po1Id,
      productId: products[0].id,
      productName: products[0].name,
      sku: products[0].sku,
      quantity: 5,
      purchasePrice: 42500,
      lineTotal: 212500,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/purchaseItems`, docId()), {
      businessId,
      ownerId: uid,
      purchaseId: po1Id,
      productId: products[1].id,
      productName: products[1].name,
      sku: products[1].sku,
      quantity: 6,
      purchasePrice: 12200,
      lineTotal: 73200,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const po2Id = docId();
    const po2Total = 10 * 2800 + 15 * 950; // 42,250
    batch.set(doc(db, `businesses/${businessId}/purchases`, po2Id), {
      businessId,
      ownerId: uid,
      poNumber: 'PO-DEMO-002',
      supplierId: sups[1].id,
      supplierName: sups[1].name,
      purchaseDate: isoDateDaysAgo(16),
      status: 'received',
      subtotal: po2Total,
      discount: 0,
      tax: 0,
      totalAmount: po2Total,
      amountPaid: 25000,
      dueAmount: 17250,
      paymentMethod: 'UPI',
      paymentStatus: 'partially_paid',
      notes: 'Peripherals batch #2',
      itemCount: 2,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/purchaseItems`, docId()), {
      businessId,
      ownerId: uid,
      purchaseId: po2Id,
      productId: products[3].id,
      productName: products[3].name,
      sku: products[3].sku,
      quantity: 10,
      purchasePrice: 2800,
      lineTotal: 28000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/purchaseItems`, docId()), {
      businessId,
      ownerId: uid,
      purchaseId: po2Id,
      productId: products[4].id,
      productName: products[4].name,
      sku: products[4].sku,
      quantity: 15,
      purchasePrice: 950,
      lineTotal: 14250,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 7. Payments
    batch.set(doc(db, `businesses/${businessId}/payments`, docId()), {
      businessId,
      ownerId: uid,
      paymentNumber: 'PAY-DEMO-001',
      partyType: 'customer',
      customerId: custs[0].id,
      supplierId: null,
      partyName: custs[0].name,
      saleId: sale1Id,
      purchaseId: null,
      referenceDoc: 'INV-DEMO-001',
      paymentDate: isoDateDaysAgo(35),
      amount: sale1Grand,
      paymentMethod: 'Bank Transfer',
      referenceNote: 'NEFT full settlement',
      isAdvance: false,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/payments`, docId()), {
      businessId,
      ownerId: uid,
      paymentNumber: 'PAY-DEMO-002',
      partyType: 'customer',
      customerId: custs[2].id,
      supplierId: null,
      partyName: custs[2].name,
      saleId: sale2Id,
      purchaseId: null,
      referenceDoc: 'INV-DEMO-002',
      paymentDate: isoDateDaysAgo(12),
      amount: sale2Paid,
      paymentMethod: 'UPI',
      referenceNote: 'Part payment via UPI',
      isAdvance: false,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/payments`, docId()), {
      businessId,
      ownerId: uid,
      paymentNumber: 'PAY-DEMO-003',
      partyType: 'customer',
      customerId: custs[3].id,
      supplierId: null,
      partyName: custs[3].name,
      saleId: sale3Id,
      purchaseId: null,
      referenceDoc: 'INV-DEMO-003',
      paymentDate: isoDateDaysAgo(3),
      amount: sale3Grand,
      paymentMethod: 'Cash',
      referenceNote: 'Cash counter payment',
      isAdvance: false,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/payments`, docId()), {
      businessId,
      ownerId: uid,
      paymentNumber: 'PAY-DEMO-004',
      partyType: 'supplier',
      customerId: null,
      supplierId: sups[0].id,
      partyName: sups[0].name,
      saleId: null,
      purchaseId: po1Id,
      referenceDoc: 'PO-DEMO-001',
      paymentDate: isoDateDaysAgo(40),
      amount: po1Total,
      paymentMethod: 'Bank Transfer',
      referenceNote: 'RTGS supplier payment',
      isAdvance: false,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 8. Stock Movements & Notifications for low/out-of-stock demo SKUs
    batch.set(doc(db, `businesses/${businessId}/stockMovements`, docId()), {
      businessId,
      ownerId: uid,
      productId: products[0].id,
      productName: products[0].name,
      sku: products[0].sku,
      movementType: 'purchase_receive',
      quantity: 5,
      previousStock: 11,
      newStock: 16,
      referenceType: 'purchase',
      referenceId: po1Id,
      reason: 'Purchase received (PO-DEMO-001)',
      notes: null,
      movementDate: isoDateDaysAgo(40),
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, `businesses/${businessId}/stockMovements`, docId()), {
      businessId,
      ownerId: uid,
      productId: products[0].id,
      productName: products[0].name,
      sku: products[0].sku,
      movementType: 'sale',
      quantity: -2,
      previousStock: 16,
      newStock: 14,
      referenceType: 'sale',
      referenceId: sale1Id,
      reason: 'Sale confirmed (INV-DEMO-001)',
      notes: null,
      movementDate: isoDateDaysAgo(35),
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const lowAlerts = [
      products[2],
      products[5],
      products[6],
      products[11],
      products[12],
    ];
    for (const item of lowAlerts) {
      const isOut = item.stock === 0;
      batch.set(doc(db, `businesses/${businessId}/notifications`, docId()), {
        businessId,
        ownerId: uid,
        type: isOut ? 'out_of_stock' : 'low_stock',
        title: isOut ? 'Out of Stock Alert' : 'Low Stock Alert',
        message: `${item.name} (${item.sku}) has ${item.stock} units remaining (min: ${item.min}).`,
        severity: isOut ? 'danger' : 'warning',
        isRead: false,
        referenceType: 'product',
        referenceId: item.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `businesses/${businessId}/demo`);
  }
}
