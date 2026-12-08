import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { SEED_CATEGORIES, SEED_PRODUCTS } from './data/seedCatalog';
import { seedDefaultCatalog, upsertCustomerProfile } from './lib/storefrontService';
import { CartItem, Category, Order, Product, UserProfile } from './types/commerce';
import { AppView, TopBar } from './components/TopBar';
import { StorefrontView } from './components/StorefrontView';
import { ProductDetailModal } from './components/ProductDetailModal';
import { BagCheckoutDrawer } from './components/BagCheckoutDrawer';
import { OrderTrackingView } from './components/OrderTrackingView';
import { CustomerOrdersView } from './components/CustomerOrdersView';
import { AdminDashboardView } from './components/AdminDashboardView';

const CART_STORAGE_KEY = 'comfort_empire_bag_v1';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('shop');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [firestoreCategories, setFirestoreCategories] = useState<Category[]>([]);
  const [firestoreProducts, setFirestoreProducts] = useState<Product[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [userOrders, setUserOrders] = useState<Order[]>([]);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [bagOpen, setBagOpen] = useState(false);
  const [trackingCodeToView, setTrackingCodeToView] = useState('');
  const autoSeededRef = useRef(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as CartItem[];
    } catch {
      // ignore invalid storage
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  // 1. Auth Listener & Admin Verification
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setIsAdminDoc(false);
        setProfile(null);
        setUserOrders([]);
        return;
      }

      try {
        await upsertCustomerProfile(nextUser);
      } catch {
        // handled by ErrorBoundary / logs if permissions fail
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        setIsAdminDoc(adminSnap.exists());
      } catch {
        setIsAdminDoc(false);
      }
    });
    return () => unsub();
  }, []);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email === BOOTSTRAPPED_ADMIN_EMAIL || isAdminDoc)
  );

  // 2. Public Storefront Catalog Listeners (Categories & Products)
  useEffect(() => {
    const unsubCats = onSnapshot(
      collection(db, 'categories'),
      (snap) => {
        setFirestoreCategories(snap.docs.map((d) => d.data() as Category));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'categories')
    );

    const unsubProds = onSnapshot(
      collection(db, 'products'),
      (snap) => {
        setFirestoreProducts(snap.docs.map((d) => d.data() as Product));
        setCatalogLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'products')
    );

    return () => {
      unsubCats();
      unsubProds();
    };
  }, []);

  // Auto-seed catalog once when verified Admin logs in and Firestore catalog is empty
  useEffect(() => {
    if (
      authReady &&
      catalogLoaded &&
      isAdmin &&
      firestoreCategories.length === 0 &&
      firestoreProducts.length === 0 &&
      !autoSeededRef.current
    ) {
      autoSeededRef.current = true;
      seedDefaultCatalog().catch(() => {
        autoSeededRef.current = false;
      });
    }
  }, [authReady, catalogLoaded, isAdmin, firestoreCategories.length, firestoreProducts.length]);

  // 3. Authenticated Customer Listeners (Profile & Own Orders)
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubProfile = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${user.uid}`)
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), where('customerId', '==', user.uid)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as Order);
        list.sort((a, b) => {
          const tA = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          const tB = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
          return tB - tA;
        });
        setUserOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    return () => {
      unsubProfile();
      unsubOrders();
    };
  }, [authReady, user]);

  const catalogPersisted = firestoreCategories.length > 0 && firestoreProducts.length > 0;

  const categories = useMemo<Category[]>(() => {
    if (firestoreCategories.length > 0) return firestoreCategories;
    return SEED_CATEGORIES as Category[];
  }, [firestoreCategories]);

  const products = useMemo<Product[]>(() => {
    if (firestoreProducts.length > 0) return firestoreProducts;
    return SEED_PRODUCTS as Product[];
  }, [firestoreProducts]);

  const persistedProductIds = useMemo(
    () => new Set(firestoreProducts.map((p) => p.id)),
    [firestoreProducts]
  );

  const addToBag = (product: Product, variant: string, quantity: number) => {
    if (product.stock <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.product.id === product.id && item.variant === variant
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(product.stock, next[idx].quantity + quantity),
        };
        return next;
      }
      return [...prev, { product, variant, quantity: Math.min(product.stock, quantity) }];
    });
  };

  const updateCartQty = (productId: string, variant: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId || item.variant !== variant) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...item, quantity: Math.min(item.product.stock, nextQty) };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const removeCartItem = (productId: string, variant: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && item.variant === variant))
    );
  };

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#141413]">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        cartCount={cartCount}
        onOpenBag={() => setBagOpen(true)}
      />

      <main className="flex-1">
        {activeView === 'shop' && (
          <StorefrontView
            categories={categories}
            products={products}
            loading={!catalogLoaded}
            user={user}
            onSelectProduct={setSelectedProduct}
            onQuickAdd={(prod) => addToBag(prod, prod.variants[0] || 'Standard', 1)}
            onNavigateTrack={() => setActiveView('track')}
            onNavigateAccount={() => setActiveView('account')}
          />
        )}

        {activeView === 'track' && (
          <OrderTrackingView
            initialTrackingCode={trackingCodeToView}
            userOrders={userOrders}
          />
        )}

        {activeView === 'account' && (
          <CustomerOrdersView
            user={user}
            profile={profile}
            orders={userOrders}
            onTrackOrder={(code) => {
              setTrackingCodeToView(code);
              setActiveView('track');
            }}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboardView
            user={user}
            isAdmin={isAdmin}
            categories={categories}
            products={products}
            catalogPersisted={catalogPersisted}
          />
        )}
      </main>

      <footer className="border-t border-[#E5E2DC] bg-white mt-16">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-[#141413]">
              COMFORT EMPIRE
            </p>
            <p className="text-xs text-[#78716C]">
              All-in-one lifestyle marketplace for fashion, horology, beauty, and fine objects.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#57534E]">
            <button type="button" onClick={() => setActiveView('shop')} className="hover:text-[#141413]">
              Shop Catalog
            </button>
            <button type="button" onClick={() => setActiveView('track')} className="hover:text-[#141413]">
              Track Order
            </button>
            <button type="button" onClick={() => setActiveView('account')} className="hover:text-[#141413]">
              My Orders
            </button>
            <button type="button" onClick={() => setActiveView('admin')} className="hover:text-[#141413]">
              Admin Studio
            </button>
            <span className="text-[#A8A29E]">© 2026 COMFORT EMPIRE</span>
          </div>
        </div>
      </footer>

      <ProductDetailModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToBag={addToBag}
      />

      <BagCheckoutDrawer
        open={bagOpen}
        onClose={() => setBagOpen(false)}
        cart={cart}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeCartItem}
        onClearCart={() => setCart([])}
        user={user}
        profile={profile}
        persistedProductIds={persistedProductIds}
        onOrderSuccess={(code) => {
          setTrackingCodeToView(code);
          setActiveView('track');
        }}
      />
    </div>
  );
}
