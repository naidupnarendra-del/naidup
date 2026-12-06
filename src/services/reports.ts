import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { fetchProducts } from './products';
import { fetchSales } from './sales';
import { fetchPurchases } from './purchases';
import { fetchPayments } from './payments';
import { fetchStockMovements } from './inventory';
import type { Payment, Product, Purchase, Sale, StockMovement } from '@/src/types/database';

export interface BusinessDataset {
  products: Product[];
  sales: Sale[];
  purchases: Purchase[];
  payments: Payment[];
  movements: StockMovement[];
  customerCount: number;
  supplierCount: number;
}

export async function fetchBusinessDataset(businessId: string): Promise<BusinessDataset> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return {
      products: [],
      sales: [],
      purchases: [],
      payments: [],
      movements: [],
      customerCount: 0,
      supplierCount: 0,
    };
  }

  try {
    const [products, sales, purchases, payments, movements, custSnap, supSnap] = await Promise.all([
      fetchProducts(businessId),
      fetchSales(businessId),
      fetchPurchases(businessId),
      fetchPayments(businessId),
      fetchStockMovements(businessId, 60),
      getDocs(
        query(collection(db, `businesses/${businessId}/customers`), where('ownerId', '==', uid), limit(300))
      ),
      getDocs(
        query(collection(db, `businesses/${businessId}/suppliers`), where('ownerId', '==', uid), limit(300))
      ),
    ]);

    return {
      products,
      sales,
      purchases,
      payments,
      movements,
      customerCount: custSnap.size,
      supplierCount: supSnap.size,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `businesses/${businessId}`);
  }
}

export function computeFinancialSummary(sales: Sale[], purchases: Purchase[]) {
  const confirmedSales = sales.filter((s) => s.status === 'confirmed');
  const receivedPurchases = purchases.filter((p) => p.status === 'received');

  const grossSalesRevenue = confirmedSales.reduce((sum, s) => sum + Number(s.grand_total), 0);
  const netSalesRevenue = confirmedSales.reduce(
    (sum, s) => sum + Math.max(0, Number(s.subtotal) - Number(s.discount)),
    0
  );
  const totalTaxCollected = confirmedSales.reduce((sum, s) => sum + Number(s.tax), 0);
  const costOfGoodsSold = confirmedSales.reduce((sum, s) => {
    const itemsCost = (s.sale_items ?? []).reduce(
      (iSum, item) => iSum + Number(item.quantity) * Number(item.unit_cost),
      0
    );
    return sum + itemsCost;
  }, 0);

  const grossProfit = netSalesRevenue - costOfGoodsSold;
  const totalPurchaseCost = receivedPurchases.reduce((sum, p) => sum + Number(p.total_amount), 0);
  const customerOutstanding = confirmedSales.reduce((sum, s) => sum + Number(s.due_amount), 0);
  const supplierOutstanding = purchases
    .filter((p) => p.status !== 'cancelled')
    .reduce((sum, p) => sum + Number(p.due_amount), 0);

  return {
    grossSalesRevenue,
    netSalesRevenue,
    totalTaxCollected,
    costOfGoodsSold,
    grossProfit,
    grossMarginPct: netSalesRevenue > 0 ? (grossProfit / netSalesRevenue) * 100 : 0,
    totalPurchaseCost,
    customerOutstanding,
    supplierOutstanding,
  };
}
