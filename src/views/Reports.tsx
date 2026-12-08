import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Download, 
  Calendar as CalendarIcon, 
  BarChart2, 
  FileSpreadsheet,
  ArrowUpRight,
  TrendingUp,
  PieChart as PieChartIcon,
  Send,
  Building2,
  Filter,
  ShoppingCart,
  ArrowLeftRight,
  RefreshCw,
  X,
  CheckCircle2,
  User
} from 'lucide-react';
import { motion } from 'motion/react';
import { InventoryItem, StockMovement, PurchaseOrder, AppUser } from '../types';
import { inventoryService, stockMovementService, poService } from '../services/dataService';
import { formatCurrency, formatNumber, cn, formatLabel } from '../lib/utils';
import { exportReportPDF } from '../lib/pdfExport';
import { format, subDays, startOfWeek, startOfMonth, startOfQuarter, endOfDay, isWithinInterval, parseISO } from 'date-fns';
import SakaHomesLogo from '../components/SakaHomesLogo';

type DatePreset = 'ALL' | 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'THIS_QUARTER' | 'CUSTOM';
type ReportScope = 'ALL' | 'MOVEMENTS' | 'PURCHASE_ORDERS' | 'CATEGORY_SUMMARY';

interface ReportsProps {
  searchQuery?: string;
  currentUser?: AppUser;
}

