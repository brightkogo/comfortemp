import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CartItem,
  Category,
  CustomerTier,
  FLAT_SHIPPING_FEE,
  FREE_SHIPPING_THRESHOLD,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  SCHEMA_LIMITS,
  sanitizeId,
  slugify,
  UserProfile,
} from '../types/commerce';
import { SEED_CATEGORIES, SEED_PRODUCTS } from '../data/seedCatalog';

export function generateTrackingCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `CE-${suffix}`;
}

export async function seedDefaultCatalog(): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const cat of SEED_CATEGORIES) {
      const catRef = doc(db, 'categories', cat.id);
      batch.set(catRef, {
        ...cat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    for (const prod of SEED_PRODUCTS) {
      const prodRef = doc(db, 'products', prod.id);
      batch.set(prodRef, {
        ...prod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'categories,products');
  }
}

export async function upsertCustomerProfile(
  user: User,
  overrides?: Partial<Pick<UserProfile, 'displayName' | 'phone' | 'shippingAddress' | 'city' | 'country'>>
): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (overrides?.displayName || user.displayName || user.email?.split('@')[0] || 'Guest').slice(0, 100),
        email: (user.email || 'customer@comfortempire.com').slice(0, 150),
        phone: (overrides?.phone || '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
        shippingAddress: (overrides?.shippingAddress || '').slice(0, SCHEMA_LIMITS.ADDRESS_MAX),
        city: (overrides?.city || '').slice(0, SCHEMA_LIMITS.CITY_MAX),
        country: (overrides?.country || '').slice(0, SCHEMA_LIMITS.COUNTRY_MAX),
        tier: 'standard',
        notes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (overrides) {
      await updateDoc(userRef, {
        displayName: (overrides.displayName ?? snap.data().displayName ?? 'Customer').slice(0, 100),
        phone: (overrides.phone ?? snap.data().phone ?? '').slice(0, SCHEMA_LIMITS.PHONE_MAX),
        shippingAddress: (overrides.shippingAddress ?? snap.data().shippingAddress ?? '').slice(0, SCHEMA_LIMITS.ADDRESS_MAX),
        city: (overrides.city ?? snap.data().city ?? '').slice(0, SCHEMA_LIMITS.CITY_MAX),
        country: (overrides.country ?? snap.data().country ?? '').slice(0, SCHEMA_LIMITS.COUNTRY_MAX),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminUpdateCustomer(
  userId: string,
  updates: { tier: CustomerTier; notes: string }
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      tier: updates.tier,
      notes: updates.notes.slice(0, SCHEMA_LIMITS.CUSTOMER_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface PlaceOrderInput {
  user: User;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  country: string;
  paymentMethod: PaymentMethod;
  paymentSummary: string;
  cart: CartItem[];
  persistedProductIds: Set<string>;
}

export async function placeOrderBatch(input: PlaceOrderInput): Promise<{
  orderId: string;
  trackingCode: string;
  emailNotified: boolean;
}> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const trackingCode = generateTrackingCode();
  const subtotal = Number(
    input.cart.reduce((sum, item) => sum + item.product.price * item.quantity, 0).toFixed(2)
  );
  const shippingFee = subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
  const totalAmount = Number((subtotal + shippingFee).toFixed(2));
  const itemCount = input.cart.reduce((sum, item) => sum + item.quantity, 0);
  const primaryItemName =
    input.cart.length > 1
      ? `${input.cart[0].product.name} (+${input.cart.length - 1} more)`.slice(0, SCHEMA_LIMITS.NAME_MAX)
      : input.cart[0].product.name.slice(0, SCHEMA_LIMITS.NAME_MAX);

  const paymentStatus: PaymentStatus =
    input.paymentMethod === 'card'
      ? 'paid'
      : input.paymentMethod === 'bank_transfer'
      ? 'pending_verification'
      : 'cod_pending';

  const statusNote =
    input.paymentMethod === 'card'
      ? 'Payment authorized via Comfort Empire Checkout. Preparing order for verification.'
      : input.paymentMethod === 'bank_transfer'
      ? 'Order received. Transfer confirmation queued for treasury verification.'
      : 'Cash on Delivery order placed. Courier confirmation scheduled.';

  const estimatedDelivery = '3–5 Business Days';
  const carrier = 'Comfort Express Courier';

  try {
    const batch = writeBatch(db);
    const orderRef = doc(db, 'orders', orderId);
    const trackerRef = doc(db, 'orderTrackers', trackingCode);

    batch.set(orderRef, {
      id: orderId,
      trackingCode,
      customerId: input.user.uid,
      customerName: input.customerName.trim().slice(0, 100),
      customerEmail: (input.user.email || 'customer@comfortempire.com').slice(0, 150),
      customerPhone: input.customerPhone.trim().slice(0, SCHEMA_LIMITS.PHONE_MAX),
      shippingAddress: input.shippingAddress.trim().slice(0, SCHEMA_LIMITS.ADDRESS_MAX),
      city: input.city.trim().slice(0, SCHEMA_LIMITS.CITY_MAX),
      country: input.country.trim().slice(0, SCHEMA_LIMITS.COUNTRY_MAX),
      paymentMethod: input.paymentMethod,
      paymentSummary: input.paymentSummary.trim().slice(0, 80),
      paymentStatus,
      status: 'placed',
      carrier,
      statusNote: statusNote.slice(0, SCHEMA_LIMITS.NOTE_MAX),
      estimatedDelivery,
      subtotal,
      shippingFee,
      totalAmount,
      itemCount,
      primaryItemName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(trackerRef, {
      trackingCode,
      orderId,
      customerId: input.user.uid,
      status: 'placed',
      statusNote: statusNote.slice(0, SCHEMA_LIMITS.NOTE_MAX),
      carrier,
      estimatedDelivery,
      cityRegion: `${input.city.trim()}, ${input.country.trim()}`.slice(0, 120),
      itemCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    input.cart.forEach((item, idx) => {
      const itemId = `item_${idx + 1}_${sanitizeId(item.product.id).slice(0, 24)}`;
      const itemRef = doc(collection(db, 'orders', orderId, 'items'), itemId);
      batch.set(itemRef, {
        id: itemId,
        customerId: input.user.uid,
        productId: item.product.id,
        sku: item.product.sku.slice(0, SCHEMA_LIMITS.SKU_MAX),
        name: item.product.name.slice(0, SCHEMA_LIMITS.NAME_MAX),
        categoryName: item.product.categoryName.slice(0, SCHEMA_LIMITS.CAT_NAME_MAX),
        variant: (item.variant || '').slice(0, 60),
        quantity: item.quantity,
        unitPrice: item.product.price,
        lineTotal: Number((item.product.price * item.quantity).toFixed(2)),
        imageUrl: (item.product.imageUrl || '').slice(0, SCHEMA_LIMITS.URL_MAX),
        visualKey: (item.product.visualKey || '').slice(0, 64),
      });

      if (input.persistedProductIds.has(item.product.id) && item.product.stock >= item.quantity) {
        const prodRef = doc(db, 'products', item.product.id);
        batch.update(prodRef, {
          stock: Math.max(0, item.product.stock - item.quantity),
          lastOrderId: orderId,
          updatedAt: serverTimestamp(),
        });
      }
    });

    await batch.commit();

    let emailNotified = false;
    try {
      const idToken = await input.user.getIdToken();
      const notifyRes = await fetch('/api/orders/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orderId,
          trackingCode,
          customerName: input.customerName.trim(),
          customerEmail: input.user.email || 'customer@comfortempire.com',
          customerPhone: input.customerPhone.trim(),
          shippingAddress: input.shippingAddress.trim(),
          city: input.city.trim(),
          country: input.country.trim(),
          paymentMethod: input.paymentMethod,
          paymentSummary: input.paymentSummary.trim(),
          totalAmount,
          items: input.cart.map((item) => ({
            name: item.product.name,
            sku: item.product.sku,
            variant: item.variant || 'Standard',
            quantity: item.quantity,
            lineTotal: Number((item.product.price * item.quantity).toFixed(2)),
          })),
        }),
      });
      if (notifyRes.ok) {
        const data = (await notifyRes.json()) as { delivered?: boolean };
        emailNotified = Boolean(data.delivered);
      }
    } catch {
      // Email notification failure must not block a committed order
    }

    return { orderId, trackingCode, emailNotified };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function updateOrderAndTracker(
  order: Order,
  updates: {
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    carrier: string;
    statusNote: string;
    estimatedDelivery: string;
  }
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'orders', order.id), {
      status: updates.status,
      paymentStatus: updates.paymentStatus,
      carrier: updates.carrier.trim().slice(0, SCHEMA_LIMITS.CARRIER_MAX),
      statusNote: updates.statusNote.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX),
      estimatedDelivery: updates.estimatedDelivery.trim().slice(0, SCHEMA_LIMITS.ETA_MAX),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orderTrackers', order.trackingCode), {
      status: updates.status,
      carrier: updates.carrier.trim().slice(0, SCHEMA_LIMITS.CARRIER_MAX),
      statusNote: updates.statusNote.trim().slice(0, SCHEMA_LIMITS.NOTE_MAX),
      estimatedDelivery: updates.estimatedDelivery.trim().slice(0, SCHEMA_LIMITS.ETA_MAX),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelPlacedOrder(order: Order): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    const note = 'Cancelled by customer prior to dispatch.';
    batch.update(doc(db, 'orders', order.id), {
      status: 'cancelled',
      statusNote: note,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orderTrackers', order.trackingCode), {
      status: 'cancelled',
      statusNote: note,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveCategory(
  input: {
    id?: string;
    name: string;
    description: string;
    displayOrder: number;
    isActive: boolean;
  },
  isNew: boolean
): Promise<void> {
  const id = input.id ? sanitizeId(input.id) : `cat_${slugify(input.name)}_${Date.now().toString(36)}`;
  const path = `categories/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'categories', id), {
        id,
        name: input.name.trim().slice(0, SCHEMA_LIMITS.CAT_NAME_MAX),
        slug: slugify(input.name),
        description: input.description.trim().slice(0, SCHEMA_LIMITS.CAT_DESC_MAX),
        displayOrder: Math.max(0, Math.min(10000, Math.round(input.displayOrder))),
        isActive: input.isActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'categories', id), {
        name: input.name.trim().slice(0, SCHEMA_LIMITS.CAT_NAME_MAX),
        slug: slugify(input.name),
        description: input.description.trim().slice(0, SCHEMA_LIMITS.CAT_DESC_MAX),
        displayOrder: Math.max(0, Math.min(10000, Math.round(input.displayOrder))),
        isActive: input.isActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCategoryDoc(categoryId: string): Promise<void> {
  const path = `categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveProduct(
  input: Omit<Product, 'createdAt' | 'updatedAt' | 'lastOrderId'>,
  isNew: boolean
): Promise<void> {
  const id = isNew ? `prod_${slugify(input.name).slice(0, 24)}_${Date.now().toString(36)}` : sanitizeId(input.id);
  const path = `products/${id}`;
  const cleanVariants = input.variants
    .map((v) => v.trim().slice(0, SCHEMA_LIMITS.VARIANT_MAX))
    .filter(Boolean)
    .slice(0, SCHEMA_LIMITS.VARIANTS_COUNT_MAX);

  const payload = {
    sku: input.sku.trim().slice(0, SCHEMA_LIMITS.SKU_MAX),
    name: input.name.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
    categoryId: sanitizeId(input.categoryId),
    categoryName: input.categoryName.trim().slice(0, SCHEMA_LIMITS.CAT_NAME_MAX),
    brand: input.brand.trim().slice(0, SCHEMA_LIMITS.BRAND_MAX),
    price: Math.max(0.01, Number(input.price)),
    compareAtPrice: Math.max(0, Number(input.compareAtPrice || 0)),
    stock: Math.max(0, Math.round(Number(input.stock))),
    description: input.description.trim().slice(0, SCHEMA_LIMITS.DESC_MAX),
    imageUrl: (input.imageUrl || '').trim().slice(0, SCHEMA_LIMITS.URL_MAX),
    visualKey: (input.visualKey || 'footwear').trim().slice(0, 64),
    variants: cleanVariants,
    featured: Boolean(input.featured),
    status: input.status,
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'products', id), {
        id,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'products', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteProductDoc(productId: string): Promise<void> {
  const path = `products/${productId}`;
  try {
    await deleteDoc(doc(db, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function grantAdminAccess(uid: string, email: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: email.trim().slice(0, 150),
      addedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminAccess(uid: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

