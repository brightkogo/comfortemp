import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Boxes,
  FileDown,
  FolderPlus,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Package,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  formatTimestamp,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutAccount,
} from '../lib/firebase';
import {
  adminUpdateCustomer,
  deleteCategoryDoc,
  deleteProductDoc,
  grantAdminAccess,
  revokeAdminAccess,
  saveCategory,
  saveProduct,
  seedDefaultCatalog,
  updateOrderAndTracker,
} from '../lib/storefrontService';
import {
  AdminRecord,
  Category,
  CustomerTier,
  formatCurrency,
  Order,
  ORDER_STATUS_LABELS,
  OrderItem,
  OrderStatus,
  PAYMENT_STATUS_LABELS,
  PaymentStatus,
  Product,
  ProductStatus,
  UserProfile,
} from '../types/commerce';
import { ProductVisual } from './ProductVisual';
import { optimizeGalleryImage } from '../lib/imageUpload';
import { downloadInventoryPdf } from '../lib/inventoryPdf';

type AdminTab = 'overview' | 'inventory' | 'categories' | 'orders' | 'customers' | 'admins';

const STUDIO_IMAGE_PRESETS = [
  { label: 'Luxury Watch (Studio)', url: '/src/assets/images/prod_luxury_watch_1796128632662.jpg', visualKey: 'watch' },
  { label: 'Silk Dress (Editorial)', url: '/src/assets/images/prod_silk_dress_1796128633272.jpg', visualKey: 'dress' },
  { label: 'Facial Cream Jar (Travertine)', url: '/src/assets/images/prod_facial_cream_1796128633280.jpg', visualKey: 'cream' },
  { label: 'Leather Tote Bag (Espresso)', url: '/src/assets/images/prod_leather_bag_1796128632656.jpg', visualKey: 'bag' },
  { label: 'Perfume & 18k Gold Hoops', url: '/src/assets/images/prod_perfume_jewelry_1796128633494.jpg', visualKey: 'perfume' },
  { label: 'Footwear Vector Illustration', url: '', visualKey: 'footwear' },
  { label: 'Hair Accessory Vector Illustration', url: '', visualKey: 'hair' },
];

