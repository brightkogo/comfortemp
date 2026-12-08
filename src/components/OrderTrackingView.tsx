import React, { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Check, MapPin, Package, Search, Truck, XCircle } from 'lucide-react';
import { db, formatTimestamp } from '../lib/firebase';
import {
  Order,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STEPS,
  OrderTracker,
  TRACKING_REGEX,
} from '../types/commerce';

interface OrderTrackingViewProps {
  initialTrackingCode: string;
  userOrders: Order[];
}

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  initialTrackingCode,
  userOrders,
}) => {
  const [inputCode, setInputCode] = useState(initialTrackingCode);
  const [activeCode, setActiveCode] = useState(initialTrackingCode);
  const [tracker, setTracker] = useState<OrderTracker | null>(null);
  const [loading, setLoading] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (initialTrackingCode) {
      setInputCode(initialTrackingCode);
      setActiveCode(initialTrackingCode);
    }
  }, [initialTrackingCode]);

  useEffect(() => {
    const normalized = activeCode.trim().toUpperCase();
    if (!normalized) {
      setTracker(null);
      setNotFound(false);
      return;
    }
    if (!TRACKING_REGEX.test(normalized)) {
      setTracker(null);
      setNotFound(false);
      setValidationError('Tracking codes follow the format CE-XXXXXX (e.g., CE-8A4K2P).');
      return;
    }

    setValidationError('');
    setLoading(true);
    setNotFound(false);

    const unsub = onSnapshot(
      doc(db, 'orderTrackers', normalized),
      (snap) => {
        setLoading(false);
        if (snap.exists()) {
          setTracker(snap.data() as OrderTracker);
          setNotFound(false);
        } else {
          setTracker(null);
          setNotFound(true);
        }
      },
      (err) => {
        setLoading(false);
        setValidationError(err.message);
      }
    );

    return () => unsub();
  }, [activeCode]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveCode(inputCode.trim().toUpperCase());
  };

  const currentStageIndex = tracker
    ? ORDER_STATUS_STEPS.findIndex((s) => s.key === tracker.status)
    : -1;

  return (
    <section className="max-w-4xl mx-auto px-5 sm:px-8 py-12 space-y-8">
      <div className="space-y-2 border-b border-[#E5E2DC] pb-6">
        <p className="text-xs uppercase tracking-[0.2em] text-[#9A7B4F] font-semibold">
          Real-Time Logistics
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#141413]">
          Live Shipment Tracking
        </h1>
        <p className="text-sm text-[#57534E] max-w-xl">
          Enter your Comfort Empire tracking code to follow fulfillment milestones, carrier dispatch, and delivery arrival in real time.
        </p>
      </div>

      {/* Lookup Form */}
      <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value.toUpperCase())}
            placeholder="Enter Tracking Code (e.g. CE-8A4K2P)"
            className="w-full h-12 pl-10 pr-4 bg-white border border-[#D6D3CD] font-mono text-sm text-[#141413] focus:outline-none focus:border-[#141413]"
          />
        </div>
        <button
          type="submit"
          className="h-12 px-6 bg-[#141413] text-white text-sm font-medium hover:bg-[#292524] transition-colors whitespace-nowrap shrink-0"
        >
          Track Shipment
        </button>
      </form>

      {userOrders.length > 0 && (
        <div className="space-y-2">
          <span className="block text-xs font-medium text-[#78716C]">
            Your Recent Orders
          </span>
          <div className="flex flex-wrap gap-2">
            {userOrders.slice(0, 5).map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => {
                  setInputCode(ord.trackingCode);
                  setActiveCode(ord.trackingCode);
                }}
                className={`px-3 py-1.5 text-xs font-mono border transition-colors whitespace-nowrap shrink-0 ${
                  activeCode === ord.trackingCode
                    ? 'bg-[#141413] text-white border-[#141413]'
                    : 'bg-white text-[#141413] border-[#D6D3CD] hover:border-[#141413]'
                }`}
              >
                {ord.trackingCode} · {ORDER_STATUS_LABELS[ord.status]}
              </button>
            ))}
          </div>
        </div>
      )}

      {validationError && (
        <div className="p-4 bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#B91C1C]">
          {validationError}
        </div>
      )}

      {loading && (
        <div className="bg-white border border-[#E5E2DC] p-8 animate-pulse space-y-4">
          <div className="h-5 w-48 bg-[#F3EFE8]" />
          <div className="h-24 w-full bg-[#FAF9F7]" />
        </div>
      )}

      {!loading && notFound && (
        <div className="bg-white border border-[#E5E2DC] p-8 text-center space-y-2">
          <p className="font-display text-lg text-[#141413]">
            No shipment found for <span className="font-mono">{activeCode}</span>
          </p>
          <p className="text-sm text-[#78716C]">
            Verify the tracking code on your Comfort Empire receipt or check My Orders.
          </p>
        </div>
      )}

      {!loading && tracker && (
        <div className="bg-white border border-[#E5E2DC] divide-y divide-[#E5E2DC]">
          {/* Summary Header */}
          <div className="p-6 sm:p-8 grid grid-cols-2 sm:grid-cols-4 gap-6">
            <div>
              <span className="block text-xs text-[#78716C]">Tracking Code</span>
              <span className="mt-1 block font-mono text-base font-semibold text-[#141413]">
                {tracker.trackingCode}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#78716C]">Current Status</span>
              <span className="mt-1 block text-base font-semibold text-[#141413]">
                {ORDER_STATUS_LABELS[tracker.status]}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#78716C]">Carrier &amp; Pieces</span>
              <span className="mt-1 block text-sm font-medium text-[#141413] tabular-nums">
                {tracker.carrier} · {tracker.itemCount} {tracker.itemCount === 1 ? 'item' : 'items'}
              </span>
            </div>
            <div>
              <span className="block text-xs text-[#78716C]">Destination &amp; ETA</span>
              <span className="mt-1 block text-sm font-medium text-[#141413]">
                {tracker.cityRegion} ({tracker.estimatedDelivery})
              </span>
            </div>
          </div>

          {/* Live Milestone Stepper */}
          <div className="p-6 sm:p-8 space-y-6">
            {tracker.status === 'cancelled' ? (
              <div className="flex items-start gap-3 p-4 bg-[#FEF2F2] border border-[#FECACA]">
                <XCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-[#991B1B]">Order Cancelled</p>
                  <p className="text-xs text-[#7F1D1D] mt-0.5">{tracker.statusNote}</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
                {ORDER_STATUS_STEPS.map((stage, index) => {
                  const completed = index <= currentStageIndex;
                  const isCurrent = index === currentStageIndex;
                  return (
                    <div
                      key={stage.key}
                      className={`p-3.5 border transition-colors ${
                        isCurrent
                          ? 'border-[#141413] bg-[#F3EFE8]'
                          : completed
                          ? 'border-[#D6D3CD] bg-white'
                          : 'border-[#E5E2DC] bg-[#FAF9F7] opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[11px] font-mono text-[#78716C] tabular-nums">
                          0{index + 1}
                        </span>
                        {completed ? (
                          <Check className="w-4 h-4 text-[#16A34A]" />
                        ) : (
                          <Package className="w-4 h-4 text-[#A8A29E]" />
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#141413]">{stage.label}</p>
                      <p className="text-[11px] text-[#78716C] mt-1 leading-snug">
                        {stage.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#E5E2DC] text-xs text-[#57534E]">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#9A7B4F]" />
                <span>{tracker.statusNote || 'Shipment progressing normally.'}</span>
              </div>
              <div className="flex items-center gap-1.5 font-mono text-[#78716C] tabular-nums">
                <MapPin className="w-3.5 h-3.5" />
                <span>Updated {formatTimestamp(tracker.updatedAt)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
