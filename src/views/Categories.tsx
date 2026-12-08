import React, { useState, useEffect } from 'react';
import { 
  Plus, 
  Tags, 
  MoreVertical, 
  Search,
  ExternalLink,
  X,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Category, UserRole, AppUser } from '../types';
import { categoryService } from '../services/dataService';
import { cn } from '../lib/utils';

interface CategoryProps {
  searchQuery: string;
  userRole?: UserRole;
  currentUser?: AppUser;
  onAccessDenied?: (actionName?: string) => void;
}

export default function Categories({ searchQuery, userRole = 'ADMIN', currentUser, onAccessDenied }: CategoryProps) {
  const isViewer = userRole !== 'ADMIN' && userRole !== 'MANAGER';
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const unsubscribe = categoryService.subscribe((newCats) => {
      setCategories(newCats);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const filteredCategories = categories.filter(cat => 
    cat.categoryName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    cat.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAddCategory = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const formData = new FormData(e.currentTarget);
    const catName = (formData.get('categoryName') as string || '').trim();

    if (!catName) {
      setFormError('Category name is required.');
      return;
    }

    if (categories.some(c => c.categoryName.toLowerCase() === catName.toLowerCase())) {
      setFormError(`Category "${catName}" already exists. Please choose a different name.`);
      return;
    }

    const catData = {
      categoryName: catName,
      description: (formData.get('description') as string || '').trim(),
      primarySupplier: (formData.get('primarySupplier') as string || '').trim(),
      reviewFrequency: formData.get('reviewFrequency') as string,
      createdBy: currentUser?.username || currentUser?.fullName || 'admin',
    };

    try {
      setIsSubmitting(true);
      await categoryService.addCategory(catData);
      setIsModalOpen(false);
      setFormError(null);
    } catch (err: any) {
      console.error('Add category error:', err);
      setFormError(err.message || 'Failed to add category. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    if (userRole !== 'ADMIN') {
      if (onAccessDenied) onAccessDenied('permanently delete categories (Admin access required)');
      return;
    }
    const cat = categories.find(c => c.id === id);
    if (cat && cat.itemCount > 0) {
      alert("Cannot delete category with active items. Please reassign items first.");
      return;
    }
    if (confirm('Delete this category?')) {
      try {
        await categoryService.deleteCategory(id);
      } catch (error: any) {
        alert(error?.message || "Failed to delete category.");
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-[28px] leading-tight font-medium text-stone-900">Categories</h1>
          <p className="text-[#6F675C]">Organize and classify all inventory items for Saka Homes</p>
        </div>
        <button 
          onClick={() => {
            if (isViewer) {
              onAccessDenied?.('create new material categories');
              return;
            }
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-6 py-2 bg-[#E54818] text-white rounded-lg text-sm font-medium hover:bg-[#C83A0F] transition-colors"
        >
          <Plus className="w-5 h-5" />
          New category
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-64 bg-stone-100 rounded-2xl animate-pulse" />
          ))
        ) : filteredCategories.length === 0 ? (
          <div className="col-span-full py-20 text-center bg-white border-2 border-dashed border-[#E7E5E4] rounded-2xl text-[#A8A29E]">
            No categories found. Create your first category to get started.
          </div>
        ) : filteredCategories.map((category) => (
          <motion.div
            key={category.id}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="group bg-white p-8 rounded-2xl border-2 border-[#E7E5E4] hover:border-stone-200 transition-colors shadow-sm"
          >
            <div className="flex justify-between items-start mb-6">
              <div className="w-12 h-12 bg-stone-50 rounded-2xl flex items-center justify-center text-stone-600">
                <Tags className="w-6 h-6" />
              </div>
              <button 
                onClick={() => {
                  if (isViewer) {
                    onAccessDenied?.('delete material categories');
                    return;
                  }
                  handleDeleteCategory(category.id);
                }}
                className="p-2 -m-2 rounded-md text-[#A8A29E] hover:text-red-600 hover:bg-red-50 transition-colors"
                title="Delete Category"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <h3 className="text-xl font-medium text-[#292524]">{category.categoryName}</h3>
                <p className="text-sm text-[#6F675C] line-clamp-2 mt-1">{category.description}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-[#F5F5F4]">
                <div>
                  <p className="text-xs font-semibold text-[#A8A29E] mb-1">Items</p>
                  <p className="text-lg font-semibold text-[#292524]">{category.itemCount || 0}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#A8A29E] mb-1">Frequency</p>
                  <p className="text-sm font-semibold text-[#6F675C]">{category.reviewFrequency}</p>
                </div>
              </div>

              <div className="pt-4 flex items-center justify-between">
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-[#A8A29E]">Primary supplier</span>
                  <span className="text-xs font-medium">{category.primarySupplier}</span>
                </div>
                <button className="p-2 bg-[#FAFAF9] rounded-xl text-stone-500 hover:bg-stone-900/[0.05] hover:text-stone-900 transition-colors">
                  <ExternalLink className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                if (!isSubmitting) setIsModalOpen(false);
              }}
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-[#E7E5E4] flex items-center justify-between bg-[#FAFAF9]">
                <h2 className="text-2xl font-medium">New category</h2>
                <button 
                  onClick={() => setIsModalOpen(false)} 
                  disabled={isSubmitting}
                  className="p-2 hover:bg-stone-200 rounded-full transition-colors disabled:opacity-40"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              
              <form onSubmit={handleAddCategory} className="p-8 space-y-6">
                {formError && (
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-800 text-sm">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-medium">Error</p>
                      <p className="text-xs text-rose-700 mt-0.5">{formError}</p>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#6F675C]">Category name</label>
                  <input 
                    name="categoryName" 
                    onChange={() => setFormError(null)}
                    required 
                    className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors" 
                    placeholder="e.g. Plumbing materials" 
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-[#6F675C]">Description</label>
                  <textarea name="description" className="w-full px-3 py-2 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors h-24" placeholder="Brief description of the category..." />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#6F675C]">Primary supplier</label>
                    <input name="primarySupplier" required className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[#6F675C]">Review frequency</label>
                    <select name="reviewFrequency" className="w-full px-3 h-10 bg-white border border-stone-900/[0.12] rounded-lg text-sm text-stone-900 outline-none focus:border-[#E54818] focus:ring-2 focus:ring-[#E54818]/15 transition-colors appearance-none">
                      <option>Weekly</option>
                      <option>Monthly</option>
                      <option>Quarterly</option>
                      <option>Bi-Annually</option>
                    </select>
                  </div>
                </div>
                
                <div className="pt-6 flex gap-4">
                  <button 
                    type="button" 
                    onClick={() => setIsModalOpen(false)} 
                    disabled={isSubmitting}
                    className="flex-1 h-10 px-4 border border-stone-900/[0.12] bg-white rounded-lg text-sm text-stone-700 hover:bg-stone-50 disabled:opacity-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSubmitting}
                    className="flex-1 h-10 px-4 bg-[#E54818] text-white rounded-lg text-sm font-medium hover:bg-[#C83A0F] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-[background-color,transform]"
                  >
                    {isSubmitting ? 'Creating' : 'Create category'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