interface AdminDashboardViewProps {
  user: User | null;
  isAdmin: boolean;
  categories: Category[];
  products: Product[];
  catalogPersisted: boolean;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  user,
  isAdmin,
  categories,
  products,
  catalogPersisted,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<UserProfile[]>([]);
  const [adminRecords, setAdminRecords] = useState<AdminRecord[]>([]);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    provider: string;
    recipientCount: number;
  } | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Filters
  const [productSearch, setProductSearch] = useState('');
  const [productCatFilter, setProductCatFilter] = useState('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [customerSearch, setCustomerSearch] = useState('');

  // Product Modal State
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pSku, setPSku] = useState('');
  const [pCategoryId, setPCategoryId] = useState('');
  const [pBrand, setPBrand] = useState('Comfort Empire');
  const [pPrice, setPPrice] = useState('120');
  const [pCompareAt, setPCompareAt] = useState('0');
  const [pStock, setPStock] = useState('25');
  const [pDescription, setPDescription] = useState('');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pVisualKey, setPVisualKey] = useState('footwear');
  const [pVariantsText, setPVariantsText] = useState('Standard');
  const [pFeatured, setPFeatured] = useState(true);
  const [pStatus, setPStatus] = useState<ProductStatus>('active');
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadNote, setImageUploadNote] = useState('');
  const [imageUploadError, setImageUploadError] = useState('');

  // Category Modal State
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [cName, setCName] = useState('');
  const [cDescription, setCDescription] = useState('');
  const [cOrder, setCOrder] = useState('1');
  const [cActive, setCActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  // Order Fulfillment Inspector State
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [selectedOrderItems, setSelectedOrderItems] = useState<OrderItem[]>([]);
  const [oStatus, setOStatus] = useState<OrderStatus>('placed');
  const [oPaymentStatus, setOPaymentStatus] = useState<PaymentStatus>('paid');
  const [oCarrier, setOCarrier] = useState('');
  const [oEta, setOEta] = useState('');
  const [oNote, setONote] = useState('');
  const [savingOrder, setSavingOrder] = useState(false);

  // Customer CRM Edit State
  const [editingCustomer, setEditingCustomer] = useState<UserProfile | null>(null);
  const [custTier, setCustTier] = useState<CustomerTier>('standard');
  const [custNotes, setCustNotes] = useState('');
  const [savingCustomer, setSavingCustomer] = useState(false);

  const [actionMessage, setActionMessage] = useState('');

  // Subscribe to all orders & customers when admin is verified
  useEffect(() => {
    if (!isAdmin) return;
    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
      (snap) => {
        setOrders(snap.docs.map((d) => d.data() as Order));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubUsers = onSnapshot(
      query(collection(db, 'users'), orderBy('createdAt', 'desc')),
      (snap) => {
        setCustomers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    const unsubAdmins = onSnapshot(
      collection(db, 'admins'),
      (snap) => {
        setAdminRecords(snap.docs.map((d) => d.data() as AdminRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'admins')
    );

    return () => {
      unsubOrders();
      unsubUsers();
      unsubAdmins();
    };
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/orders/notify-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data.configured === 'boolean') {
          setEmailStatus(data as { configured: boolean; provider: string; recipientCount: number });
        }
      })
      .catch(() => {
        // ignore status check error
      });
  }, [isAdmin]);

  // Subscribe to selected order line items
  useEffect(() => {
    if (!isAdmin || !selectedOrder) {
      setSelectedOrderItems([]);
      return;
    }
    const unsub = onSnapshot(
      collection(db, 'orders', selectedOrder.id, 'items'),
      (snap) => setSelectedOrderItems(snap.docs.map((d) => d.data() as OrderItem)),
      (err) => handleFirestoreError(err, OperationType.LIST, `orders/${selectedOrder.id}/items`)
    );
    return () => unsub();
  }, [isAdmin, selectedOrder]);

  const metrics = useMemo(() => {
    const grossRevenue = orders
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);
    const activeOrders = orders.filter(
      (o) => o.status !== 'delivered' && o.status !== 'cancelled'
    ).length;
    const lowStock = products.filter((p) => p.stock <= 5).length;
    return {
      grossRevenue,
      activeOrders,
      totalProducts: products.length,
      totalCustomers: customers.length,
      lowStock,
    };
  }, [orders, products, customers]);

  const customerOrderStats = useMemo(() => {
    const map: Record<string, { count: number; spend: number }> = {};
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      if (!map[o.customerId]) map[o.customerId] = { count: 0, spend: 0 };
      map[o.customerId].count += 1;
      map[o.customerId].spend += Number(o.totalAmount || 0);
    }
    return map;
  }, [orders]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productCatFilter !== 'all' && p.categoryId !== productCatFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
      );
    });
  }, [products, productSearch, productCatFilter]);

  const filteredOrders = useMemo(() => {
    if (orderStatusFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderStatusFilter);
  }, [orders, orderStatusFilter]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  if (!user || !isAdmin) {
    return (
      <section className="max-w-lg mx-auto px-5 py-20 text-center space-y-6">
        <div className="w-12 h-12 mx-auto bg-[#F3EFE8] border border-[#E5E2DC] flex items-center justify-center">
          <Lock className="w-5 h-5 text-[#9A7B4F]" />
        </div>
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-[0.2em] text-[#9A7B4F] font-semibold">
            Comfort Empire Operations
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#141413]">
            Admin Studio Access
          </h1>
          <p className="text-sm text-[#57534E]">
            {user
              ? `Signed in as ${user.email}. Executive inventory, order fulfillment, and customer CRM tools require an authorized store administrator account (${BOOTSTRAPPED_ADMIN_EMAIL}).`
              : 'Sign in with your authorized store administrator Google account to manage inventory, categories, orders, and customers.'}
          </p>
        </div>
        <div className="flex justify-center gap-3">
          {!user ? (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-6 py-3 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524]"
            >
              Sign in as Store Admin
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signOutAccount()}
              className="px-6 py-3 border border-[#D6D3CD] bg-white text-sm font-medium text-[#141413] hover:border-[#141413]"
            >
              Switch Google Account
            </button>
          )}
        </div>
      </section>
    );
  }

  const showNotice = (msg: string) => {
    setActionMessage(msg);
    window.setTimeout(() => setActionMessage(''), 3500);
  };

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedDefaultCatalog();
      showNotice('COMFORT EMPIRE catalog initialized in Firestore.');
    } finally {
      setSeeding(false);
    }
  };

  const openNewProductModal = () => {
    setEditingProduct(null);
    setPName('');
    setPSku(`CE-${Math.floor(1000 + Math.random() * 9000)}`);
    setPCategoryId(categories[0]?.id || '');
    setPBrand('Comfort Empire');
    setPPrice('145');
    setPCompareAt('0');
    setPStock('20');
    setPDescription('');
    setPImageUrl(STUDIO_IMAGE_PRESETS[0].url);
    setPVisualKey('watch');
    setPVariantsText('Standard');
    setPFeatured(true);
    setPStatus('active');
    setImageUploadNote('');
    setImageUploadError('');
    setProductModalOpen(true);
  };

  const openEditProductModal = (prod: Product) => {
    setEditingProduct(prod);
    setPName(prod.name);
    setPSku(prod.sku);
    setPCategoryId(prod.categoryId);
    setPBrand(prod.brand);
    setPPrice(String(prod.price));
    setPCompareAt(String(prod.compareAtPrice || 0));
    setPStock(String(prod.stock));
    setPDescription(prod.description);
    setPImageUrl(prod.imageUrl);
    setPVisualKey(prod.visualKey || 'footwear');
    setPVariantsText(prod.variants.join(', '));
    setImageUploadNote('');
    setImageUploadError('');
    setPFeatured(prod.featured);
    setPStatus(prod.status);
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const cat = categories.find((c) => c.id === pCategoryId);
    if (!cat) return;

    setSavingProduct(true);
    try {
      await saveProduct(
        {
          id: editingProduct?.id || '',
          sku: pSku,
          name: pName,
          categoryId: cat.id,
          categoryName: cat.name,
          brand: pBrand,
          price: Number(pPrice) || 1,
          compareAtPrice: Number(pCompareAt) || 0,
          stock: Number(pStock) || 0,
          description: pDescription || `${pName} curated by COMFORT EMPIRE.`,
          imageUrl: pImageUrl,
          visualKey: pVisualKey,
          variants: pVariantsText
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
          featured: pFeatured,
          status: pStatus,
        },
        !editingProduct
      );
      setProductModalOpen(false);
      showNotice(editingProduct ? 'Product updated.' : 'New product published to storefront.');
    } finally {
      setSavingProduct(false);
    }
  };

  const openNewCatModal = () => {
    setEditingCat(null);
    setCName('');
    setCDescription('');
    setCOrder(String(categories.length + 1));
    setCActive(true);
    setCatModalOpen(true);
  };

  const openEditCatModal = (cat: Category) => {
    setEditingCat(cat);
    setCName(cat.name);
    setCDescription(cat.description);
    setCOrder(String(cat.displayOrder));
    setCActive(cat.isActive);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      await saveCategory(
        {
          id: editingCat?.id,
          name: cName,
          description: cDescription,
          displayOrder: Number(cOrder) || 0,
          isActive: cActive,
        },
        !editingCat
      );
      setCatModalOpen(false);
      showNotice(editingCat ? 'Category updated.' : 'New category created.');
    } finally {
      setSavingCat(false);
    }
  };

  const openOrderInspector = (ord: Order) => {
    setSelectedOrder(ord);
    setOStatus(ord.status);
    setOPaymentStatus(ord.paymentStatus);
    setOCarrier(ord.carrier);
    setOEta(ord.estimatedDelivery);
    setONote(ord.statusNote);
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSavingOrder(true);
    try {
      await updateOrderAndTracker(selectedOrder, {
        status: oStatus,
        paymentStatus: oPaymentStatus,
        carrier: oCarrier,
        statusNote: oNote,
        estimatedDelivery: oEta,
      });
      setSelectedOrder(null);
      showNotice(`Order ${selectedOrder.trackingCode} & live tracker updated.`);
    } finally {
      setSavingOrder(false);
    }
  };

  const openCustomerEditor = (cust: UserProfile) => {
    setEditingCustomer(cust);
    setCustTier(cust.tier);
    setCustNotes(cust.notes || '');
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    setSavingCustomer(true);
    try {
      await adminUpdateCustomer(editingCustomer.uid, {
        tier: custTier,
        notes: custNotes,
      });
      setEditingCustomer(null);
      showNotice(`Updated profile for ${editingCustomer.displayName}.`);
    } finally {
      setSavingCustomer(false);
    }
  };

  const sidebarItems: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'inventory', label: 'Inventory & Products', icon: Package },
    { id: 'categories', label: 'Categories', icon: Boxes },
    { id: 'orders', label: 'Orders & Dispatch', icon: ShoppingBag },
    { id: 'customers', label: 'Customer CRM', icon: Users },
    { id: 'admins', label: 'Team & Admins', icon: ShieldCheck },
  ];

  return (
    <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-8">
      <div className="border border-[#E5E2DC] bg-white grid grid-cols-1 lg:grid-cols-12 min-h-[700px]">
        {/* Left Sidebar (240px equivalent) */}
        <aside className="lg:col-span-3 xl:col-span-2 border-b lg:border-b-0 lg:border-r border-[#E5E2DC] bg-[#FAF9F7] p-5 flex flex-col justify-between gap-6">
          <div className="space-y-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#9A7B4F] font-semibold">
                Executive Console
              </p>
              <p className="text-sm font-semibold text-[#141413] mt-1 truncate">
                {user.displayName || 'Store Owner'}
              </p>
            </div>

            <nav className="space-y-1">
              {sidebarItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'bg-[#141413] text-white'
                        : 'text-[#57534E] hover:bg-white hover:text-[#141413]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 pt-4 border-t border-[#E5E2DC]">
            {!catalogPersisted && (
              <button
                type="button"
                disabled={seeding}
                onClick={handleSeedCatalog}
                className="w-full py-2 px-3 bg-[#9A7B4F] text-white text-xs font-medium hover:bg-[#82663E] transition-colors"
              >
                {seeding ? 'Initializing...' : 'Publish Default Catalog'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOutAccount()}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 border border-[#E5E2DC] bg-white text-xs text-[#57534E] hover:text-[#141413]"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <div className="lg:col-span-9 xl:col-span-10 flex flex-col">
          {/* Top Breadcrumb Bar */}
          <div className="px-6 py-4 border-b border-[#E5E2DC] flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[#78716C] flex items-center gap-2">
              <span>Admin Studio</span>
              <span>/</span>
              <span className="font-semibold text-[#141413]">
                {sidebarItems.find((i) => i.id === activeTab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-3">
              {actionMessage && (
                <span className="text-xs font-medium text-[#16A34A]">{actionMessage}</span>
              )}
              {activeTab === 'inventory' && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={products.length === 0}
                    onClick={() => {
                      downloadInventoryPdf(products, 'All Inventory & Products');
                      showNotice('Downloaded complete inventory PDF.');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#D6D3CD] bg-white text-[#141413] text-xs font-medium hover:border-[#141413] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Download All PDF</span>
                  </button>
                  {(productSearch.trim() !== '' || productCatFilter !== 'all') && (
                    <button
                      type="button"
                      disabled={filteredProducts.length === 0}
                      onClick={() => {
                        const catLabel =
                          productCatFilter === 'all'
                            ? 'Search Results'
                            : categories.find((c) => c.id === productCatFilter)?.name || 'Filtered';
                        downloadInventoryPdf(filteredProducts, catLabel);
                        showNotice('Downloaded filtered inventory PDF.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#D6D3CD] bg-[#FAF9F7] text-[#141413] text-xs font-medium hover:border-[#141413] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      <span>Filtered PDF ({filteredProducts.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewProductModal}
                    disabled={!catalogPersisted}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#292524] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Product</span>
                  </button>
                </div>
              )}
              {activeTab === 'categories' && (
                <button
                  type="button"
                  onClick={openNewCatModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#141413] text-white text-xs font-medium hover:bg-[#292524] whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  <span>Add Category</span>
                </button>
              )}
            </div>
          </div>

          {/* Tab Body */}
          <div className="p-6 space-y-8 flex-1 overflow-x-auto">
            {!catalogPersisted && (
              <div className="p-4 bg-[#F3EFE8] border border-[#E5E2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[#141413]">
                  <p className="font-semibold">Cloud Catalog Ready to Initialize</p>
                  <p className="text-[#57534E] mt-0.5">
                    Publish the 8 default categories and 10 curated products to Firestore so you can edit or add new items live.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedCatalog}
                  className="px-4 py-2 bg-[#141413] text-white text-xs font-medium whitespace-nowrap shrink-0"
                >
                  {seeding ? 'Publishing...' : 'Publish Default Catalog'}
                </button>
              </div>
            )}

            {/* OVERVIEW TAB */}
            {activeTab === 'overview' && (
              <div className="space-y-8">
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 border border-[#E5E2DC] divide-y sm:divide-y-0 sm:divide-x divide-[#E5E2DC]">
                  <div className="p-5 space-y-1">
                    <span className="text-xs text-[#78716C]">Gross Sales</span>
                    <p className="text-2xl font-semibold text-[#141413] tabular-nums">
                      {formatCurrency(metrics.grossRevenue)}
                    </p>
                  </div>
                  <div className="p-5 space-y-1">
                    <span className="text-xs text-[#78716C]">Active Orders</span>
                    <p className="text-2xl font-semibold text-[#141413] tabular-nums">
                      {metrics.activeOrders}
                    </p>
                  </div>
                  <div className="p-5 space-y-1">
                    <span className="text-xs text-[#78716C]">Catalog SKUs</span>
                    <p className="text-2xl font-semibold text-[#141413] tabular-nums">
                      {metrics.totalProducts}
                    </p>
                  </div>
                  <div className="p-5 space-y-1">
                    <span className="text-xs text-[#78716C]">Customers</span>
                    <p className="text-2xl font-semibold text-[#141413] tabular-nums">
                      {metrics.totalCustomers}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  {/* Recent Orders Queue */}
                  <div className="border border-[#E5E2DC]">
                    <div className="px-5 py-3.5 border-b border-[#E5E2DC] flex items-center justify-between bg-[#FAF9F7]">
                      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#141413]">
                        Recent Orders
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="text-xs text-[#9A7B4F] hover:underline"
                      >
                        View All
                      </button>
                    </div>
                    {orders.length === 0 ? (
                      <div className="p-6 text-xs text-[#78716C]">No orders received yet.</div>
                    ) : (
                      <div className="divide-y divide-[#E5E2DC]">
                        {orders.slice(0, 5).map((ord) => (
                          <div
                            key={ord.id}
                            className="px-5 py-3 flex items-center justify-between gap-4 text-xs hover:bg-[#FAF9F7]"
                          >
                            <div className="min-w-0">
                              <p className="font-mono font-semibold text-[#141413]">
                                {ord.trackingCode} · {ORDER_STATUS_LABELS[ord.status]}
                              </p>
                              <p className="text-[#78716C] truncate">
                                {ord.customerName} — {ord.primaryItemName}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTab('orders');
                                openOrderInspector(ord);
                              }}
                              className="px-3 py-1.5 border border-[#D6D3CD] bg-white text-[#141413] hover:border-[#141413] shrink-0"
                            >
                              Manage
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Low Stock Watch */}
                  <div className="border border-[#E5E2DC]">
                    <div className="px-5 py-3.5 border-b border-[#E5E2DC] flex items-center justify-between bg-[#FAF9F7]">
                      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#141413]">
                        Inventory Attention ({metrics.lowStock})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('inventory')}
                        className="text-xs text-[#9A7B4F] hover:underline"
                      >
                        Manage Stock
                      </button>
                    </div>
                    <div className="divide-y divide-[#E5E2DC]">
                      {products
                        .slice()
                        .sort((a, b) => a.stock - b.stock)
                        .slice(0, 5)
                        .map((prod) => (
                          <div
                            key={prod.id}
                            className="px-5 py-3 flex items-center justify-between gap-4 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-[#141413] truncate">{prod.name}</p>
                              <p className="text-[#78716C]">
                                {prod.sku} · {prod.categoryName}
                              </p>
                            </div>
                            <span
                              className={`font-mono font-semibold tabular-nums shrink-0 ${
                                prod.stock <= 5 ? 'text-[#D97706]' : 'text-[#141413]'
                              }`}
                            >
                              {prod.stock} units
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* INVENTORY TAB */}
            {activeTab === 'inventory' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Filter inventory by name, SKU, or brand..."
                      className="w-full h-10 pl-9 pr-3 border border-[#D6D3CD] text-xs"
                    />
                  </div>
                  <select
                    value={productCatFilter}
                    onChange={(e) => setProductCatFilter(e.target.value)}
                    className="h-10 px-3 border border-[#D6D3CD] text-xs bg-white"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="border border-[#E5E2DC] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E2DC] bg-[#FAF9F7] text-[#78716C]">
                        <th className="py-3 px-4 font-medium">Product</th>
                        <th className="py-3 px-4 font-medium">SKU</th>
                        <th className="py-3 px-4 font-medium">Category</th>
                        <th className="py-3 px-4 font-medium text-right">Price</th>
                        <th className="py-3 px-4 font-medium text-right">Stock</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E2DC]">
                      {filteredProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-[#F3EFE8] border border-[#E5E2DC] shrink-0 overflow-hidden">
                                <ProductVisual
                                  imageUrl={prod.imageUrl}
                                  visualKey={prod.visualKey}
                                  name={prod.name}
                                  categoryName={prod.categoryName}
                                />
                              </div>
                              <div>
                                <p className="font-semibold text-[#141413]">{prod.name}</p>
                                <p className="text-[#78716C]">{prod.brand}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[#57534E]">{prod.sku}</td>
                          <td className="py-3 px-4 text-[#57534E]">{prod.categoryName}</td>
                          <td className="py-3 px-4 text-right font-semibold tabular-nums">
                            {formatCurrency(prod.price)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            <span className={prod.stock <= 5 ? 'text-[#D97706] font-semibold' : ''}>
                              {prod.stock}
                            </span>
                          </td>
                          <td className="py-3 px-4 capitalize text-[#57534E]">{prod.status}</td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!catalogPersisted}
                                onClick={() => openEditProductModal(prod)}
                                className="p-1.5 border border-[#E5E2DC] bg-white text-[#141413] hover:border-[#141413] disabled:opacity-40"
                                aria-label={`Edit ${prod.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={!catalogPersisted}
                                onClick={() => void deleteProductDoc(prod.id)}
                                className="p-1.5 border border-[#E5E2DC] bg-white text-[#DC2626] hover:border-[#DC2626] disabled:opacity-40"
                                aria-label={`Delete ${prod.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* CATEGORIES TAB */}
            {activeTab === 'categories' && (
              <div className="border border-[#E5E2DC] overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E2DC] bg-[#FAF9F7] text-[#78716C]">
                      <th className="py-3 px-4 font-medium">Order</th>
                      <th className="py-3 px-4 font-medium">Category Name</th>
                      <th className="py-3 px-4 font-medium">Description</th>
                      <th className="py-3 px-4 font-medium">Visibility</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E2DC]">
                    {categories
                      .slice()
                      .sort((a, b) => a.displayOrder - b.displayOrder)
                      .map((cat) => (
                        <tr key={cat.id} className="hover:bg-[#FAF9F7]">
                          <td className="py-3 px-4 font-mono tabular-nums">{cat.displayOrder}</td>
                          <td className="py-3 px-4 font-semibold text-[#141413]">{cat.name}</td>
                          <td className="py-3 px-4 text-[#57534E] max-w-md">{cat.description}</td>
                          <td className="py-3 px-4">
                            {cat.isActive ? (
                              <span className="text-[#16A34A] font-medium">Active</span>
                            ) : (
                              <span className="text-[#78716C]">Hidden</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={!catalogPersisted}
                                onClick={() => openEditCatModal(cat)}
                                className="p-1.5 border border-[#E5E2DC] bg-white hover:border-[#141413] disabled:opacity-40"
                                aria-label={`Edit ${cat.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={!catalogPersisted}
                                onClick={() => void deleteCategoryDoc(cat.id)}
                                className="p-1.5 border border-[#E5E2DC] bg-white text-[#DC2626] hover:border-[#DC2626] disabled:opacity-40"
                                aria-label={`Delete ${cat.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* ORDERS & DISPATCH TAB */}
            {activeTab === 'orders' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      'all',
                      'placed',
                      'confirmed',
                      'packed',
                      'shipped',
                      'out_for_delivery',
                      'delivered',
                      'cancelled',
                    ] as const
                  ).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium border whitespace-nowrap shrink-0 ${
                        orderStatusFilter === st
                          ? 'bg-[#141413] text-white border-[#141413]'
                          : 'bg-white text-[#57534E] border-[#E5E2DC] hover:border-[#141413]'
                      }`}
                    >
                      {st === 'all' ? 'All Orders' : ORDER_STATUS_LABELS[st]}
                    </button>
                  ))}
                </div>

                {filteredOrders.length === 0 ? (
                  <div className="border border-[#E5E2DC] p-10 text-center text-xs text-[#78716C]">
                    No orders match this status filter yet.
                  </div>
                ) : (
                  <div className="border border-[#E5E2DC] overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E2DC] bg-[#FAF9F7] text-[#78716C]">
                          <th className="py-3 px-4 font-medium">Tracking</th>
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Items</th>
                          <th className="py-3 px-4 font-medium">Payment</th>
                          <th className="py-3 px-4 font-medium">Stage</th>
                          <th className="py-3 px-4 font-medium text-right">Total</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E2DC]">
                        {filteredOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-[#FAF9F7]">
                            <td className="py-3 px-4 font-mono font-semibold text-[#141413]">
                              {ord.trackingCode}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-medium text-[#141413]">{ord.customerName}</p>
                              <p className="text-[#78716C]">
                                {ord.city}, {ord.country}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-[#57534E] max-w-[200px] truncate">
                              {ord.primaryItemName}
                            </td>
                            <td className="py-3 px-4 text-[#57534E]">
                              {PAYMENT_STATUS_LABELS[ord.paymentStatus]}
                            </td>
                            <td className="py-3 px-4 font-medium text-[#141413]">
                              {ORDER_STATUS_LABELS[ord.status]}
                            </td>
                            <td className="py-3 px-4 text-right font-semibold tabular-nums">
                              {formatCurrency(ord.totalAmount)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <a
                                  href={`mailto:${encodeURIComponent(
                                    [BOOTSTRAPPED_ADMIN_EMAIL, ...adminRecords.map((a) => a.email)].join(',')
                                  )}?subject=${encodeURIComponent(
                                    `COMFORT EMPIRE Order ${ord.trackingCode} — ${formatCurrency(ord.totalAmount)}`
                                  )}&body=${encodeURIComponent(
                                    `Tracking Code: ${ord.trackingCode}\nCustomer: ${ord.customerName} (${ord.customerEmail})\nPhone: ${ord.customerPhone}\nDestination: ${ord.shippingAddress}, ${ord.city}, ${ord.country}\nItems: ${ord.primaryItemName}\nPayment: ${ord.paymentSummary}\nTotal: ${formatCurrency(ord.totalAmount)}`
                                  )}`}
                                  title="Send order email summary"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#D6D3CD] bg-white text-[#141413] hover:border-[#141413] whitespace-nowrap shrink-0"
                                >
                                  <Mail className="w-3.5 h-3.5" />
                                  <span>Email</span>
                                </a>
                                <button
                                  type="button"
                                  onClick={() => openOrderInspector(ord)}
                                  className="px-3 py-1.5 bg-[#141413] text-white hover:bg-[#292524] whitespace-nowrap shrink-0"
                                >
                                  Update Dispatch
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* CUSTOMERS CRM TAB */}
            {activeTab === 'customers' && (
              <div className="space-y-4">
                <div className="relative max-w-sm">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customers by name, email, city..."
                    className="w-full h-10 pl-9 pr-3 border border-[#D6D3CD] text-xs"
                  />
                </div>

                {filteredCustomers.length === 0 ? (
                  <div className="border border-[#E5E2DC] p-10 text-center text-xs text-[#78716C]">
                    Customer profiles appear automatically as shoppers sign in or place orders.
                  </div>
                ) : (
                  <div className="border border-[#E5E2DC] overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#E5E2DC] bg-[#FAF9F7] text-[#78716C]">
                          <th className="py-3 px-4 font-medium">Customer</th>
                          <th className="py-3 px-4 font-medium">Location</th>
                          <th className="py-3 px-4 font-medium">Tier</th>
                          <th className="py-3 px-4 font-medium text-right">Orders</th>
                          <th className="py-3 px-4 font-medium text-right">Lifetime Spend</th>
                          <th className="py-3 px-4 font-medium">Notes</th>
                          <th className="py-3 px-4 font-medium text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E5E2DC]">
                        {filteredCustomers.map((cust) => {
                          const stats = customerOrderStats[cust.uid] || { count: 0, spend: 0 };
                          return (
                            <tr key={cust.uid} className="hover:bg-[#FAF9F7]">
                              <td className="py-3 px-4">
                                <p className="font-semibold text-[#141413]">{cust.displayName}</p>
                                <p className="text-[#78716C]">{cust.email}</p>
                              </td>
                              <td className="py-3 px-4 text-[#57534E]">
                                {cust.city ? `${cust.city}, ${cust.country}` : 'Not provided'}
                              </td>
                              <td className="py-3 px-4 uppercase font-mono text-[#9A7B4F] font-semibold">
                                {cust.tier}
                              </td>
                              <td className="py-3 px-4 text-right tabular-nums">{stats.count}</td>
                              <td className="py-3 px-4 text-right font-semibold tabular-nums">
                                {formatCurrency(stats.spend)}
                              </td>
                              <td className="py-3 px-4 text-[#57534E] max-w-[180px] truncate">
                                {cust.notes || '—'}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => openCustomerEditor(cust)}
                                  className="px-3 py-1.5 border border-[#D6D3CD] bg-white hover:border-[#141413]"
                                >
                                  Manage
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TEAM & ADMINS TAB */}
            {activeTab === 'admins' && (
              <div className="space-y-6">
                {/* Automated Order Email Status */}
                <div className="p-5 bg-white border border-[#E5E2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-[#9A7B4F]" />
                      <p className="font-semibold text-[#141413]">
                        Automated Order Email Notifications
                      </p>
                    </div>
                    <p className="text-[#57534E]">
                      {emailStatus?.configured
                        ? `Active via ${emailStatus.provider} (${emailStatus.recipientCount} admin recipient${
                            emailStatus.recipientCount === 1 ? '' : 's'
                          } notified on every placed order).`
                        : 'Configure RESEND_API_KEY and ADMIN_NOTIFY_EMAILS in your app Secrets to send automatic emails whenever a customer places an order.'}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1.5 font-mono font-semibold shrink-0 border ${
                      emailStatus?.configured
                        ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                        : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                    }`}
                  >
                    {emailStatus?.configured ? 'EMAILS ACTIVE' : 'SECRET NEEDED'}
                  </span>
                </div>

                <div className="p-5 bg-[#FAF9F7] border border-[#E5E2DC] space-y-2 text-xs">
                  <p className="font-semibold text-[#141413]">How to Add Another Store Admin</p>
                  <p className="text-[#57534E] leading-relaxed">
                    1. Ask your teammate to visit COMFORT EMPIRE and sign in once with their Google account (via My Orders or Checkout).
                    <br />
                    2. Select their account below and click <span className="font-semibold text-[#141413]">Make Admin</span>, or enter their Firebase UID and email directly.
                  </p>
                </div>

                {/* Current Admins */}
                <div className="border border-[#E5E2DC]">
                  <div className="px-5 py-3.5 border-b border-[#E5E2DC] bg-[#FAF9F7]">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#141413]">
                      Authorized Administrators
                    </h2>
                  </div>
                  <div className="divide-y divide-[#E5E2DC] text-xs">
                    <div className="px-5 py-3.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-[#141413]">{BOOTSTRAPPED_ADMIN_EMAIL}</p>
                        <p className="text-[#78716C]">Primary Store Owner (Permanent)</p>
                      </div>
                      <span className="font-mono text-[#9A7B4F] font-semibold">OWNER</span>
                    </div>
                    {adminRecords.map((adm) => (
                      <div
                        key={adm.uid}
                        className="px-5 py-3.5 flex items-center justify-between gap-4"
                      >
                        <div>
                          <p className="font-semibold text-[#141413]">{adm.email}</p>
                          <p className="font-mono text-[#78716C]">UID: {adm.uid}</p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await revokeAdminAccess(adm.uid);
                            showNotice(`Revoked admin access for ${adm.email}.`);
                          }}
                          className="px-3 py-1.5 border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] shrink-0"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 1-Click Promote from Signed-In Accounts */}
                <div className="border border-[#E5E2DC]">
                  <div className="px-5 py-3.5 border-b border-[#E5E2DC] bg-[#FAF9F7]">
                    <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#141413]">
                      Promote a Signed-In Account
                    </h2>
                  </div>
                  {customers.filter(
                    (c) =>
                      c.email !== BOOTSTRAPPED_ADMIN_EMAIL &&
                      !adminRecords.some((a) => a.uid === c.uid)
                  ).length === 0 ? (
                    <div className="p-5 text-xs text-[#78716C]">
                      No other signed-in user accounts found yet. Once someone signs in with Google, they will appear here for one-click promotion.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#E5E2DC] text-xs">
                      {customers
                        .filter(
                          (c) =>
                            c.email !== BOOTSTRAPPED_ADMIN_EMAIL &&
                            !adminRecords.some((a) => a.uid === c.uid)
                        )
                        .map((cust) => (
                          <div
                            key={cust.uid}
                            className="px-5 py-3 flex items-center justify-between gap-4"
                          >
                            <div>
                              <p className="font-semibold text-[#141413]">{cust.displayName}</p>
                              <p className="text-[#78716C]">{cust.email}</p>
                            </div>
                            <button
                              type="button"
                              disabled={savingAdmin}
                              onClick={async () => {
                                setSavingAdmin(true);
                                try {
                                  await grantAdminAccess(cust.uid, cust.email);
                                  showNotice(`Granted admin access to ${cust.email}.`);
                                } finally {
                                  setSavingAdmin(false);
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#141413] text-white hover:bg-[#292524] shrink-0"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Make Admin</span>
                            </button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Manual UID Entry */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newAdminUid.trim() || !newAdminEmail.trim()) return;
                    setSavingAdmin(true);
                    try {
                      await grantAdminAccess(newAdminUid, newAdminEmail);
                      showNotice(`Granted admin access to ${newAdminEmail.trim()}.`);
                      setNewAdminUid('');
                      setNewAdminEmail('');
                    } finally {
                      setSavingAdmin(false);
                    }
                  }}
                  className="border border-[#E5E2DC] p-5 space-y-4 text-xs"
                >
                  <h2 className="font-semibold uppercase tracking-[0.14em] text-[#141413]">
                    Or Add by Firebase UID &amp; Email
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="font-medium">Firebase User UID</span>
                      <input
                        type="text"
                        required
                        value={newAdminUid}
                        onChange={(e) => setNewAdminUid(e.target.value)}
                        placeholder="e.g. a8t8O4jm5xf26lmrgswBxHJgKpj2"
                        className="w-full px-3 py-2 border border-[#D6D3CD] font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-medium">Google Account Email</span>
                      <input
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="teammate@gmail.com"
                        className="w-full px-3 py-2 border border-[#D6D3CD]"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={savingAdmin}
                    className="px-5 py-2 bg-[#141413] text-white font-medium hover:bg-[#292524]"
                  >
                    {savingAdmin ? 'Granting Access...' : 'Add Admin'}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Product Add/Edit Modal */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white border border-[#E5E2DC] max-w-2xl w-full p-6 space-y-5 my-auto">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
              <h2 className="font-display text-xl font-semibold text-[#141413]">
                {editingProduct ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button type="button" onClick={() => setProductModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="font-medium">Product Name</span>
                  <input
                    type="text"
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">SKU</span>
                  <input
                    type="text"
                    required
                    value={pSku}
                    onChange={(e) => setPSku(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Category</span>
                  <select
                    value={pCategoryId}
                    onChange={(e) => setPCategoryId(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Brand / Line</span>
                  <input
                    type="text"
                    required
                    value={pBrand}
                    onChange={(e) => setPBrand(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Price (USD)</span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={pPrice}
                    onChange={(e) => setPPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Stock Quantity</span>
                  <input
                    type="number"
                    min="0"
                    required
                    value={pStock}
                    onChange={(e) => setPStock(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] font-mono"
                  />
                </label>
              </div>

              <div className="space-y-2.5">
                <span className="block font-medium">Product Photo (Gallery Upload, Studio Preset, or URL)</span>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start p-3.5 border border-[#E5E2DC] bg-[#FAF9F7]">
                  <div className="sm:col-span-4 aspect-[4/3] bg-[#F3EFE8] border border-[#E5E2DC] overflow-hidden">
                    <ProductVisual
                      imageUrl={pImageUrl}
                      visualKey={pVisualKey}
                      name={pName || 'Product Preview'}
                      categoryName={
                        categories.find((c) => c.id === pCategoryId)?.name || 'Preview'
                      }
                    />
                  </div>

                  <div className="sm:col-span-8 space-y-3">
                    <label
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={async (e) => {
                        e.preventDefault();
                        const file = e.dataTransfer.files?.[0];
                        if (!file) return;
                        setImageUploadError('');
                        setImageUploadNote('');
                        setUploadingImage(true);
                        try {
                          const { dataUrl, approxKb } = await optimizeGalleryImage(file);
                          setPImageUrl(dataUrl);
                          setImageUploadNote(`Gallery photo ready (${approxKb} KB)`);
                        } catch (err) {
                          setImageUploadError(
                            err instanceof Error ? err.message : 'Unable to process image.'
                          );
                        } finally {
                          setUploadingImage(false);
                        }
                      }}
                      className="flex items-center justify-center gap-2 px-4 py-3 border border-dashed border-[#9A7B4F] bg-white hover:bg-[#F3EFE8]/60 cursor-pointer transition-colors text-[#141413]"
                    >
                      <Upload className="w-4 h-4 text-[#9A7B4F]" />
                      <span className="font-medium">
                        {uploadingImage ? 'Optimizing gallery photo...' : 'Choose Image from Device Gallery'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={uploadingImage}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setImageUploadError('');
                          setImageUploadNote('');
                          setUploadingImage(true);
                          try {
                            const { dataUrl, approxKb } = await optimizeGalleryImage(file);
                            setPImageUrl(dataUrl);
                            setImageUploadNote(`Gallery photo ready (${approxKb} KB)`);
                          } catch (err) {
                            setImageUploadError(
                              err instanceof Error ? err.message : 'Unable to process image.'
                            );
                          } finally {
                            setUploadingImage(false);
                          }
                        }}
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        aria-label="Studio Image Preset"
                        value={
                          STUDIO_IMAGE_PRESETS.find((pr) => pr.url === pImageUrl && pr.visualKey === pVisualKey)
                            ? `${pVisualKey}::${pImageUrl}`
                            : 'custom'
                        }
                        onChange={(e) => {
                          if (e.target.value === 'custom') return;
                          const [vk, ...rest] = e.target.value.split('::');
                          setPVisualKey(vk);
                          setPImageUrl(rest.join('::'));
                          setImageUploadError('');
                          setImageUploadNote('');
                        }}
                        className="px-3 py-2 border border-[#D6D3CD] bg-white"
                      >
                        {STUDIO_IMAGE_PRESETS.map((pr) => (
                          <option key={pr.label} value={`${pr.visualKey}::${pr.url}`}>
                            {pr.label}
                          </option>
                        ))}
                        <option value="custom">Gallery Upload / Custom URL</option>
                      </select>

                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={pImageUrl.startsWith('data:image/') ? '' : pImageUrl}
                          onChange={(e) => {
                            setPImageUrl(e.target.value);
                            setImageUploadError('');
                            setImageUploadNote('');
                          }}
                          placeholder={
                            pImageUrl.startsWith('data:image/')
                              ? 'Gallery image attached'
                              : 'Or paste https:// image URL'
                          }
                          className="flex-1 min-w-0 px-3 py-2 border border-[#D6D3CD] bg-white"
                        />
                        {pImageUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setPImageUrl('');
                              setImageUploadNote('');
                              setImageUploadError('');
                            }}
                            title="Clear image"
                            className="px-2.5 py-2 border border-[#D6D3CD] bg-white text-[#57534E] hover:text-[#DC2626]"
                          >
                            <ImagePlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {imageUploadNote && (
                      <p className="text-[11px] text-[#16A34A] font-medium">{imageUploadNote}</p>
                    )}
                    {imageUploadError && (
                      <p className="text-[11px] text-[#DC2626] font-medium">{imageUploadError}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="font-medium">Variants (comma-separated)</span>
                  <input
                    type="text"
                    value={pVariantsText}
                    onChange={(e) => setPVariantsText(e.target.value)}
                    placeholder="S, M, L or 50ml, 100ml"
                    className="w-full px-3 py-2 border border-[#D6D3CD]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium">Listing Status</span>
                  <select
                    value={pStatus}
                    onChange={(e) => setPStatus(e.target.value as ProductStatus)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="draft">Draft</option>
                    <option value="archived">Archived</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium">Description</span>
                <textarea
                  rows={3}
                  required
                  value={pDescription}
                  onChange={(e) => setPDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D6D3CD]"
                />
              </label>

              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={pFeatured}
                  onChange={(e) => setPFeatured(e.target.checked)}
                />
                <span>Feature at top of storefront</span>
              </label>

              <div className="flex justify-end gap-3 pt-4 border-t border-[#E5E2DC]">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 border border-[#D6D3CD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="px-5 py-2 bg-[#141413] text-white font-medium"
                >
                  {savingProduct ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {catModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white border border-[#E5E2DC] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-xl font-semibold">
                {editingCat ? 'Edit Category' : 'New Department Category'}
              </h2>
              <button type="button" onClick={() => setCatModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              <label className="block space-y-1">
                <span className="font-medium">Category Name</span>
                <input
                  type="text"
                  required
                  value={cName}
                  onChange={(e) => setCName(e.target.value)}
                  placeholder="e.g. Sunglasses & Eyewear"
                  className="w-full px-3 py-2 border border-[#D6D3CD]"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Description</span>
                <textarea
                  rows={2}
                  value={cDescription}
                  onChange={(e) => setCDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D6D3CD]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3 items-center">
                <label className="block space-y-1">
                  <span className="font-medium">Display Order</span>
                  <input
                    type="number"
                    min="0"
                    value={cOrder}
                    onChange={(e) => setCOrder(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] font-mono"
                  />
                </label>
                <label className="inline-flex items-center gap-2 pt-5">
                  <input
                    type="checkbox"
                    checked={cActive}
                    onChange={(e) => setCActive(e.target.checked)}
                  />
                  <span>Active on storefront</span>
                </label>
              </div>
              <div className="flex justify-end gap-3 pt-3 border-t border-[#E5E2DC]">
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  className="px-4 py-2 border border-[#D6D3CD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="px-5 py-2 bg-[#141413] text-white font-medium"
                >
                  {savingCat ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Dispatch Inspector Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="bg-white border border-[#E5E2DC] max-w-2xl w-full p-6 space-y-5 my-auto">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-4">
              <div>
                <p className="font-mono text-xs text-[#9A7B4F] font-semibold">
                  {selectedOrder.trackingCode}
                </p>
                <h2 className="font-display text-xl font-semibold text-[#141413]">
                  Order Fulfillment &amp; Live Tracking
                </h2>
              </div>
              <button type="button" onClick={() => setSelectedOrder(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-[#FAF9F7] border border-[#E5E2DC] text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-[#141413]">{selectedOrder.customerName}</p>
                <p className="text-[#57534E]">{selectedOrder.customerEmail}</p>
                <p className="text-[#57534E]">{selectedOrder.customerPhone}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold text-[#141413]">Destination &amp; Payment</p>
                <p className="text-[#57534E]">
                  {selectedOrder.shippingAddress}, {selectedOrder.city}, {selectedOrder.country}
                </p>
                <p className="text-[#57534E]">
                  {selectedOrder.paymentSummary} · {formatCurrency(selectedOrder.totalAmount)}
                </p>
              </div>
            </div>

            <div className="border border-[#E5E2DC] divide-y divide-[#E5E2DC] text-xs">
              {selectedOrderItems.map((item) => (
                <div key={item.id} className="px-4 py-2.5 flex justify-between">
                  <span>
                    {item.name} ({item.variant}) × {item.quantity}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {formatCurrency(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>

            <form onSubmit={handleUpdateOrder} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1">
                  <span className="font-medium">Fulfillment Milestone</span>
                  <select
                    value={oStatus}
                    onChange={(e) => setOStatus(e.target.value as OrderStatus)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] bg-white"
                  >
                    <option value="placed">Order Placed</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="packed">Packed &amp; QC</option>
                    <option value="shipped">Shipped / In Transit</option>
                    <option value="out_for_delivery">Out for Delivery</option>
                    <option value="delivered">Delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-medium">Payment Status</span>
                  <select
                    value={oPaymentStatus}
                    onChange={(e) => setOPaymentStatus(e.target.value as PaymentStatus)}
                    className="w-full px-3 py-2 border border-[#D6D3CD] bg-white"
                  >
                    <option value="paid">Paid</option>
                    <option value="pending_verification">Awaiting Verification</option>
                    <option value="cod_pending">Collect on Delivery</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-medium">Courier / Carrier</span>
                  <input
                    type="text"
                    value={oCarrier}
                    onChange={(e) => setOCarrier(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-medium">Estimated Delivery</span>
                  <input
                    type="text"
                    value={oEta}
                    onChange={(e) => setOEta(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D6D3CD]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium">Live Customer Tracking Note</span>
                <input
                  type="text"
                  value={oNote}
                  onChange={(e) => setONote(e.target.value)}
                  placeholder="Dispatched from regional fulfillment hub..."
                  className="w-full px-3 py-2 border border-[#D6D3CD]"
                />
              </label>

              <div className="flex items-center justify-between pt-3 border-t border-[#E5E2DC]">
                <span className="text-[#78716C]">
                  Created {formatTimestamp(selectedOrder.createdAt)}
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="px-4 py-2 border border-[#D6D3CD]"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={savingOrder}
                    className="px-5 py-2 bg-[#141413] text-white font-medium"
                  >
                    {savingOrder ? 'Syncing Tracker...' : 'Publish Status Update'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer CRM Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white border border-[#E5E2DC] max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5E2DC] pb-3">
              <h2 className="font-display text-xl font-semibold">
                {editingCustomer.displayName}
              </h2>
              <button type="button" onClick={() => setEditingCustomer(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCustomer} className="space-y-4 text-xs">
              <p className="text-[#57534E]">{editingCustomer.email}</p>
              <label className="block space-y-1">
                <span className="font-medium">Customer Tier</span>
                <select
                  value={custTier}
                  onChange={(e) => setCustTier(e.target.value as CustomerTier)}
                  className="w-full px-3 py-2 border border-[#D6D3CD] bg-white"
                >
                  <option value="standard">Standard</option>
                  <option value="vip">VIP</option>
                  <option value="wholesale">Wholesale</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-medium">Internal CRM Notes</span>
                <textarea
                  rows={3}
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D6D3CD]"
                />
              </label>
              <div className="flex justify-end gap-3 pt-3 border-t border-[#E5E2DC]">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 border border-[#D6D3CD]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCustomer}
                  className="px-5 py-2 bg-[#141413] text-white font-medium"
                >
                  {savingCustomer ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
