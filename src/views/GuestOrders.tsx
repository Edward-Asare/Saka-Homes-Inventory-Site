import React, { useState, useEffect } from 'react';
import { 
  ShoppingBag, 
  MessageSquare, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink
} from 'lucide-react';
import { InventoryItem, AppUser, UserRole } from '../types';
import { inventoryService, authService } from '../services/dataService';

interface GuestOrdersProps {
  currentUser?: AppUser | null;
  userRole?: UserRole;
  searchQuery?: string;
  onNavigate?: (view: any) => void;
}

interface SavedOrder {
  id: string;
  itemName: string;
  itemCode?: string;
  quantity: number;
  unitOfMeasure: string;
  siteLocation: string;
  priority: 'NORMAL' | 'HIGH' | 'CRITICAL';
  notes?: string;
  sentAt: string;
  managerPhone: string;
}

export default function GuestOrders({ currentUser, userRole, searchQuery = '', onNavigate }: GuestOrdersProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [managerPhoneDisplay, setManagerPhoneDisplay] = useState<string>('');
  const [managerPhoneClean, setManagerPhoneClean] = useState<string>('');

  // Form State
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [customItemName, setCustomItemName] = useState<string>('');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [unitOfMeasure, setUnitOfMeasure] = useState<string>('Units');
  const [siteLocation, setSiteLocation] = useState<string>('Main Construction Site');
  const [priority, setPriority] = useState<'NORMAL' | 'HIGH' | 'CRITICAL'>('NORMAL');
  const [notes, setNotes] = useState<string>('');

  const [copied, setCopied] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const contactConfigured = Boolean(managerPhoneClean);

  // Local Order History
  const [orderHistory, setOrderHistory] = useState<SavedOrder[]>(() => {
    try {
      const stored = localStorage.getItem('saka_guest_orders_history');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const unsubscribe = inventoryService.subscribe((newItems) => {
      setItems(newItems);
      setLoading(false);
    });
    authService.getManagerContact().then((contact) => {
      if (contact) {
        setManagerPhoneDisplay(contact.managerPhoneDisplay);
        setManagerPhoneClean(contact.managerPhoneClean);
      }
    });
    return unsubscribe;
  }, []);

  const selectedItem = items.find(i => i.id === selectedItemId);

  // Update unit of measure when item changes
  const handleItemSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    setSelectedItemId(id);
    if (id === 'CUSTOM') {
      setCustomItemName('');
    } else {
      const item = items.find(i => i.id === id);
      if (item) {
        setCustomItemName(item.itemName);
        setUnitOfMeasure(item.unitOfMeasure || 'Units');
      }
    }
  };

  const getResolvedItemName = () => {
    if (selectedItemId === 'CUSTOM') {
      return customItemName.trim();
    }
    return selectedItem?.itemName || customItemName.trim();
  };

  const generateWhatsAppMessage = () => {
    const itemName = getResolvedItemName() || '[Item Name]';
    const itemCode = selectedItem?.itemCode ? ` (Code: ${selectedItem.itemCode})` : '';
    const requesterName = currentUser?.fullName || currentUser?.username || 'Guest / Site Agent';
    const dateStr = new Date().toLocaleDateString('en-GB', { 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const priorityLabel = priority === 'CRITICAL' 
      ? '🚨 CRITICAL (Emergency)' 
      : priority === 'HIGH' 
      ? '⚠️ HIGH URGENCY' 
      : '✅ STANDARD';

    return `*SAKA HOMES - MATERIAL REQUISITION ORDER*\n` +
      `----------------------------------------\n` +
      `📦 *Material:* ${itemName}${itemCode}\n` +
      `🔢 *Quantity Needed:* ${quantity || 0} ${unitOfMeasure}\n` +
      `📍 *Site Location:* ${siteLocation || 'General Site'}\n` +
      `⚡ *Priority:* ${priorityLabel}\n` +
      `👤 *Requested By:* ${requesterName}\n` +
      `📅 *Date & Time:* ${dateStr}\n` +
      (notes.trim() ? `📝 *Notes/Purpose:* ${notes.trim()}\n` : '') +
      `----------------------------------------\n` +
      `_Dispatched via Saka Homes Inventory Portal_`;
  };

  const handleCopyMessage = () => {
    const text = generateWhatsAppMessage();
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const resolvedName = getResolvedItemName();
    if (!resolvedName) {
      setFormError('Please select or specify the material item name.');
      return;
    }

    const numQty = Number(quantity);
    if (!numQty || numQty <= 0) {
      setFormError('Please enter a valid quantity greater than 0.');
      return;
    }

    if (!managerPhoneClean) {
      setFormError('Manager WhatsApp contact is not configured. Ask an administrator to set MANAGER_WHATSAPP_E164.');
      return;
    }

    const message = generateWhatsAppMessage();
    const whatsappUrl = `https://wa.me/${managerPhoneClean}?text=${encodeURIComponent(message)}`;

    // Save to local order history
    const newOrder: SavedOrder = {
      id: `ORD-${Date.now()}`,
      itemName: resolvedName,
      itemCode: selectedItem?.itemCode,
      quantity: numQty,
      unitOfMeasure: unitOfMeasure || 'Units',
      siteLocation: siteLocation || 'Main Construction Site',
      priority,
      notes: notes.trim(),
      sentAt: new Date().toISOString(),
      managerPhone: managerPhoneDisplay
    };

    const updatedHistory = [newOrder, ...orderHistory.slice(0, 19)];
    setOrderHistory(updatedHistory);
    try {
      localStorage.setItem('saka_guest_orders_history', JSON.stringify(updatedHistory));
    } catch {}

    setSubmitSuccess(true);
    setTimeout(() => setSubmitSuccess(false), 5000);

    // Open WhatsApp in a new tab / mobile app
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const handleResendHistoryOrder = (order: SavedOrder) => {
    if (!managerPhoneClean) {
      setFormError('Manager WhatsApp contact is not configured.');
      return;
    }
    const requesterName = currentUser?.fullName || currentUser?.username || 'Guest / Site Agent';
    const dateStr = new Date().toLocaleDateString('en-GB', { 
      day: '2-digit', 
      month: 'short', 
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const priorityLabel = order.priority === 'CRITICAL' 
      ? '🚨 CRITICAL (Emergency)' 
      : order.priority === 'HIGH' 
      ? '⚠️ HIGH URGENCY' 
      : '✅ STANDARD';

    const message = `*SAKA HOMES - MATERIAL REQUISITION ORDER*\n` +
      `----------------------------------------\n` +
      `📦 *Material:* ${order.itemName}${order.itemCode ? ` (Code: ${order.itemCode})` : ''}\n` +
      `🔢 *Quantity Needed:* ${order.quantity} ${order.unitOfMeasure}\n` +
      `📍 *Site Location:* ${order.siteLocation}\n` +
      `⚡ *Priority:* ${priorityLabel}\n` +
      `👤 *Requested By:* ${requesterName}\n` +
      `📅 *Date & Time:* ${dateStr}\n` +
      (order.notes ? `📝 *Notes/Purpose:* ${order.notes}\n` : '') +
      `----------------------------------------\n` +
      `_Dispatched via Saka Homes Inventory Portal_`;

    const whatsappUrl = `https://wa.me/${managerPhoneClean}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  };

  const handleClearHistory = () => {
    if (confirm('Clear your sent order history?')) {
      setOrderHistory([]);
      localStorage.removeItem('saka_guest_orders_history');
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Page title */}
      <div className="space-y-1">
        <h1 className="text-[28px] leading-tight font-medium text-stone-900">Material orders</h1>
        <p className="text-sm text-stone-500 max-w-xl">Request materials from the warehouse manager. Each order opens as a WhatsApp message you can send.</p>
      </div>

      {/* Main Form: Order Builder */}
      <div className="max-w-4xl mx-auto bg-white rounded-2xl p-7 md:p-8 border border-stone-200/80 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-stone-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-orange-50 text-[#E54818] flex items-center justify-center font-medium">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-heading font-semibold text-stone-900">New material order</h2>
                <p className="text-xs text-stone-500">Fill in the item and quantity to generate the WhatsApp dispatch message</p>
              </div>
            </div>
          </div>

          {formError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-xs font-medium">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p>{formError}</p>
            </div>
          )}

          {submitSuccess && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p>Order sent to WhatsApp</p>
                <p className="text-[11px] font-normal text-emerald-700">Opening WhatsApp to send it to {managerPhoneDisplay}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmitOrder} className="space-y-5">
            {/* Item Selection */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#1F1B16] flex items-center justify-between">
                <span>Select material item</span>
                <span className="text-[11px] font-normal text-stone-400">From catalog or custom</span>
              </label>
              <select
                value={selectedItemId}
                onChange={handleItemSelect}
                className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
              >
                <option value="">Choose from inventory</option>
                {items.map((item) => {
                  const currStock = item.currentStock !== undefined ? item.currentStock : item.reorderQty;
                  return (
                    <option key={item.id} value={item.id}>
                      {item.itemName} ({item.itemCode || 'SKU'}) • Stock: {currStock} {item.unitOfMeasure}
                    </option>
                  );
                })}
                <option value="CUSTOM">Other material (type it in)</option>
              </select>
            </div>

            {/* Custom Item Name (if selected or empty) */}
            {(selectedItemId === 'CUSTOM' || !selectedItemId) && (
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#1F1B16]">
                  Material / item name
                </label>
                <input
                  type="text"
                  required
                  value={customItemName}
                  onChange={(e) => setCustomItemName(e.target.value)}
                  placeholder="e.g. Portland Cement 42.5R, High Tensile Iron Rods 16mm"
                  className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                />
              </div>
            )}

            {/* Quantity and Unit of Measure */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#1F1B16]">
                  Quantity needed *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="e.g. 50"
                  className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[#1F1B16]">
                  Unit of measure
                </label>
                <input
                  type="text"
                  value={unitOfMeasure}
                  onChange={(e) => setUnitOfMeasure(e.target.value)}
                  placeholder="e.g. Bags, Tonnes, Pieces, Trips"
                  className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                />
              </div>
            </div>

            {/* Site Location & Priority */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-[#1F1B16]">
                  Site / delivery location
                </label>
                <input
                  type="text"
                  value={siteLocation}
                  onChange={(e) => setSiteLocation(e.target.value)}
                  placeholder="e.g. Airport Hills Project - Block B"
                  className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-[#1F1B16]">
                  Order urgency
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as any)}
                  className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
                >
                  <option value="NORMAL">Standard delivery</option>
                  <option value="HIGH">High urgency</option>
                  <option value="CRITICAL">Critical, needed today</option>
                </select>
              </div>
            </div>

            {/* Additional Notes */}
            <div className="space-y-2">
              <label className="text-xs font-medium text-[#1F1B16] flex items-center justify-between">
                <span>Additional notes / purpose</span>
                <span className="text-[11px] font-normal text-stone-400">(Optional)</span>
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Needed for concrete slab pouring tomorrow at 8:00 AM. Please confirm dispatch timing."
                rows={3}
                className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors"
              />
            </div>

            {/* Submit Action Button */}
            <div className="pt-3">
              <button
                type="submit"
                disabled={!contactConfigured}
                className="w-full py-4 bg-[#25D366] hover:bg-[#1EBE5D] text-white rounded-2xl font-heading font-semibold text-sm shadow-lg active:scale-[0.99] transition-colors flex items-center justify-center gap-3 group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <MessageSquare className="w-5 h-5 text-white transition-transform" />
                <span>Send Order via WhatsApp to Manager{managerPhoneDisplay ? ` (${managerPhoneDisplay})` : ''}</span>
                <ExternalLink className="w-4 h-4 opacity-80" />
              </button>
            </div>
          </form>
      </div>
    </div>
  );
}
