import React from 'react';
import { ShieldAlert, Lock, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface AccessDeniedModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionName?: string;
}

export default function AccessDeniedModal({ isOpen, onClose, actionName }: AccessDeniedModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/60 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-stone-100 p-6 overflow-hidden"
          >
            {/* Top decorative accent */}

            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-stone-400 hover:text-stone-600 rounded-full hover:bg-stone-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center text-center space-y-4 pt-2">
              <div className="w-16 h-16 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shadow-inner">
                <ShieldAlert className="w-8 h-8" />
              </div>

              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-100/80 text-rose-800 text-[11px] font-medium">
                  <Lock className="w-3 h-3" />
                  <span>Access denied</span>
                </div>
                <h3 className="text-xl font-heading font-medium text-[#1F1B16]">
                  Admin authorization required
                </h3>
                <p className="text-stone-500 text-xs leading-relaxed max-w-xs mx-auto">
                  {actionName 
                    ? `You do not have permission to ${actionName}. Guest accounts have read-only permissions across Saka Homes.`
                    : 'Your account is in Guest Mode (Read-Only). Modifying inventory, issuing stock, or creating orders requires Admin credentials.'}
                </p>
              </div>

              <div className="w-full bg-stone-50 border border-stone-200/80 rounded-2xl p-3 text-left text-xs space-y-2">
                <div className="flex items-center justify-between font-medium text-stone-700">
                  <span>Current Session Role:</span>
                  <span className="px-2 py-0.5 bg-stone-100 text-stone-800 rounded text-xs font-semibold">
                    Guest (read only)
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 leading-normal">
                  To perform administrative modifications, please log out and sign in with an administrator account.
                </p>
              </div>

              <button
                onClick={onClose}
                className="w-full py-3 bg-[#1F1B16] hover:bg-[#2B1A70] text-white rounded-xl text-xs font-medium shadow-md transition-colors active:scale-[0.98]"
              >
                Acknowledge & dismiss
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
