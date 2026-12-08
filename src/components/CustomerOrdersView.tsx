import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { collection, onSnapshot } from 'firebase/firestore';
import { ChevronDown, ChevronUp, LogOut, PackageCheck, User as UserIcon } from 'lucide-react';
import {
  db,
  formatTimestamp,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutAccount,
} from '../lib/firebase';
import { cancelPlacedOrder, upsertCustomerProfile } from '../lib/storefrontService';
import {
  formatCurrency,
  Order,
  ORDER_STATUS_LABELS,
  OrderItem,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  UserProfile,
} from '../types/commerce';

interface CustomerOrdersViewProps {
  user: User | null;
  profile: UserProfile | null;
  orders: Order[];
  onTrackOrder: (trackingCode: string) => void;
}

export const CustomerOrdersView: React.FC<CustomerOrdersViewProps> = ({
  user,
  profile,
  orders,
  onTrackOrder,
}) => {
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [orderItemsMap, setOrderItemsMap] = useState<Record<string, OrderItem[]>>({});
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setPhone(profile.phone || '');
      setShippingAddress(profile.shippingAddress || '');
      setCity(profile.city || '');
      setCountry(profile.country || '');
    }
  }, [profile]);

  useEffect(() => {
    if (!expandedOrderId || !user) return;
    const path = `orders/${expandedOrderId}/items`;
    const unsub = onSnapshot(
      collection(db, 'orders', expandedOrderId, 'items'),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as OrderItem);
        setOrderItemsMap((prev) => ({ ...prev, [expandedOrderId]: items }));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return () => unsub();
  }, [expandedOrderId, user]);

  if (!user) {
    return (
      <section className="max-w-xl mx-auto px-5 sm:px-8 py-20 text-center space-y-6">
        <div className="w-12 h-12 mx-auto bg-[#F3EFE8] border border-[#E5E2DC] flex items-center justify-center">
          <UserIcon className="w-5 h-5 text-[#9A7B4F]" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold text-[#141413]">
            Your Comfort Empire Account
          </h1>
          <p className="text-sm text-[#57534E]">
            Sign in with Google for instant access to your order history, saved delivery address, and live shipment links.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signInWithGoogle()}
          className="px-7 py-3 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524] transition-colors"
        >
          Sign in with Google
        </button>
      </section>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice('');
    try {
      await upsertCustomerProfile(user, {
        displayName,
        phone,
        shippingAddress,
        city,
        country,
      });
      setEditingProfile(false);
      setProfileNotice('Saved delivery details.');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-5 sm:px-8 py-12 space-y-10">
      {/* Account Summary Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E5E2DC] pb-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-[#9A7B4F] font-semibold">
            Customer Portal · {profile?.tier ? profile.tier.toUpperCase() : 'STANDARD'} Member
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#141413] mt-1">
            {profile?.displayName || user.displayName || 'Valued Guest'}
          </h1>
          <p className="text-xs text-[#78716C] mt-1">{user.email}</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setEditingProfile((prev) => !prev)}
            className="px-4 py-2 text-xs font-medium border border-[#D6D3CD] bg-white text-[#141413] hover:border-[#141413]"
          >
            {editingProfile ? 'Close Address Book' : 'Manage Shipping Profile'}
          </button>
          <button
            type="button"
            onClick={() => void signOutAccount()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-[#E5E2DC] text-[#57534E] hover:text-[#141413]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {profileNotice && (
        <div className="p-3 bg-[#F3EFE8] border border-[#E5E2DC] text-xs text-[#141413]">
          {profileNotice}
        </div>
      )}

      {/* Editable Delivery Profile */}
      {editingProfile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-[#E5E2DC] p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#141413]">Saved Delivery Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs text-[#57534E]">Full Name</span>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D6D3CD]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#57534E]">Phone</span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D6D3CD]"
              />
            </label>
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs text-[#57534E]">Street Address</span>
              <input
                type="text"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D6D3CD]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#57534E]">City</span>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D6D3CD]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[#57534E]">Country</span>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#D6D3CD]"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2.5 bg-[#141413] text-white text-xs font-medium hover:bg-[#292524]"
          >
            {savingProfile ? 'Saving...' : 'Save Delivery Profile'}
          </button>
        </form>
      )}

      {/* Orders List */}
      <div className="space-y-4">
        <h2 className="text-lg font-display font-semibold text-[#141413]">
          Order History ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <div className="bg-white border border-[#E5E2DC] p-10 text-center space-y-2">
            <PackageCheck className="w-6 h-6 text-[#9A7B4F] mx-auto" />
            <p className="text-sm font-medium text-[#141413]">No orders placed yet</p>
            <p className="text-xs text-[#78716C]">
              Items you purchase from COMFORT EMPIRE will appear here with real-time tracking.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const isExpanded = expandedOrderId === order.id;
              const items = orderItemsMap[order.id] || [];
              return (
                <div key={order.id} className="bg-white border border-[#E5E2DC]">
                  <div className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#78716C]">
                        <span className="font-mono font-semibold text-[#141413]">
                          {order.trackingCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(order.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ORDER_STATUS_LABELS[order.status]}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#141413]">
                        {order.primaryItemName}
                      </p>
                      <p className="text-xs text-[#57534E]">
                        {PAYMENT_METHOD_LABELS[order.paymentMethod]} ({PAYMENT_STATUS_LABELS[order.paymentStatus]})
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-base font-semibold text-[#141413] tabular-nums mr-2">
                        {formatCurrency(order.totalAmount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onTrackOrder(order.trackingCode)}
                        className="px-3.5 py-2 text-xs font-medium bg-[#141413] text-white hover:bg-[#292524] whitespace-nowrap shrink-0"
                      >
                        Track Live
                      </button>
                      {order.status === 'placed' && (
                        <button
                          type="button"
                          onClick={() => void cancelPlacedOrder(order)}
                          className="px-3.5 py-2 text-xs font-medium border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] whitespace-nowrap shrink-0"
                        >
                          Cancel Order
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderId((prev) => (prev === order.id ? null : order.id))
                        }
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium border border-[#E5E2DC] text-[#141413] hover:bg-[#FAF9F7]"
                      >
                        <span>Items</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[#E5E2DC] bg-[#FAF9F7] p-5 space-y-3">
                      <p className="text-xs text-[#57534E]">
                        Delivering to: {order.shippingAddress}, {order.city}, {order.country}
                      </p>
                      {items.length === 0 ? (
                        <p className="text-xs text-[#78716C]">Loading line items...</p>
                      ) : (
                        <div className="divide-y divide-[#E5E2DC] bg-white border border-[#E5E2DC]">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                            >
                              <div>
                                <p className="font-medium text-[#141413]">{item.name}</p>
                                <p className="text-[#78716C]">
                                  {item.sku} · {item.variant} · Qty {item.quantity}
                                </p>
                              </div>
                              <span className="font-semibold text-[#141413] tabular-nums">
                                {formatCurrency(item.lineTotal)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