export default function Reports({ searchQuery = '', currentUser }: ReportsProps) {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);

  // Date Filtering State
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [reportScope, setReportScope] = useState<ReportScope>('ALL');

  useEffect(() => {
    const unsubItems = inventoryService.subscribe((newItems) => {
      setItems(newItems);
      setLoading(false);
    });
    const unsubMovements = stockMovementService.subscribe((data) => {
      setMovements(data);
    });
    const unsubPOs = poService.subscribe((data) => {
      setPos(data);
    });

    return () => {
      unsubItems();
      unsubMovements();
      unsubPOs();
    };
  }, []);

  // Handle preset selection
  const handlePresetChange = (preset: DatePreset) => {
    setDatePreset(preset);
    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');

    if (preset === 'ALL') {
      setStartDate('');
      setEndDate('');
    } else if (preset === 'TODAY') {
      setStartDate(todayStr);
      setEndDate(todayStr);
    } else if (preset === 'THIS_WEEK') {
      const weekStart = startOfWeek(today, { weekStartsOn: 1 });
      setStartDate(format(weekStart, 'yyyy-MM-dd'));
      setEndDate(todayStr);
    } else if (preset === 'THIS_MONTH') {
      const monthStart = startOfMonth(today);
      setStartDate(format(monthStart, 'yyyy-MM-dd'));
      setEndDate(todayStr);
    } else if (preset === 'THIS_QUARTER') {
      const qStart = startOfQuarter(today);
      setStartDate(format(qStart, 'yyyy-MM-dd'));
      setEndDate(todayStr);
    }
  };

  // Filter movements by date range
  const filteredMovements = movements.filter((m) => {
    if (!m.date) return true;
    if (startDate && m.date < startDate) return false;
    if (endDate && m.date > endDate) return false;
    return true;
  });

  // Filter Purchase Orders by date range
  const filteredPOs = pos.filter((po) => {
    const poDate = po.orderDate || '';
    if (!poDate) return true;
    if (startDate && poDate < startDate) return false;
    if (endDate && poDate > endDate) return false;
    return true;
  });

  const categories: string[] = Array.from(new Set(items.map(i => String(i.category))));
  
  const reportData = categories.map((cat: string) => {
    const catItems = items.filter(i => i.category === cat);
    return {
      category: cat,
      totalItems: catItems.length,
      outOfStock: catItems.filter(i => i.status === 'OUT OF STOCK').length,
      lowStock: catItems.filter(i => i.status === 'LOW STOCK').length,
      inStock: catItems.filter(i => i.status === 'IN STOCK').length,
      totalValue: catItems.reduce((acc, i) => acc + (i.unitCost * (i.currentStock !== undefined ? i.currentStock : i.reorderQty)), 0)
    };
  });

  const totals = reportData.reduce((acc, curr) => ({
    totalItems: acc.totalItems + curr.totalItems,
    outOfStock: acc.outOfStock + curr.outOfStock,
    lowStock: acc.lowStock + curr.lowStock,
    inStock: acc.inStock + curr.inStock,
    totalValue: acc.totalValue + curr.totalValue
  }), { totalItems: 0, outOfStock: 0, lowStock: 0, inStock: 0, totalValue: 0 });

  const totalIssuedQtyInPeriod = filteredMovements
    .filter(m => m.movementType === 'ISSUED_OUT')
    .reduce((acc, m) => acc + m.quantity, 0);

  const totalRestockedQtyInPeriod = filteredMovements
    .filter(m => m.movementType === 'RESTOCKED')
    .reduce((acc, m) => acc + m.quantity, 0);

  const totalProcurementSpendInPeriod = filteredPOs
    .reduce((acc, po) => acc + (po.totalCost || 0), 0);

  const getDateLabel = () => {
    if (!startDate && !endDate) return 'All Historical Data';
    if (startDate === endDate && startDate) return `Date: ${startDate}`;
    if (startDate && endDate) return `Period: ${startDate} to ${endDate}`;
    if (startDate) return `From: ${startDate}`;
    if (endDate) return `Up to: ${endDate}`;
    return 'All Time';
  };

  const handleDownloadPDF = () => {
    exportReportPDF({
      reportData,
      totals,
      movements: filteredMovements,
      pos: filteredPOs,
      reportScope,
      dateLabel: getDateLabel()
    });
  };

  const handlePrintPage = () => {
    window.print();
  };

  const handleExportExcel = () => {
    const dateRangeLabel = getDateLabel();
    let csvContent = `SAKA HOMES INVENTORY & LOGISTICS REPORT (${dateRangeLabel})\n`;
    csvContent += `Generated On: ${new Date().toLocaleString()}\n\n`;

    if (reportScope === 'ALL' || reportScope === 'CATEGORY_SUMMARY') {
      csvContent += "=== CATEGORY INVENTORY SUMMARY ===\n";
      csvContent += "Category,Total Items,Out of Stock,Low Stock,In Stock,Total Valuation (GHS)\n";
      reportData.forEach(r => {
        csvContent += `"${r.category}",${r.totalItems},${r.outOfStock},${r.lowStock},${r.inStock},${r.totalValue}\n`;
      });
      csvContent += `Grand Total,${totals.totalItems},${totals.outOfStock},${totals.lowStock},${totals.inStock},${totals.totalValue}\n\n`;
    }

    if (reportScope === 'ALL' || reportScope === 'MOVEMENTS') {
      csvContent += `=== STOCK MOVEMENTS & ISSUED ITEMS LOG (${filteredMovements.length} records) ===\n`;
      csvContent += "Ref Code,Date,Type,Item Code,Item Name,Category,Qty,Recipient / Site,Issued By (User Account),Logged By (User Account),Notes\n";
      filteredMovements.forEach(m => {
        csvContent += `"${m.movementCode}","${m.date}","${m.movementType}","${m.itemCode}","${m.itemName}","${m.category}",${m.quantity},"${m.recipient}","${m.issuedBy}","${m.createdBy || 'system'}","${m.notes || ''}"\n`;
      });
      csvContent += `Total Issued Units in Period,${totalIssuedQtyInPeriod}\n\n`;
    }

    if (reportScope === 'ALL' || reportScope === 'PURCHASE_ORDERS') {
      csvContent += `=== PURCHASE ORDERS & PROCUREMENT LOG (${filteredPOs.length} records) ===\n`;
      csvContent += "PO Number,Order Date,Expected Date,Item Code,Item Name,Supplier,Qty Ordered,Unit Cost (GHS),Total Cost (GHS),Issued By (User Account),Status,Notes\n";
      filteredPOs.forEach(po => {
        csvContent += `"${po.poNumber}","${po.orderDate}","${po.expectedDate}","${po.itemCode}","${po.itemName}","${po.supplier}",${po.qtyOrdered},${po.unitCost},${po.totalCost},"${po.createdBy || 'admin'}","${po.status}","${po.notes || ''}"\n`;
      });
      csvContent += `Total Procurement Spend in Period,${totalProcurementSpendInPeriod}\n\n`;
    }

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `saka-homes-report-${datePreset.toLowerCase()}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  return (
    <div className="space-y-8 print:p-0">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 print:hidden">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-white rounded-2xl border border-stone-200/80 shadow-xs hidden sm:block">
            <SakaHomesLogo size="md" showSubtitle />
          </div>
          <div>
            <h1 className="text-[28px] leading-tight font-medium text-stone-900">Reports</h1>
            <p className="text-stone-500 text-xs sm:text-sm">Generate, filter, and export customized stock summaries by date range.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button 
            onClick={handleExportExcel}
            className="flex items-center gap-2 px-3 py-2 border border-stone-200 bg-white rounded-xl text-xs font-medium text-[#1F1B16] hover:bg-[#FAF8F5] transition-colors shadow-2xs"
            title="Export CSV spreadsheet"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#E54818]" />
            <span>Export CSV</span>
          </button>
          <button 
            onClick={handleDownloadPDF}
            className="flex items-center gap-2 px-3 py-2 border border-stone-200 bg-stone-50/60 rounded-xl text-xs font-medium text-[#1F1B16] hover:bg-stone-100/60 transition-colors shadow-2xs"
            title="Download formatted PDF document with tables"
          >
            <Download className="w-4 h-4 text-[#2B1A70]" />
            <span>Export PDF report</span>
          </button>
          <button 
            onClick={handlePrintPage}
            className="flex items-center gap-2 px-3 py-2 bg-[#1F1B16] text-white rounded-xl text-xs font-medium shadow hover:bg-stone-950 transition-colors"
            title="Print report page directly"
          >
            <FileText className="w-4 h-4 text-amber-300" />
            <span>Print page</span>
          </button>
        </div>
      </div>

      {/* Date Filter & Scope Selection Panel */}
      <div className="bg-white p-6 rounded-2xl border-2 border-[#E7E5E4] shadow-sm space-y-6 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#E7E5E4] pb-5">
          <div className="flex items-center gap-2 text-sm font-medium text-[#292524]">
            <Filter className="w-4 h-4 text-stone-600" />
            <span>Report filter & date scope</span>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-2">
            {(['ALL', 'TODAY', 'THIS_WEEK', 'THIS_MONTH', 'THIS_QUARTER', 'CUSTOM'] as DatePreset[]).map((preset) => (
              <button
                key={preset}
                onClick={() => handlePresetChange(preset)}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-medium transition-colors",
                  datePreset === preset
                    ? "bg-stone-900 text-white"
                    : "bg-[#F5F5F4] text-[#6F675C] hover:bg-[#E7E5E4] hover:text-[#292524]"
                )}
              >
                {preset === 'ALL' ? 'All Time' :
                 preset === 'TODAY' ? 'Today' :
                 preset === 'THIS_WEEK' ? 'This Week' :
                 preset === 'THIS_MONTH' ? 'This Month' :
                 preset === 'THIS_QUARTER' ? 'This Quarter' : 'Custom Dates'}
              </button>
            ))}
          </div>
        </div>

        {/* Custom Date Pickers & Scope Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#6F675C] flex items-center gap-1">
              <CalendarIcon className="w-3.5 h-3.5 text-stone-600" />
              From date
            </label>
            <input 
              type="date" 
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setDatePreset('CUSTOM');
              }}
              className="w-full px-4 py-2.5 bg-[#F5F5F4] rounded-xl outline-none focus:ring-2 focus:ring-stone-400 border-2 border-transparent focus:bg-white text-xs font-medium text-[#292524] transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#6F675C] flex items-center gap-1">
              <CalendarIcon className="w-3.5 h-3.5 text-stone-600" />
              To date
            </label>
            <input 
              type="date" 
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setDatePreset('CUSTOM');
              }}
              className="w-full px-4 py-2.5 bg-[#F5F5F4] rounded-xl outline-none focus:ring-2 focus:ring-stone-400 border-2 border-transparent focus:bg-white text-xs font-medium text-[#292524] transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#6F675C]">
              Report view scope
            </label>
            <select
              value={reportScope}
              onChange={(e) => setReportScope(e.target.value as ReportScope)}
              className="w-full px-4 py-2.5 bg-[#F5F5F4] rounded-xl outline-none focus:ring-2 focus:ring-stone-400 border-2 border-transparent focus:bg-white text-xs font-medium text-[#292524] transition-colors"
            >
              <option value="ALL">All report sections</option>
              <option value="MOVEMENTS">Stock movements & issuances only</option>
              <option value="PURCHASE_ORDERS">Purchase orders & procurement only</option>
              <option value="CATEGORY_SUMMARY">Category inventory summary only</option>
            </select>
          </div>

          <div>
            {(startDate || endDate || datePreset !== 'ALL' || reportScope !== 'ALL') ? (
              <button
                onClick={() => {
                  handlePresetChange('ALL');
                  setReportScope('ALL');
                }}
                className="w-full px-4 py-2.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl text-xs font-medium hover:bg-rose-100 transition-colors flex items-center justify-center gap-1"
              >
                <X className="w-4 h-4" /> Reset filters
              </button>
            ) : (
              <div className="px-4 py-2.5 bg-stone-50 text-stone-700 rounded-xl text-xs font-medium text-center border border-stone-100">
                Active: {getDateLabel()}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Printable Report Header */}
      <div className="hidden print:block border-b-2 border-stone-800 pb-4 mb-6">
        <h1 className="text-2xl font-semibold text-stone-900">Saka Homes Limited · Materials and inventory report</h1>
        <p className="text-sm font-semibold text-stone-600 mt-1">Date Scope: {getDateLabel()} | Generated: {new Date().toLocaleString()}</p>
      </div>

      {/* Filtered Dynamic Summary Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white p-6 rounded-2xl border-2 border-[#E7E5E4] shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-stone-50 rounded-2xl flex items-center justify-center text-stone-600">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#A8A29E]">Total valuation</p>
              <p className="text-xl font-semibold text-[#292524]">{formatCurrency(totals.totalValue)}</p>
            </div>
          </div>
          <p className="text-[11px] text-[#6F675C]">Current inventory value in stock</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border-2 border-[#E7E5E4] shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#A8A29E]">Issued out (period)</p>
              <p className="text-xl font-semibold text-[#292524]">{formatNumber(totalIssuedQtyInPeriod)} units</p>
            </div>
          </div>
          <p className="text-[11px] text-[#6F675C]">{filteredMovements.filter(m => m.movementType === 'ISSUED_OUT').length} issuance logs in period</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border-2 border-[#E7E5E4] shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-emerald-50 rounded-2xl flex items-center justify-center text-emerald-600">
              <RefreshCw className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#A8A29E]">Restocked (period)</p>
              <p className="text-xl font-semibold text-[#292524]">{formatNumber(totalRestockedQtyInPeriod)} units</p>
            </div>
          </div>
          <p className="text-[11px] text-[#6F675C]">Received from suppliers</p>
        </div>

        <div className="bg-white p-6 rounded-2xl border-2 border-[#E7E5E4] shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-stone-50 rounded-2xl flex items-center justify-center text-stone-600">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#A8A29E]">PO spend (period)</p>
              <p className="text-xl font-semibold text-stone-600">{formatCurrency(totalProcurementSpendInPeriod)}</p>
            </div>
          </div>
          <p className="text-[11px] text-[#6F675C]">{filteredPOs.length} purchase orders in period</p>
        </div>
      </div>

      {/* Category Summary Section */}
      {(reportScope === 'ALL' || reportScope === 'CATEGORY_SUMMARY') && (
        <div className="bg-white rounded-2xl border-2 border-[#E7E5E4] shadow-sm overflow-hidden">
          <div className="p-8 border-b border-[#E7E5E4]">
            <h2 className="text-xl font-medium text-[#292524]">Stocks summary by category</h2>
            <p className="text-sm text-[#6F675C]">Detailed breakdown of current availability metrics across all departments.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#FAFAF9]">
                <tr>
                  <th className="px-8 py-5 text-xs font-semibold text-[#6F675C] tracking-[0.15em]">Category</th>
                  <th className="px-8 py-5 text-xs font-semibold text-[#6F675C] tracking-[0.15em] text-center">Total items</th>
                  <th className="px-8 py-5 text-xs font-semibold text-[#6F675C] tracking-[0.15em] text-center">Out of stock</th>
                  <th className="px-8 py-5 text-xs font-semibold text-[#6F675C] tracking-[0.15em] text-center">Low stock</th>
                  <th className="px-8 py-5 text-xs font-semibold text-[#6F675C] tracking-[0.15em] text-center">In stock</th>
                  <th className="px-8 py-5 text-xs font-semibold text-[#6F675C] tracking-[0.15em] text-right">Value (approx)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4]">
                {loading ? (
                  <tr><td colSpan={6} className="px-8 py-20 text-center text-stone-500">Loading report data</td></tr>
                ) : reportData.length === 0 ? (
                  <tr><td colSpan={6} className="px-8 py-20 text-center text-[#A8A29E]">No category data available.</td></tr>
                ) : reportData.map((row) => (
                  <tr key={row.category} className="hover:bg-[#FAFAF9] transition-colors">
                    <td className="px-8 py-6 font-medium text-[#292524]">{row.category}</td>
                    <td className="px-8 py-6 text-center font-mono font-medium text-stone-600">{row.totalItems}</td>
                    <td className="px-8 py-6 text-center">
                      <span className={cn("font-medium", row.outOfStock > 0 ? "text-red-500" : "text-[#A8A29E]")}>
                        {row.outOfStock}
                      </span>
                    </td>
                    <td className="px-8 py-6 text-center">
                      <span className={cn("font-medium", row.lowStock > 0 ? "text-amber-500" : "text-[#A8A29E]")}>
                        {row.lowStock}
                      </span>
                    </td>
                    <td className="px-8 py-6 text-center font-medium text-emerald-600">{row.inStock}</td>
                    <td className="px-8 py-6 text-right font-medium text-[#292524]">{formatCurrency(row.totalValue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-[#292524] text-white">
                <tr>
                  <td className="px-8 py-6 font-semibold text-xs">Grand total</td>
                  <td className="px-8 py-6 text-center font-semibold text-lg">{totals.totalItems}</td>
                  <td className="px-8 py-6 text-center font-semibold text-lg">{totals.outOfStock}</td>
                  <td className="px-8 py-6 text-center font-semibold text-lg">{totals.lowStock}</td>
                  <td className="px-8 py-6 text-center font-semibold text-lg text-emerald-400">{totals.inStock}</td>
                  <td className="px-8 py-6 text-right font-semibold text-lg text-stone-400">{formatCurrency(totals.totalValue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Movements Report Table */}
      {(reportScope === 'ALL' || reportScope === 'MOVEMENTS') && (
        <div className="bg-white rounded-2xl border-2 border-[#E7E5E4] shadow-sm overflow-hidden">
          <div className="p-8 border-b border-[#E7E5E4] flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-medium text-[#292524]">Stock movements & issued items log</h2>
              <p className="text-sm text-[#6F675C]">Showing {filteredMovements.length} records matching the period: <strong className="text-[#292524]">{getDateLabel()}</strong></p>
            </div>
            <div className="px-4 py-2 bg-amber-50 text-amber-800 rounded-xl font-medium text-xs w-max">
              Total Issued in Period: {formatNumber(totalIssuedQtyInPeriod)} units
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#FAFAF9]">
                <tr>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Ref code</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Date</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Type</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Item name</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Qty</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Stock change</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Recipient / site</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Issued / logged by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4]">
                {filteredMovements.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-[#A8A29E]">
                      No stock movement records found for the selected date range ({getDateLabel()}).
                    </td>
                  </tr>
                ) : filteredMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-[#FAFAF9] transition-colors text-xs">
                    <td className="px-6 py-4 font-mono font-medium text-[#292524]">{m.movementCode}</td>
                    <td className="px-6 py-4 text-[#6F675C]">{m.date}</td>
                    <td className="px-6 py-4">
                      <span className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-semibold",
                        m.movementType === 'ISSUED_OUT' ? "bg-amber-100 text-amber-800" :
                        m.movementType === 'RESTOCKED' ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-800"
                      )}>
                        {m.movementType.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-medium text-[#292524]">{m.itemName}</td>
                    <td className="px-6 py-4 font-semibold">{m.quantity} {m.unitOfMeasure}</td>
                    <td className="px-6 py-4 text-[#6F675C]">{m.previousStock} → <span className="font-medium text-[#292524]">{m.newStock}</span></td>
                    <td className="px-6 py-4 font-medium text-[#292524]">{m.recipient}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-stone-800">{m.issuedBy}</span>
                        {m.createdBy && (
                          <span className="text-xs text-stone-500 font-mono">Account: {m.createdBy}</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Purchase Orders Report Table */}
      {(reportScope === 'ALL' || reportScope === 'PURCHASE_ORDERS') && (
        <div className="bg-white rounded-2xl border-2 border-[#E7E5E4] shadow-sm overflow-hidden">
          <div className="p-8 border-b border-[#E7E5E4] flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <div>
              <h2 className="text-xl font-medium text-[#292524]">Procurement & purchase orders log</h2>
              <p className="text-sm text-[#6F675C]">Showing {filteredPOs.length} purchase orders matching the period: <strong className="text-[#292524]">{getDateLabel()}</strong></p>
            </div>
            <div className="px-4 py-2 bg-stone-50 text-stone-800 rounded-xl font-medium text-xs w-max">
              Total PO Spend in Period: {formatCurrency(totalProcurementSpendInPeriod)}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-[#FAFAF9]">
                <tr>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">PO number</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Order date</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Item name</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Supplier</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Qty ordered</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Total cost</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Issued by (account)</th>
                  <th className="px-6 py-4 text-xs font-semibold text-[#6F675C]">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4]">
                {filteredPOs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-[#A8A29E]">
                      No purchase orders found for the selected date range ({getDateLabel()}).
                    </td>
                  </tr>
                ) : filteredPOs.map((po) => (
                  <tr key={po.id} className="hover:bg-[#FAFAF9] transition-colors text-xs">
                    <td className="px-6 py-4 font-mono font-medium text-stone-600">{po.poNumber}</td>
                    <td className="px-6 py-4 text-[#6F675C]">{po.orderDate}</td>
                    <td className="px-6 py-4 font-medium text-[#292524]">{po.itemName}</td>
                    <td className="px-6 py-4 text-[#6F675C]">{po.supplier}</td>
                    <td className="px-6 py-4 font-medium text-[#292524]">{po.qtyOrdered}</td>
                    <td className="px-6 py-4 font-medium text-stone-600">{formatCurrency(po.totalCost)}</td>
                    <td className="px-6 py-4 font-medium text-stone-800">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-stone-100 font-mono text-[11px] text-stone-700">
                        <User className="w-3 h-3 text-stone-500" />
                        {po.createdBy || 'admin'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-semibold",
                        po.status === 'COMPLETED' ? "bg-emerald-100 text-emerald-800" :
                        po.status === 'PENDING' ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"
                      )}>
                        {formatLabel(po.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

