import React, { useState, useEffect } from 'react';
import { CheckCircle2, ArrowRight, MessageSquare } from 'lucide-react';
import { motion } from 'motion/react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { InventoryItem, UserRole } from '../types';
import { inventoryService } from '../services/dataService';
import { cn, formatLabel } from '../lib/utils';

interface DashboardProps {
  searchQuery: string;
  setActiveView: (view: any) => void;
  userRole?: UserRole;
  onAccessDenied?: (actionName?: string) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

// Chart palette: neutral for stocked items, the brand accent only for items that need attention
const STOCKED = '#D6D3D1';
const ATTENTION = '#E54818';
const AXIS_TICK = { fill: '#78716C', fontSize: 12, fontFamily: '"IBM Plex Mono", ui-monospace, monospace' };

export default function Dashboard({ searchQuery, setActiveView, userRole = 'ADMIN' }: DashboardProps) {
  const isViewer = userRole !== 'ADMIN' && userRole !== 'MANAGER';
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = inventoryService.subscribe((newItems) => {
      setItems(newItems);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const filteredItems = items.filter(item =>
    item.itemName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.itemCode.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const inStock = filteredItems.filter(i => i.status === 'IN STOCK').length;
  const lowStock = filteredItems.filter(i => i.status === 'LOW STOCK').length;
  const outOfStock = filteredItems.filter(i => i.status === 'OUT OF STOCK').length;
  const needsAttention = filteredItems.filter(i => i.status !== 'IN STOCK');

  const stats = [
    { label: 'Materials tracked', value: filteredItems.length, note: 'Across all categories' },
    { label: 'In stock', value: inStock, note: 'Above minimum level' },
    { label: 'Low stock', value: lowStock, note: 'At or below minimum level', tone: lowStock > 0 ? 'warn' : undefined },
    { label: 'Out of stock', value: outOfStock, note: 'None available', tone: outOfStock > 0 ? 'bad' : undefined }
  ];

  // Per category: how many items are stocked vs. at or below their minimum
  type CategoryRow = { name: string; stocked: number; attention: number };
  const categoryData = Object.values<CategoryRow>(
    filteredItems.reduce((acc, item) => {
      const row = acc[item.category] || (acc[item.category] = { name: item.category, stocked: 0, attention: 0 });
      if (item.status === 'IN STOCK') row.stocked += 1;
      else row.attention += 1;
      return acc;
    }, {} as Record<string, CategoryRow>)
  ).sort((a, b) => b.attention - a.attention || (b.stocked + b.attention) - (a.stocked + a.attention));

  const chartHeight = Math.max(240, categoryData.length * 36 + 24);

  const health = [
    { name: 'In stock', value: inStock, color: '#A8A29E' },
    { name: 'Low stock', value: lowStock, color: '#D97706' },
    { name: 'Out of stock', value: outOfStock, color: '#DC2626' }
  ];
  const healthTotal = Math.max(1, filteredItems.length);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-9 w-48 bg-stone-900/[0.05] rounded-lg" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <div key={i} className="h-28 bg-stone-900/[0.04] rounded-xl" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 h-80 bg-stone-900/[0.04] rounded-xl" />
          <div className="h-80 bg-stone-900/[0.04] rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-10">
      {/* Page title */}
      <div className="space-y-1">
        <h1 className="text-[28px] leading-tight font-medium text-stone-900">Dashboard</h1>
        <p className="text-sm text-stone-500">Stock across the central warehouse in Accra</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: EASE, delay: i * 0.05 }}
            className="bg-white p-5 rounded-xl border border-stone-900/[0.08]"
          >
            <p className="text-[13px] text-stone-500 flex items-center gap-2">
              {stat.tone && (
                <span className={cn('w-1.5 h-1.5 rounded-full', stat.tone === 'warn' ? 'bg-amber-600' : 'bg-red-600')} />
              )}
              {stat.label}
            </p>
            <p className="text-[28px] leading-none font-medium text-stone-900 tabular-nums mt-3">{stat.value}</p>
            <p className="text-xs text-stone-500 mt-2">{stat.note}</p>
          </motion.div>
        ))}
      </div>

      {/* Main chart + health list */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 bg-white p-6 rounded-xl border border-stone-900/[0.08]">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="space-y-1">
              <h2 className="text-base font-medium text-stone-900">Stock by category</h2>
              <p className="text-[13px] text-stone-500">Items per category, and how many are at or below their minimum level</p>
            </div>
            <button
              onClick={() => setActiveView('categories')}
              className="shrink-0 inline-flex items-center gap-1 h-8 -my-1.5 px-2 -mx-2 rounded-md text-[13px] text-stone-600 hover:text-stone-900 hover:bg-stone-900/[0.04] transition-colors"
            >
              <span>Categories</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>

          <div className="flex items-center gap-4 mb-4 text-xs text-stone-500">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: STOCKED }} />Stocked</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: ATTENTION }} />At or below minimum</span>
          </div>

          {categoryData.length === 0 ? (
            <p className="py-16 text-center text-sm text-stone-500">No materials match this search</p>
          ) : (
            <div className="w-full" style={{ height: chartHeight }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }} barSize={16}>
                  <CartesianGrid horizontal={false} stroke="#F0EEEC" />
                  <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={AXIS_TICK} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={140}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#57534E', fontSize: 13, fontFamily: 'Inter, sans-serif' }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(28,25,23,0.03)' }}
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      color: '#1C1917',
                      borderRadius: 8,
                      border: '1px solid rgba(28,25,23,0.08)',
                      boxShadow: '0 8px 24px rgba(0,0,0,0.06)',
                      padding: '8px 12px',
                      fontSize: 12,
                      fontFamily: 'Inter, sans-serif'
                    }}
                    labelStyle={{ color: '#1C1917', fontWeight: 500, marginBottom: 4 }}
                    formatter={(value: number, key: string) => [value, key === 'attention' ? 'At or below minimum' : 'Stocked']}
                  />
                  <Bar dataKey="attention" stackId="s" fill={ATTENTION} radius={[2, 0, 0, 2]} isAnimationActive={false} />
                  <Bar dataKey="stocked" stackId="s" fill={STOCKED} radius={[0, 2, 2, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="bg-white p-6 rounded-xl border border-stone-900/[0.08] flex flex-col">
          <div className="space-y-1 mb-6">
            <h2 className="text-base font-medium text-stone-900">Stock health</h2>
            <p className="text-[13px] text-stone-500">Share of {filteredItems.length} materials by status</p>
          </div>
          <div className="space-y-4">
            {health.map((row) => (
              <div key={row.name} className="space-y-1.5">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="text-stone-700">{row.name}</span>
                  <span className="font-mono text-xs text-stone-500 tabular-nums">
                    {row.value} · {Math.round((row.value / healthTotal) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-stone-900/[0.05] overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(row.value / healthTotal) * 100}%`, backgroundColor: row.color }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Items that need attention */}
      <section className="bg-white rounded-xl border border-stone-900/[0.08] overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-900/[0.06] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-medium text-stone-900">Needs attention</h2>
            <p className="text-[13px] text-stone-500">Materials at or below their minimum level</p>
          </div>
          <button
            onClick={() => setActiveView('inventory')}
            className="h-8 px-3 rounded-lg border border-stone-900/[0.10] bg-white text-[13px] text-stone-700 hover:bg-stone-50 transition-colors shrink-0"
          >
            Open inventory
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-900/[0.06] text-xs text-stone-500">
                <th className="px-6 py-3 font-normal">Material</th>
                <th className="px-6 py-3 font-normal">Category</th>
                <th className="px-6 py-3 font-normal">Stock vs minimum</th>
                <th className="px-6 py-3 font-normal">Supplier</th>
                <th className="px-6 py-3 font-normal">Status</th>
                <th className="px-6 py-3 font-normal text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-900/[0.05] text-[13px]">
              {needsAttention.slice(0, 5).map((item) => {
                const currStock = item.currentStock !== undefined ? item.currentStock : item.reorderQty;
                const pct = Math.min(100, Math.round((currStock / Math.max(1, item.minStockLevel * 2)) * 100));
                const isLow = item.status === 'LOW STOCK';

                return (
                  <tr key={item.id} className="hover:bg-stone-50/70 transition-colors">
                    <td className="px-6 py-3">
                      <p className="text-stone-900">{item.itemName}</p>
                      <span className="inline-block mt-1 font-mono text-[11px] leading-4 text-stone-500 border border-stone-900/[0.12] rounded px-1">{item.itemCode}</span>
                    </td>
                    <td className="px-6 py-3 text-stone-600">{item.category}</td>
                    <td className="px-6 py-3 w-48">
                      <div className="space-y-1.5">
                        <div className="flex justify-between font-mono text-xs tabular-nums">
                          <span className="text-stone-800">{currStock} {item.unitOfMeasure}</span>
                          <span className="text-stone-500">min {item.minStockLevel}</span>
                        </div>
                        <div className="w-full bg-stone-900/[0.05] h-1.5 rounded-full overflow-hidden">
                          <div
                            className={cn('h-full rounded-full', isLow ? 'bg-amber-600' : 'bg-red-600')}
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-3 text-stone-600">{item.supplier || 'Not set'}</td>
                    <td className="px-6 py-3">
                      <span className="inline-flex items-center gap-1.5 text-stone-700">
                        <span className={cn('w-1.5 h-1.5 rounded-full', isLow ? 'bg-amber-600' : 'bg-red-600')} />
                        {formatLabel(item.status)}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right">
                      {isViewer ? (
                        <button
                          onClick={() => setActiveView('orders')}
                          className="h-8 px-3 rounded-lg border border-stone-900/[0.10] bg-white hover:bg-stone-50 text-stone-700 text-[13px] transition-colors inline-flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-stone-500" strokeWidth={1.5} />
                          <span>Order on WhatsApp</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => setActiveView('purchase-orders')}
                          className="h-8 px-3 rounded-lg border border-stone-900/[0.10] bg-white hover:bg-stone-50 text-stone-700 text-[13px] transition-colors"
                        >
                          Create PO
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}

              {needsAttention.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center">
                    <CheckCircle2 className="w-5 h-5 text-stone-400 mx-auto mb-2" strokeWidth={1.5} />
                    <p className="text-sm text-stone-700">Every material is above its minimum level</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
